const Pqrsd = require('../models/Pqrsd');
const Respuesta = require('../models/Respuesta');
const Cliente = require('../models/Cliente');

function requireFuncionario(req, res) {
  if (!req.session?.user) {
    res.status(401).json({ error: 'No autenticado' });
    return false;
  }
  return true;
}

module.exports = {
  // ====== CREA PQRSD (modo interno: ya viene id_cliente) ======
  create: async (req, res, next) => {
    try {
      const pqrsd = await Pqrsd.create(req.body);
      res.status(201).json(pqrsd);
    } catch (e) { next(e); }
  },

  // ====== CREA CLIENTE + PQRSD (modo interno) ======
  createWithClient: async (req, res, next) => {
    try {
      const { cliente, pqrsd } = req.body;
      const newCliente = await Cliente.create({ ...cliente });
      const newPqrsd = await Pqrsd.create({ ...pqrsd, id_cliente: newCliente.cliente_id });
      res.status(201).json({ cliente: newCliente, pqrsd: newPqrsd });
    } catch (e) { next(e); }
  },

  // ====== CREA PQRSD PÚBLICO (natural/juridico/anonimo + archivo + dependencia) ======
  createPublic: async (req, res, next) => {
    try {
      const pq = await Pqrsd.createFromPublic(req.body);
      res.status(201).json(pq);
    } catch (e) {
      // Log útil en server, mensaje claro al cliente
      console.error('createPublic error:', e);
      res.status(400).json({ error: e.message || 'Error al crear PQRSD' });
    }
  },

  // ====== LISTA (filtra por dependencia si es empleado) ======
  list: async (req, res, next) => {
    try {
      const user = req.session?.user;
      if (user?.rol === 'Empleado') {
        if (!user.id_dependencia) return res.status(403).json({ error: 'Empleado sin dependencia asignada' });
        req.query.id_dependencia = user.id_dependencia;
      }
      const limit  = parseInt(req.query.limit  || '50', 10);
      const offset = parseInt(req.query.offset || '0', 10);
      const data = await Pqrsd.list(req.query, limit, offset);
      res.json(data);
    } catch (e) { next(e); }
  },

  // ====== DETALLE (admin/funcionario) acepta id_pqrsd o radicado en :id ======
  detail: async (req, res, next) => {
    try {
      const key = req.params.id;
      // Intentar radicado completo primero (aunque sea numérico)
      let data = await Pqrsd.findDetailByRadicado(key);
      if (!data && /^\d+$/.test(key)) {
        data = await Pqrsd.findById(parseInt(key, 10));
      }
      if (!data) return res.status(404).json({ error: 'No encontrado' });

      // Restringir por dependencia si es empleado
      const user = req.session?.user;
      if (user?.rol === 'Empleado' && user.id_dependencia) {
        let depId = data.id_dependencia;
        if (depId == null) {
          const base = data.id_pqrsd ? await Pqrsd.findById(data.id_pqrsd) : await Pqrsd.findByRadicado(key);
          depId = base?.id_dependencia ?? null;
        }
        if (!depId || depId !== user.id_dependencia) {
          return res.status(403).json({ error: 'Sin acceso a esta dependencia' });
        }
      }

      res.json(data);
    } catch (e) { next(e); }
  },

  // ====== DETALLE PÚBLICO POR RADICADO (para el modal del hub) ======
  // /api/pqrsd/public/consultar?radicado=2025000001
  publicDetail: async (req, res, next) => {
    try {
      const rad = (req.query.radicado || req.params.radicado || '').toString().trim();
      if (!rad) return res.status(400).json({ error: 'Falta radicado' });

      const data = await Pqrsd.findDetailByRadicado(rad);
      if (!data) return res.status(404).json({ error: 'No encontrado' });
      res.json(data);
    } catch (e) { next(e); }
  },

  // ====== ALIASES COMPATIBLES PARA EL FRONT ======
  // /api/pqrsd/seguimiento/:radicado
  seguimiento: async (req, res, next) => {
    try {
      const data = await Pqrsd.findDetailByRadicado(req.params.radicado);
      if (!data) return res.status(404).json({ error: 'No encontrado' });
      res.json(data);
    } catch (e) { next(e); }
  },
  // /api/pqrsd/radicado/:radicado
  byRadicado: async (req, res, next) => {
    try {
      const data = await Pqrsd.findDetailByRadicado(req.params.radicado);
      if (!data) return res.status(404).json({ error: 'No encontrado' });
      res.json(data);
    } catch (e) { next(e); }
  },

  // ====== CREAR RESPUESTA ======
  respond: async (req, res, next) => {
    try {
      if (!requireFuncionario(req, res)) return;
      const user = req.session.user;

      if (user?.rol === 'Empleado') {
        const id = parseInt(req.params.id, 10);
        const pq = await Pqrsd.findById(id);
        if (!pq) return res.status(404).json({ error: 'PQRSD no encontrado' });
        if (pq.id_dependencia && user.id_dependencia && pq.id_dependencia !== user.id_dependencia) {
          return res.status(403).json({ error: 'Sin acceso a esta dependencia' });
        }
      }

      const data = await Respuesta.create({ ...req.body, id_funcionario: req.session.user.id_funcionario });
      res.status(201).json(data);
    } catch (e) { next(e); }
  },
  

  // ====== LISTAR RESPUESTAS ======
  listRespuestas: async (req, res, next) => {
    try {
      if (!requireFuncionario(req, res)) return;
      const id = parseInt(req.params.id, 10);
      const user = req.session.user;

      if (user?.rol === 'Empleado') {
        const pq = await Pqrsd.findById(id);
        if (!pq) return res.status(404).json({ error: 'PQRSD no encontrado' });
        if (pq.id_dependencia && user.id_dependencia && pq.id_dependencia !== user.id_dependencia) {
          return res.status(403).json({ error: 'Sin acceso a esta dependencia' });
        }
      }

      const data = await Respuesta.listByPqrsd(id);
      res.json(data);
    } catch (e) { next(e); }
  }
  
};
