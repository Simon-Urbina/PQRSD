const db = require('../config/database');

class Respuesta {
  static async create({ id_pqrsd, id_funcionario, descripcion_respuesta, archivo_adjunto = null, es_respuesta_final = true }) {
    const res = await db.query(
      `INSERT INTO respuesta (id_pqrsd, id_funcionario, descripcion_respuesta, archivo_adjunto, es_respuesta_final)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [id_pqrsd, id_funcionario, descripcion_respuesta, archivo_adjunto, es_respuesta_final]
    );
    return res.rows[0];
  }

  static async listByPqrsd(id_pqrsd) {
    const res = await db.query(
      `SELECT r.*, u.nombre_usuario as funcionario_nombre, f.cod_funcionario
       FROM respuesta r
       JOIN funcionario f ON r.id_funcionario=f.id_funcionario
       JOIN usuario u ON f.id_usuario=u.id_usuario
       WHERE r.id_pqrsd=$1 ORDER BY r.fecha_respuesta ASC`,
      [id_pqrsd]
    );
    return res.rows;
  }
}

module.exports = Respuesta;
