const db = require('../config/database');
const bcrypt = require('bcrypt');

class Funcionario {
  static async create(userData, rol = 'Empleado') {
    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');

      const { nombre_usuario, tipo_identificacion_id, numero_identificacion, email_usuario, telefono_usuario, cod_funcionario, clave_funcionario, departamento, cargo, id_dependencia } = userData;
      // Crear usuario base
      const userRes = await client.query(
        `INSERT INTO usuario (nombre_usuario, tipo_identificacion_id, numero_identificacion, email_usuario, telefono_usuario, tipo_usuario)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
        [nombre_usuario, tipo_identificacion_id, numero_identificacion, email_usuario, telefono_usuario, rol === 'Administrador' ? 'Administrador' : 'Empleado']
      );

      const hash = await bcrypt.hash(clave_funcionario, parseInt(process.env.BCRYPT_ROUNDS || '12'));

      // Crear funcionario
      const funcRes = await client.query(
        `INSERT INTO funcionario (id_usuario, cod_funcionario, clave_funcionario)
         VALUES ($1, $2, $3) RETURNING *`,
        [userRes.rows[0].id_usuario, cod_funcionario, hash]
      );

      if (rol === 'Administrador') {
        await client.query(`INSERT INTO administrador (id_funcionario, nivel_acceso) VALUES ($1, $2)`, [funcRes.rows[0].id_funcionario, 3]);
      } else {
        await client.query(`INSERT INTO empleado (id_funcionario, departamento, cargo, id_dependencia) VALUES ($1, $2, $3, $4)`, [funcRes.rows[0].id_funcionario, departamento || null, cargo || null, id_dependencia || null]);
      }

      await client.query('COMMIT');
      return { ...userRes.rows[0], funcionario: funcRes.rows[0] };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  static async findByCodigo(cod) {
    const res = await db.query(
      `SELECT f.*, u.nombre_usuario, u.email_usuario, u.tipo_usuario,
              e.id_empleado, e.departamento, e.cargo, e.id_dependencia, d.nombre_dependencia
       FROM funcionario f 
       JOIN usuario u ON f.id_usuario = u.id_usuario
       LEFT JOIN empleado e ON e.id_funcionario = f.id_funcionario
       LEFT JOIN dependencia d ON e.id_dependencia = d.id_dependencia
       WHERE f.cod_funcionario = $1`,
      [cod]
    );
    return res.rows[0];
  }

  static async verifyPassword(funcionario, plain) {
    const stored = funcionario.clave_funcionario || '';
    if (stored.startsWith('$2a$') || stored.startsWith('$2b$') || stored.startsWith('$2y$')) {
      return bcrypt.compare(plain, stored);
    }
    // Plaintext fallback (for dev-seeded admin)
    return plain === stored;
  }

  static async listAll() {
    const res = await db.query(
      `SELECT f.id_funcionario, f.cod_funcionario, u.id_usuario, u.nombre_usuario, u.email_usuario, u.telefono_usuario, u.tipo_usuario,
              e.id_dependencia, d.nombre_dependencia
       FROM funcionario f 
       JOIN usuario u ON f.id_usuario = u.id_usuario
       LEFT JOIN empleado e ON e.id_funcionario = f.id_funcionario
       LEFT JOIN dependencia d ON e.id_dependencia = d.id_dependencia
       ORDER BY u.nombre_usuario`
    );
    return res.rows;
  }

  static async updateFuncionario(id_funcionario, data) {
    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');
      // Update user
      await client.query(
        `UPDATE usuario SET nombre_usuario=$1, email_usuario=$2, telefono_usuario=$3
         WHERE id_usuario = (SELECT id_usuario FROM funcionario WHERE id_funcionario=$4)`,
        [data.nombre_usuario, data.email_usuario, data.telefono_usuario, id_funcionario]
      );
      // Update password if provided
      if (data.clave_funcionario) {
        const hash = await bcrypt.hash(data.clave_funcionario, parseInt(process.env.BCRYPT_ROUNDS || '12'));
        await client.query(`UPDATE funcionario SET clave_funcionario=$1 WHERE id_funcionario=$2`, [hash, id_funcionario]);
      }
      // Update dependencia (for empleados) if provided
      if (Object.prototype.hasOwnProperty.call(data, 'id_dependencia')) {
        await client.query(
          `UPDATE empleado SET id_dependencia=$1 WHERE id_funcionario=$2`,
          [data.id_dependencia || null, id_funcionario]
        );
      }
      await client.query('COMMIT');
      return true;
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }
}

module.exports = Funcionario;
