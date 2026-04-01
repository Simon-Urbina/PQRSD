// config/bootstrap.js
// Auto-aplica database/schema2.sql si la base no tiene tablas clave.
// Activado por defecto en NODE_ENV=development. Puedes desactivar con AUTO_APPLY_SCHEMA=false

const fs = require('fs');
const path = require('path');
const db = require('./database');

async function ensureSchema() {
  const auto = (process.env.NODE_ENV || 'development') === 'development' && String(process.env.AUTO_APPLY_SCHEMA || 'true') !== 'false';
  if (!auto) return { applied: false, reason: 'AUTO_APPLY_SCHEMA=false o no es entorno de desarrollo' };

  // ¿Existe una tabla clave?
  try {
    await db.query('SELECT 1 FROM usuario LIMIT 1');
    return { applied: false, reason: 'Tablas ya existen' };
  } catch (e) {
    // No existe, continuar
  }

  const schemaPath = path.join(__dirname, '..', 'database', 'schema2.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');

  const client = await db.pool.connect();
  try {
    console.log('[bootstrap] Aplicando schema2.sql ...');
    // Ejecutar todo el script; contiene múltiples sentencias y DO $$ ... $$
    await client.query(sql);
    console.log('[bootstrap] Esquema aplicado correctamente');
    return { applied: true };
  } catch (err) {
    console.error('[bootstrap] Error al aplicar schema2.sql:', err.message);
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { ensureSchema };
