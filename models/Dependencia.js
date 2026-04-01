const db = require('../config/database');

class Dependencia {
  static async getAll() {
    const res = await db.query('SELECT * FROM dependencia ORDER BY nombre_dependencia');
    return res.rows;
  }

  static async create(nombre_dependencia) {
    const res = await db.query(
      'INSERT INTO dependencia (nombre_dependencia) VALUES ($1) RETURNING *',
      [nombre_dependencia]
    );
    return res.rows[0];
  }

  static async update(id_dependencia, nombre_dependencia) {
    await db.query(
      'UPDATE dependencia SET nombre_dependencia=$1 WHERE id_dependencia=$2',
      [nombre_dependencia, id_dependencia]
    );
    return true;
  }
}

module.exports = Dependencia;
