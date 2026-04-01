const express = require('express');
const router = express.Router();
const pqrsd = require('../controllers/pqrsdController');


router.post('/public', pqrsd.createPublic);


router.post('/', pqrsd.create);
router.post('/crear-con-cliente', pqrsd.createWithClient);
router.get('/', pqrsd.list);
// Public detail by radicado (for clients, no auth)
router.get('/public/consultar', pqrsd.publicDetail);
// Aliases for compatibility with front variations
router.get('/seguimiento/:radicado', pqrsd.seguimiento);
router.get('/radicado/:radicado', pqrsd.byRadicado);
router.get('/:id', pqrsd.detail); 
router.post('/:id/respuestas', pqrsd.respond);
router.get('/:id/respuestas', pqrsd.listRespuestas);

module.exports = router;
