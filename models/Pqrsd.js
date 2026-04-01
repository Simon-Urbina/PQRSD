// models/Pqrsd.js
const db = require('../config/database');

// ----------------- Helpers -----------------
function normTipoPersona(v) {
  if (!v) return 'Natural';
  const s = String(v).trim().toLowerCase();
  if (s.startsWith('anon')) return 'Anonimo';
  if (s.startsWith('jur'))  return 'Juridica';
  return 'Natural';
}

function normIdentStr(x) {
  if (!x) return null;
  const v = String(x).trim().toLowerCase();
  if (v === 'cc' || v === 'c.c' || v === 'cedula' || v === 'cédula') return 'C.C';
  if (v === 'ce' || v === 'c.e') return 'C.E';
  if (v === 'nit') return 'NIT';
  if (v === 'pasaporte' || v === 'passport') return 'Pasaporte';
  return null;
}


async function resolveTipoIdent(value, client) {
  if (value == null || value === '') return null;

  if (!isNaN(Number(value))) {
    const id = Number(value);
    const r = await client.query(
      `SELECT nombre_identificacion
         FROM identificacion
        WHERE id_identificacion = $1
        LIMIT 1`,
      [id]
    );
    return r.rows[0]?.nombre_identificacion || null;
  }


  return normIdentStr(value);
}

// ----------------- Modelo -----------------
class Pqrsd {
  static async create({
    id_cliente,
    id_tipo,
    descripcion_pqrsd,
    prioridad = 1,
    archivo_adjunto = null,
    id_dependencia = null
  }) {
    const res = await db.query(
      `INSERT INTO pqrsd
         (id_cliente, id_tipo, descripcion_pqrsd, prioridad, archivo_adjunto, id_dependencia)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [id_cliente, id_tipo, descripcion_pqrsd, prioridad, archivo_adjunto, id_dependencia]
    );
    return res.rows[0];
  }

  static async createFromPublic(payload = {}) {
    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');

      const {
        // PQR
        id_tipo,
        id_dependencia = null,
        descripcion_pqrsd,
        prioridad = 1,
        archivo_adjunto = null,

      
        solicitante_tipo,               
        nombre_usuario = null,
        email_usuario,
        telefono_usuario = null,
        tipo_identificacion_id = null,  
        numero_identificacion = null,   

        // solo jurídica (empresa)
        razon_social = null,
        nit = null
      } = payload;

      if (!id_tipo || !descripcion_pqrsd) {
        throw new Error('Faltan campos obligatorios: id_tipo y descripcion_pqrsd');
      }

      const tipoPersona = normTipoPersona(solicitante_tipo);

      // ---------- Rama ANÓNIMO: NO crea usuario ni cliente ----------
      if (tipoPersona === 'Anonimo') {
        const literalIdent = await resolveTipoIdent(tipo_identificacion_id, client);
        const suf = Math.random().toString(36).slice(2, 8).toUpperCase();

        // columnas existentes en pqrsd (para soportar esquemas con/ sin empresa)
        const colsInfo = await client.query(`
          SELECT column_name
            FROM information_schema.columns
           WHERE table_schema='public' AND table_name='pqrsd'
        `);
        const have = new Set(colsInfo.rows.map(r => r.column_name));

        const cols = [
          'id_cliente','id_tipo','id_dependencia',
          'descripcion_pqrsd','prioridad','archivo_adjunto',
          'solicitante_tipo','solicitante_nombre','solicitante_email','solicitante_telefono',
          'solicitante_tipo_identificacion','solicitante_numero_identificacion'
        ];
        const vals = [
          null, id_tipo, id_dependencia,
          descripcion_pqrsd, prioridad, archivo_adjunto,
          'Anonimo', 'ANONIMO', `anon_${suf}@noemail.local`, null,
          (literalIdent || 'Pasaporte'), `ANON-${suf}`
        ];

        if (have.has('razon_social')) { cols.push('razon_social'); vals.push(null); }
        if (have.has('nit'))           { cols.push('nit');           vals.push(null); }

        const placeholders = vals.map((_, i) => `$${i+1}`).join(',');
        const sql = `INSERT INTO pqrsd (${cols.join(',')}) VALUES (${placeholders}) RETURNING *`;
        const ins = await client.query(sql, vals);

        await client.query('COMMIT');
        return ins.rows[0];
      }

      let usedSource = null;
      let numIdForUser = null;

      if (numero_identificacion && String(numero_identificacion).trim()) {
        numIdForUser = String(numero_identificacion).trim();
        usedSource = 'personal';
      } else if (tipoPersona === 'Juridica' && nit && String(nit).trim()) {
        numIdForUser = String(nit).trim();
        usedSource = 'nit';
      } else if (tipoPersona === 'Juridica') {
        const suf = Math.random().toString(36).slice(2, 8).toUpperCase();
        numIdForUser = `JUR-${suf}`;
        usedSource = 'generated';
      }

      // 2) Crear/rehusar usuario (solo natural/jurídica)
      const id_usuario = await this.#ensureUsuario(
        client,
        {
          nombre_usuario: (tipoPersona === 'Juridica' && !nombre_usuario) ? 'Contacto' : nombre_usuario,
          email_usuario,
          telefono_usuario,
          tipo_identificacion_id,                 // integer FK
          numero_identificacion: numIdForUser || null
        }
      );

      // 3) Cliente (crear si no existe) y guardar tipo_persona
      const id_cliente = await this.#ensureClienteByUsuarioId(client, id_usuario, tipoPersona);

      // 4) Tipo de identificación para snapshot (literal del enum)
      let snapshot_tipo_ident = await resolveTipoIdent(tipo_identificacion_id, client);

      // Default contextual si no llegó tipo explícito
      if (!snapshot_tipo_ident) {
        if (tipoPersona === 'Juridica' && usedSource === 'nit') {
          snapshot_tipo_ident = 'NIT';
        } else if (numIdForUser) {
          // documento personal
          snapshot_tipo_ident = 'C.C';
        }
      }

      // 5) Armar snapshot final
      const snap = {
        solicitante_tipo: tipoPersona,
        solicitante_nombre: (tipoPersona === 'Juridica' && !nombre_usuario) ? 'Contacto' : (nombre_usuario || null),
        solicitante_email: email_usuario || null,
        solicitante_telefono: telefono_usuario || null,
        solicitante_tipo_identificacion: snapshot_tipo_ident || null,
        solicitante_numero_identificacion: numIdForUser || null,

        // empresa (solo jurídica)
        razon_social: (tipoPersona === 'Juridica') ? (razon_social || null) : null,
        nit: (tipoPersona === 'Juridica') ? (nit ? String(nit) : null) : null
      };

      if (tipoPersona === 'Juridica' && !snap.solicitante_email) {
        throw new Error('Para persona jurídica se requiere un email de contacto.');
      }

      // 6) INSERT en pqrsd (dinámico por si hay/ no hay columnas de empresa)
      const colsInfo = await client.query(`
        SELECT column_name
          FROM information_schema.columns
         WHERE table_schema='public' AND table_name='pqrsd'
      `);
      const have = new Set(colsInfo.rows.map(r => r.column_name));

      const cols = [
        'id_cliente','id_tipo','id_dependencia',
        'descripcion_pqrsd','prioridad','archivo_adjunto',
        'solicitante_tipo','solicitante_nombre','solicitante_email','solicitante_telefono',
        'solicitante_tipo_identificacion','solicitante_numero_identificacion'
      ];
      const vals = [
        id_cliente, id_tipo, id_dependencia,
        descripcion_pqrsd, prioridad, archivo_adjunto,
        snap.solicitante_tipo, snap.solicitante_nombre, snap.solicitante_email, snap.solicitante_telefono,
        snap.solicitante_tipo_identificacion, snap.solicitante_numero_identificacion
      ];

      if (have.has('razon_social')) { cols.push('razon_social'); vals.push(snap.razon_social); }
      if (have.has('nit'))           { cols.push('nit');           vals.push(snap.nit); }

      const placeholders = vals.map((_, i) => `$${i+1}`).join(',');
      const sql = `INSERT INTO pqrsd (${cols.join(',')}) VALUES (${placeholders}) RETURNING *`;
      const ins = await client.query(sql, vals);

      await client.query('COMMIT');
      return ins.rows[0];
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  // ---------- Internos ----------
  static async #ensureUsuario(client, u) {
    // Buscar por número
    if (u.numero_identificacion) {
      const byId = await client.query(
        `SELECT id_usuario FROM usuario WHERE numero_identificacion = $1 LIMIT 1`,
        [String(u.numero_identificacion)]
      );
      if (byId.rows[0]) {
        const id = byId.rows[0].id_usuario;
        await client.query(
          `UPDATE usuario
              SET nombre_usuario=$2,
                  tipo_identificacion_id=$3,
                  email_usuario=$4,
                  telefono_usuario=$5
            WHERE id_usuario=$1`,
          [id, u.nombre_usuario || null, u.tipo_identificacion_id || null, u.email_usuario || null, u.telefono_usuario || null]
        );
        return id;
      }
    }

    // Buscar por email
    if (u.email_usuario) {
      const byEmail = await client.query(
        `SELECT id_usuario FROM usuario WHERE email_usuario = $1 LIMIT 1`,
        [u.email_usuario]
      );
      if (byEmail.rows[0]) {
        const id = byEmail.rows[0].id_usuario;
        await client.query(
          `UPDATE usuario
              SET nombre_usuario=$2,
                  tipo_identificacion_id=$3,
                  numero_identificacion=$4,
                  telefono_usuario=$5
            WHERE id_usuario=$1`,
          [id, u.nombre_usuario || null, u.tipo_identificacion_id || null, u.numero_identificacion || null, u.telefono_usuario || null]
        );
        return id;
      }
    }

    // Insertar nuevo
    const ins = await client.query(
      `INSERT INTO usuario
          (nombre_usuario, tipo_identificacion_id, numero_identificacion, email_usuario, telefono_usuario, tipo_usuario)
       VALUES ($1,$2,$3,$4,$5,'Cliente')
       RETURNING id_usuario`,
      [
        u.nombre_usuario || null,
        u.tipo_identificacion_id || null,
        u.numero_identificacion ? String(u.numero_identificacion) : null,
        u.email_usuario || null,
        u.telefono_usuario || null
      ]
    );
    return ins.rows[0].id_usuario;
  }

 static async #ensureClienteByUsuarioId(client, id_usuario, tipoPersona) {
  // normaliza exactamente lo que vas a guardar
  const tp = String(normTipoPersona(tipoPersona) || 'Natural');

  // ¿ya existe?
  const ex = await client.query(
    `SELECT id_cliente FROM cliente WHERE id_usuario=$1 LIMIT 1`,
    [id_usuario]
  );
  if (ex.rows[0]) return ex.rows[0].id_cliente;

  // ojo: aquí decide el literal según lo que tu CHECK permita (ver punto 2)
  // Si tu CHECK acepta 'Natural' / 'Juridica' (capitalizado), guarda así:
  const valor = (tp === 'Juridica') ? 'Juridica' : 'Natural';

  const ins = await client.query(
    `INSERT INTO cliente (id_usuario, tipo_persona) VALUES ($1, $2) RETURNING id_cliente`,
    [id_usuario, valor]
  );
  return ins.rows[0].id_cliente;
}


  // ---------- Consultas ----------
  static async list(filters = {}, limit = 50, offset = 0) {
    const conds = [];
    const params = [];
    if (filters.estado) { params.push(filters.estado); conds.push(`p.estado_pqrsd = $${params.length}`); }
    if (filters.id_tipo) { params.push(filters.id_tipo); conds.push(`p.id_tipo = $${params.length}`); }
    if (filters.id_cliente) { params.push(filters.id_cliente); conds.push(`p.id_cliente = $${params.length}`); }
    if (filters.id_dependencia) { params.push(filters.id_dependencia); conds.push(`p.id_dependencia = $${params.length}`); }
    if (filters.radicado) { params.push(String(filters.radicado)); conds.push(`p.numero_radicado = $${params.length}`); }
    if (filters.numero_identificacion) { params.push(String(filters.numero_identificacion)); conds.push(`u.numero_identificacion = $${params.length}`); }
    if (filters.fecha_creacion_desde) { params.push(filters.fecha_creacion_desde); conds.push(`p.fecha_creacion >= $${params.length}`); }
    if (filters.fecha_creacion_hasta) { params.push(filters.fecha_creacion_hasta); conds.push(`p.fecha_creacion <= $${params.length}`); }
    if (filters.fecha_vencimiento_desde) { params.push(filters.fecha_vencimiento_desde); conds.push(`p.fecha_vencimiento >= $${params.length}`); }
    if (filters.fecha_vencimiento_hasta) { params.push(filters.fecha_vencimiento_hasta); conds.push(`p.fecha_vencimiento <= $${params.length}`); }

    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';

    const sortMap = {
      radicado: 'p.numero_radicado',
      numero_identificacion: 'u.numero_identificacion',
      fecha_creacion: 'p.fecha_creacion',
      fecha_vencimiento: 'p.fecha_vencimiento'
    };
    const orderBy = sortMap[filters.orderBy] || 'p.fecha_creacion';
    const orderDir = (String(filters.orderDir || 'DESC').toUpperCase() === 'ASC') ? 'ASC' : 'DESC';

    params.push(limit); params.push(offset);
    const res = await db.query(
      `SELECT p.*, t.nombre_tipo,
              u.nombre_usuario AS cliente_nombre,
              u.numero_identificacion,
              d.nombre_dependencia
         FROM pqrsd p
         JOIN tipo t              ON p.id_tipo=t.id_tipo
    LEFT JOIN cliente c          ON p.id_cliente=c.id_cliente
    LEFT JOIN usuario u          ON c.id_usuario=u.id_usuario
    LEFT JOIN dependencia d      ON p.id_dependencia=d.id_dependencia
        ${where}
        ORDER BY ${orderBy} ${orderDir}
        LIMIT $${params.length-1} OFFSET $${params.length}`,
      params
    );
    return res.rows;
  }

  static async findById(id) {
    const res = await db.query(
      `SELECT p.*, t.nombre_tipo,
              u.nombre_usuario AS cliente_nombre,
              d.nombre_dependencia
         FROM pqrsd p
         JOIN tipo t              ON p.id_tipo=t.id_tipo
    LEFT JOIN cliente c          ON p.id_cliente=c.id_cliente
    LEFT JOIN usuario u          ON c.id_usuario=u.id_usuario
    LEFT JOIN dependencia d      ON p.id_dependencia=d.id_dependencia
        WHERE p.id_pqrsd=$1`,
      [id]
    );
    return res.rows[0];
  }

  static async findByRadicado(radicado) {
    const res = await db.query(
      `SELECT p.*, t.nombre_tipo,
              u.nombre_usuario AS cliente_nombre,
              d.nombre_dependencia
         FROM pqrsd p
         JOIN tipo t              ON p.id_tipo=t.id_tipo
    LEFT JOIN cliente c          ON p.id_cliente=c.id_cliente
    LEFT JOIN usuario u          ON c.id_usuario=u.id_usuario
    LEFT JOIN dependencia d      ON p.id_dependencia=d.id_dependencia
        WHERE p.numero_radicado=$1`,
      [radicado]
    );
    return res.rows[0];
  }

  static async findDetailByRadicado(radicado) {
  const baseQ = await db.query(
    `SELECT * FROM vista_pqrsd_completa WHERE numero_radicado=$1`,
    [radicado]
  );
  const base = baseQ.rows[0];
  if (!base) return null;

  // Si la vista no trae nombre_dependencia, enriquecer:
  if (!base.nombre_dependencia) {
    const q = await db.query(
      `SELECT d.nombre_dependencia
         FROM pqrsd p
         LEFT JOIN dependencia d ON p.id_dependencia = d.id_dependencia
        WHERE p.numero_radicado = $1
        LIMIT 1`,
      [radicado]
    );
    if (q.rows[0]?.nombre_dependencia) {
      base.nombre_dependencia = q.rows[0].nombre_dependencia;
    }
  }

  // Respuestas
  const rs = await db.query(
    `SELECT id_respuesta, id_pqrsd, descripcion_respuesta, fecha_respuesta, es_respuesta_final,
            numero_radicado, funcionario_nombre, cod_funcionario, tipo_funcionario
       FROM vista_respuestas_completa
      WHERE numero_radicado=$1
      ORDER BY fecha_respuesta DESC`,
    [radicado]
  );

  const result = { ...base };
  if (rs.rows.length) result.respuestas = rs.rows;
  return result;
}

}

module.exports = Pqrsd;
