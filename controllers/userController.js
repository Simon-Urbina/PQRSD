const Cliente = require('../models/Cliente');
const Identificacion = require('../models/Identificacion');

module.exports = {
  createCliente: async (req, res, next) => {
    try {
      const data = await Cliente.create(req.body);
      res.status(201).json(data);
    } catch (e) { next(e); }
  },
  getTiposIdentificacion: async (req, res, next) => {
    try {
      const data = await Identificacion.getAll();
      res.json(data);
    } catch (e) { next(e); }
  }
};
