const express = require('express');
const router = express.Router();
const Tipo = require('../models/Tipo');
const Dependencia = require('../models/Dependencia');

router.get('/tipos', async (req, res, next) => {
  try {
    const data = await Tipo.getAll();
    res.json(data);
  } catch (e) { next(e); }
});

router.get('/dependencias', async (req, res, next) => {
  try {
    const data = await Dependencia.getAll();
    res.json(data);
  } catch (e) { next(e); }
});

module.exports = router;
