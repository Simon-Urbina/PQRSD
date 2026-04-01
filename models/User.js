const db = require('../config/database');
const bcrypt = require('bcrypt');

class User {
  static async findById(id) {
    try {
      const result = await db.query(
        'SELECT * FROM usuario WHERE id_usuario = $1 AND activo = true',
        [id]
      );
      return result.rows[0];
    } catch (error) {
      throw error;
    }
  }

  static async findByEmail(email) {
    try {
      const result = await db.query(
        'SELECT * FROM usuario WHERE email_usuario = $1 AND activo = true',
        [email]
      );
      return result.rows[0];
    } catch (error) {
      throw error;
    }
  }

  static async findByIdentification(numero_identificacion) {
    try {
      const result = await db.query(
        'SELECT * FROM usuario WHERE usuario.numero_identificacion = $1 AND activo = true',
        [numero_identificacion]
      );
      return result.rows[0];
    } catch (error) {
      throw error;
    }
  }

  static async create(userData, client = null) {
    const {
      nombre_usuario,
      tipo_identificacion_id,
      numero_identificacion,
      email_usuario,
      telefono_usuario,
      tipo_usuario
    } = userData;

    try {
      const q = client ? ((text, params) => client.query(text, params)) : db.query;
      const result = await q(
        `INSERT INTO usuario 
         (nombre_usuario, tipo_identificacion_id, numero_identificacion, email_usuario, telefono_usuario, tipo_usuario)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
        [nombre_usuario, tipo_identificacion_id, numero_identificacion, email_usuario, telefono_usuario, tipo_usuario]
      );
      return result.rows[0];
    } catch (error) {
      throw error;
    }
  }

  static async update(id, userData) {
    const {
      nombre_usuario,
      tipo_identificacion_id,
      numero_identificacion,
      email_usuario,
      telefono_usuario
    } = userData;

    try {
      const result = await db.query(
        `UPDATE usuario 
         SET nombre_usuario = $1, tipo_identificacion_id = $2, numero_identificacion = $3,
             email_usuario = $4, telefono_usuario = $5
         WHERE id_usuario = $6 AND activo = true RETURNING *`,
        [nombre_usuario, tipo_identificacion_id, numero_identificacion, email_usuario, telefono_usuario, id]
      );
      return result.rows[0];
    } catch (error) {
      throw error;
    }
  }

  static async deactivate(id) {
    try {
      const result = await db.query(
        'UPDATE usuario SET activo = false WHERE id_usuario = $1 RETURNING *',
        [id]
      );
      return result.rows[0];
    } catch (error) {
      throw error;
    }
  }

  static async getIdentificationTypes() {
    try {
      const result = await db.query('SELECT * FROM identificacion ORDER BY id_identificacion');
      return result.rows;
    } catch (error) {
      throw error;
    }
  }
}

module.exports = User;
