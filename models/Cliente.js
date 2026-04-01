const db = require('../config/database');
const User = require('./User');

class Cliente {
  static async create(userData) {
    const client = await db.pool.connect();
    
    try {
      await client.query('BEGIN');
      // Create a savepoint so we can recover from unique violations without aborting the whole tx
      await client.query('SAVEPOINT sp_user');
      
      // Create user first (within the same transaction client)
      let user;
      try {
        user = await User.create({
          ...userData,
          tipo_usuario: 'Cliente'
        }, client);
      } catch (err) {
        // Unique violation: user may already exist, fetch and continue idempotently
        if (err && err.code === '23505') {
          // Rollback only the failed insert and keep transaction active
          await client.query('ROLLBACK TO SAVEPOINT sp_user');
          user = null;
          if (userData.email_usuario) {
            const r1 = await client.query('SELECT * FROM usuario WHERE email_usuario = $1 LIMIT 1', [userData.email_usuario]);
            if (r1.rows[0]) user = r1.rows[0];
          }
          if (!user && userData.numero_identificacion) {
            const r2 = await client.query('SELECT * FROM usuario WHERE numero_identificacion = $1 LIMIT 1', [userData.numero_identificacion]);
            if (r2.rows[0]) user = r2.rows[0];
          }
          if (!user) throw err; // cannot resolve, rethrow
        } else {
          throw err;
        }
      }
      
      // Create client record
      let clientRow;
      const existing = await client.query('SELECT * FROM cliente WHERE id_usuario = $1 LIMIT 1', [user.id_usuario]);
      if (existing.rows[0]) {
        clientRow = existing.rows[0];
      } else {
        const clientResult = await client.query(
          'INSERT INTO cliente (id_usuario) VALUES ($1) RETURNING *',
          [user.id_usuario]
        );
        clientRow = clientResult.rows[0];
      }
      
      await client.query('COMMIT');
      
      return {
        ...user,
        cliente_id: clientRow.id_cliente
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  static async findById(id) {
    try {
      const result = await db.query(
        `SELECT u.*, c.id_cliente, c.fecha_registro, i.nombre_identificacion
         FROM usuario u
         JOIN cliente c ON u.id_usuario = c.id_usuario
         JOIN identificacion i ON u.tipo_identificacion_id = i.id_identificacion
         WHERE c.id_cliente = $1 AND u.activo = true`,
        [id]
      );
      return result.rows[0];
    } catch (error) {
      throw error;
    }
  }

  static async findByUserId(userId) {
    try {
      const result = await db.query(
        `SELECT u.*, c.id_cliente, c.fecha_registro, i.nombre_identificacion
         FROM usuario u
         JOIN cliente c ON u.id_usuario = c.id_usuario
         JOIN identificacion i ON u.tipo_identificacion_id = i.id_identificacion
         WHERE u.id_usuario = $1 AND u.activo = true`,
        [userId]
      );
      return result.rows[0];
    } catch (error) {
      throw error;
    }
  }

  static async findByEmail(email) {
    try {
      const result = await db.query(
        `SELECT u.*, c.id_cliente, c.fecha_registro, i.nombre_identificacion
         FROM usuario u
         JOIN cliente c ON u.id_usuario = c.id_usuario
         JOIN identificacion i ON u.tipo_identificacion_id = i.id_identificacion
         WHERE u.email_usuario = $1 AND u.activo = true`,
        [email]
      );
      return result.rows[0];
    } catch (error) {
      throw error;
    }
  }

  static async getAll(limit = 50, offset = 0) {
    try {
      const result = await db.query(
        `SELECT u.*, c.id_cliente, c.fecha_registro, i.nombre_identificacion
         FROM usuario u
         JOIN cliente c ON u.id_usuario = c.id_usuario
         JOIN identificacion i ON u.tipo_identificacion_id = i.id_identificacion
         WHERE u.activo = true
         ORDER BY c.fecha_registro DESC
         LIMIT $1 OFFSET $2`,
        [limit, offset]
      );
      return result.rows;
    } catch (error) {
      throw error;
    }
  }

  static async getPqrsdCount(clienteId) {
    try {
      const result = await db.query(
        'SELECT COUNT(*) as total FROM pqrsd WHERE id_cliente = $1',
        [clienteId]
      );
      return parseInt(result.rows[0].total);
    } catch (error) {
      throw error;
    }
  }

  static async getPqrsdByStatus(clienteId) {
    try {
      const result = await db.query(
        `SELECT estado_pqrsd, COUNT(*) as cantidad
         FROM pqrsd 
         WHERE id_cliente = $1
         GROUP BY estado_pqrsd`,
        [clienteId]
      );
      return result.rows;
    } catch (error) {
      throw error;
    }
  }
}

module.exports = Cliente;
