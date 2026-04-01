const express = require('express');
const router = express.Router();
const users = require('../controllers/userController');

router.post('/clientes', users.createCliente);
router.get('/identificaciones', users.getTiposIdentificacion);

module.exports = router;
