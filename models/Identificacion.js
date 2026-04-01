const db = require('../config/database');

class Identificacion {
  static async getAll() {
    const res = await db.query('SELECT * FROM identificacion ORDER BY id_identificacion');
    return res.rows;
  }
}

module.exports = Identificacion;
