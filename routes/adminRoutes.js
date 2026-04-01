const express = require('express');
const router = express.Router();
const admin = require('../controllers/adminController');

router.post('/empleados', admin.createEmpleado);
router.post('/admins', admin.createAdmin);
router.get('/funcionarios', admin.listFuncionarios);
router.put('/funcionarios/:id', admin.updateFuncionario);
router.post('/actualizar-vencidos', admin.actualizarVencidos);
router.get('/stats/overview', admin.statsOverview);
router.get('/stats/por-tipo', admin.statsByTipo);
router.get('/stats/por-estado', admin.statsByEstado);

// Dependencias (admin)
router.get('/dependencias', admin.listDependencias);
router.post('/dependencias', admin.createDependencia);
router.put('/dependencias/:id', admin.updateDependencia);

router.get('/exportar-pqrsd', admin.exportarPqrsd);
router.get('/exportar-pqrsd-pdf', admin.exportarPqrsdPDF);

module.exports = router;
