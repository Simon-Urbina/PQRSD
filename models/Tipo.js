const db = require('../config/database');

class Tipo {
  static async getAll() {
    const res = await db.query('SELECT * FROM tipo ORDER BY id_tipo');
    return res.rows;
  }
}

module.exports = Tipo;
