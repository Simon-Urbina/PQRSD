const Funcionario = require('../models/Funcionario');
const db = require('../config/database');
const Dependencia = require('../models/Dependencia');



const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');
const path = require('path');






function requireAdmin(req, res) {
   console.log("Sesion actual:", req.session.user); 
  if (!req.session.user || req.session.user.rol !== 'Administrador') {
    res.status(403).json({ error: 'Requiere rol Administrador' });
    return false;
  }
  return true;
}

module.exports = {
  createEmpleado: async (req, res, next) => {
    try {
      if (!requireAdmin(req, res)) return;
      const data = await Funcionario.create(req.body, 'Empleado');
      res.status(201).json(data);
    } catch (e) { next(e); }
  },
  createAdmin: async (req, res, next) => {
    try {
      if (!requireAdmin(req, res)) return;
      const data = await Funcionario.create(req.body, 'Administrador');
      res.status(201).json(data);
    } catch (e) { next(e); }
  },
  listFuncionarios: async (req, res, next) => {
    try {
      if (!requireAdmin(req, res)) return;
      const data = await Funcionario.listAll();
      res.json(data);
    } catch (e) { next(e); }
  },
  updateFuncionario: async (req, res, next) => {
    try {
      if (!requireAdmin(req, res)) return;
      await Funcionario.updateFuncionario(parseInt(req.params.id), req.body);
      res.json({ message: 'Actualizado' });
    } catch (e) { next(e); }
  },
  actualizarVencidos: async (req, res, next) => {
    try {
      if (!requireAdmin(req, res)) return;
      const r = await db.query('SELECT actualizar_pqrsd_vencidos() AS actualizados');
      res.json({ actualizados: r.rows[0].actualizados });
    } catch (e) { next(e); }
  },
  statsOverview: async (req, res, next) => {
    try {
      if (!requireAdmin(req, res)) return;
      const q1 = await db.query(
        `SELECT 
           COUNT(*) AS total,
           COUNT(*) FILTER (WHERE estado_pqrsd = 'Recibido') AS recibidos,
           COUNT(*) FILTER (WHERE estado_pqrsd = 'Respondido') AS respondidos,
           COUNT(*) FILTER (WHERE estado_pqrsd = 'Vencido') AS vencidos,
           COUNT(*) FILTER (WHERE estado_pqrsd = 'Recibido' AND fecha_vencimiento < CURRENT_TIMESTAMP) AS pendientes_vencidos
         FROM pqrsd`
      );
      const q2 = await db.query(
        `SELECT COUNT(*) AS creados_7dias
         FROM pqrsd WHERE fecha_creacion >= CURRENT_TIMESTAMP - INTERVAL '7 days'`
      );
      res.json({ ...q1.rows[0], ...q2.rows[0] });
    } catch (e) { next(e); }
  },
  statsByTipo: async (req, res, next) => {
    try {
      if (!requireAdmin(req, res)) return;
      const r = await db.query(
        `SELECT t.nombre_tipo,
                COUNT(*) AS total,
                COUNT(*) FILTER (WHERE p.estado_pqrsd = 'Recibido') AS recibidos,
                COUNT(*) FILTER (WHERE p.estado_pqrsd = 'Respondido') AS respondidos,
                COUNT(*) FILTER (WHERE p.estado_pqrsd = 'Vencido') AS vencidos
         FROM pqrsd p
         JOIN tipo t ON p.id_tipo = t.id_tipo
         GROUP BY t.nombre_tipo
         ORDER BY total DESC`
      );
      res.json(r.rows);
    } catch (e) { next(e); }
  },
  statsByEstado: async (req, res, next) => {
    try {
      if (!requireAdmin(req, res)) return;
      const r = await db.query(
        `SELECT p.estado_pqrsd::text AS estado, COUNT(*) AS total
         FROM pqrsd p
         GROUP BY p.estado_pqrsd
         ORDER BY total DESC`
      );
      res.json(r.rows);
    } catch (e) { next(e); }
  },
  // Dependencia management
  listDependencias: async (req, res, next) => {
    try {
      if (!requireAdmin(req, res)) return;
      const data = await Dependencia.getAll();
      res.json(data);
    } catch (e) { next(e); }
  },
  createDependencia: async (req, res, next) => {
    try {
      if (!requireAdmin(req, res)) return;
      const { nombre_dependencia } = req.body;
      if (!nombre_dependencia) return res.status(400).json({ error: 'nombre_dependencia requerido' });
      const d = await Dependencia.create(nombre_dependencia);
      res.status(201).json(d);
    } catch (e) { next(e); }
  },
  updateDependencia: async (req, res, next) => {
    try {
      if (!requireAdmin(req, res)) return;
      const id = parseInt(req.params.id);
      const { nombre_dependencia } = req.body;
      if (!id || !nombre_dependencia) return res.status(400).json({ error: 'Datos inválidos' });
      await Dependencia.update(id, nombre_dependencia);
      res.json({ message: 'Actualizado' });
    } catch (e) { next(e); }
  },

 


 

  exportarPqrsd: async (req, res, next) => {
    try {
      if (!requireAdmin(req, res)) return;

      const result = await db.query(`
        SELECT 
          p.id_pqrsd,
          p.numero_radicado,
          p.descripcion_pqrsd,
          p.fecha_creacion,
          p.fecha_vencimiento,
          p.estado_actual,
          p.nombre_tipo,
          p.cliente_nombre,
          p.cliente_email,
          p.cliente_telefono,
          p.nombre_dependencia
        FROM vista_pqrsd_completa p
        ORDER BY p.fecha_creacion DESC
      `);

      // Crear Excel
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('PQRS');
      
      worksheet.columns = [
        { header: 'ID', key: 'id_pqrsd', width: 10 },
        { header: 'Radicado', key: 'numero_radicado', width: 15 },
        { header: 'Descripción', key: 'descripcion_pqrsd', width: 30 },
        { header: 'Fecha Creación', key: 'fecha_creacion', width: 20 },
        { header: 'Fecha Vencimiento', key: 'fecha_vencimiento', width: 20 },
        { header: 'Estado', key: 'estado_actual', width: 15 },
        { header: 'Tipo', key: 'nombre_tipo', width: 15 },
        { header: 'Cliente', key: 'cliente_nombre', width: 20 },
        { header: 'Email', key: 'cliente_email', width: 25 },
        { header: 'Teléfono', key: 'cliente_telefono', width: 15 },
        { header: 'Dependencia', key: 'nombre_dependencia', width: 20 }
      ];

      worksheet.addRows(result.rows);

      // Enviar archivo
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', 'attachment; filename="pqrsd.xlsx"');

      await workbook.xlsx.write(res);
      res.end();

    } catch (e) {
      next(e);
    }
  },


 // Asegúrate de tu conexión

exportarPqrsdPDF: async (req, res, next) => {
  try {
    if (!requireAdmin(req, res)) return;

    // 1. Consultar los datos de la BD
    const result = await db.query(`
      SELECT 
        p.id_pqrsd,
        p.numero_radicado,
        p.descripcion_pqrsd,
        p.fecha_creacion,
        p.fecha_vencimiento,
        p.estado_actual,
        p.nombre_tipo,
        p.cliente_nombre,
        p.cliente_email,
        p.cliente_telefono,
        p.nombre_dependencia
      FROM vista_pqrsd_completa p
      ORDER BY p.fecha_creacion DESC
    `);

    const data = result.rows;
    if (!data.length) {
      return res.status(404).send('No hay registros de PQRSD');
    }

    // 2. Crear documento PDF (apaisado)
    const doc = new PDFDocument({ margin: 40, size: 'A4', layout: 'landscape' });
    const fecha = new Date().toLocaleDateString('es-CO');

    // Headers HTTP
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="pqrsd.pdf"');
    doc.pipe(res);

    // 3. Logo
    const logoPath = path.join(__dirname, '..', 'public', 'media', 'Logo_principal.png');
    try {
      doc.image(logoPath, 40, 20, { width: 150 });
    } catch (err) {
      console.warn('⚠️ No se pudo cargar el logo:', err.message);
    }
    doc.moveDown(2);

    // Encabezado
    doc.fontSize(20).fillColor('#003366').text('Reporte de PQRSD', { align: 'center' });
    doc.fontSize(12).fillColor('gray').text(`Generado el ${fecha}`, { align: 'center' });
    doc.moveDown(2);

    // Línea separadora
    doc.moveTo(40, doc.y).lineTo(doc.page.width - 40, doc.y).strokeColor('#003366').lineWidth(1).stroke();
    doc.moveDown(1);

    // 4. Configuración dinámica de la tabla
    const columns = [
      { header: 'ID', key: 'id_pqrsd' },
      { header: 'Radicado', key: 'numero_radicado' },
      { header: 'Cliente', key: 'cliente_nombre' },
      { header: 'Email', key: 'cliente_email' },
      { header: 'Teléfono', key: 'cliente_telefono' },
      { header: 'Tipo', key: 'nombre_tipo' },
      { header: 'Estado', key: 'estado_actual' },
      { header: 'Dependencia', key: 'nombre_dependencia' },
      { header: 'Descripción', key: 'descripcion_pqrsd' }
    ];

    const availableWidth = doc.page.width - 80; // margen izquierdo y derecho (40 + 40)
    const colWidth = availableWidth / columns.length;
    const startX = 40;
    let startY = doc.y;

    const headerHeight = 30;
    doc.fontSize(9).font('Helvetica-Bold').fillColor('#fff')
      .rect(startX, startY, availableWidth, headerHeight)
      .fill('#003366').stroke();

    let offsetX = startX;
    columns.forEach(col => {
      doc.fillColor('#fff').text(col.header, offsetX + 3, startY + 8, { 
        width: colWidth - 6, 
        align: 'center' 
      });
      offsetX += colWidth;
    });

    let currentY = startY + headerHeight;

    // 5. Filas de datos
    const rowHeight = 28;
    data.forEach((row, index) => {
      const bgColor = index % 2 === 0 ? '#f9f9f9' : '#ffffff';
      doc.rect(startX, currentY, availableWidth, rowHeight).fill(bgColor);

      // Dibujar bordes externos
      doc.strokeColor('#cccccc').lineWidth(0.5)
        .rect(startX, currentY, availableWidth, rowHeight).stroke();

      // 👉 Dibujar líneas verticales de las columnas
      for (let i = 0; i <= columns.length; i++) {
        const xPos = startX + i * colWidth;
        doc.moveTo(xPos, currentY).lineTo(xPos, currentY + rowHeight).stroke();
      }

      // Insertar texto
      let offsetX = startX;
      columns.forEach(col => {
        doc.font('Helvetica').fontSize(8).fillColor('#000')
          .text(row[col.key] ? row[col.key].toString() : '', offsetX + 3, currentY + 8, { 
            width: colWidth - 6, 
            align: 'left' 
          });
        offsetX += colWidth;
      });

      currentY += rowHeight;

      // Salto de página
      if (currentY > doc.page.height - 80) {
        doc.addPage({ layout: 'landscape' });
        currentY = 50;
      }
    });

    // 6. Pie de página
    const pageCount = doc.bufferedPageRange().count;
    for (let i = 0; i < pageCount; i++) {
      doc.switchToPage(i);

      doc.moveTo(40, doc.page.height - 60).lineTo(doc.page.width - 40, doc.page.height - 60)
        .strokeColor('#003366').lineWidth(1).stroke();

      doc.fontSize(8).fillColor('gray')
        .text(`Página ${i + 1} de ${pageCount}`, 40, doc.page.height - 50, { align: 'center' })
        .text('Sistema de Gestión PQRSd', 40, doc.page.height - 40, { align: 'center' });
    }

    doc.end();

  } catch (err) {
    next(err);
  }
}






}








 
