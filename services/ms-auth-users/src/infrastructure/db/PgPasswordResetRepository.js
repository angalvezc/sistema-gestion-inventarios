// Adaptador PostgreSQL para los tokens de recuperación de contraseña
// (tabla password_reset_token de db_auth).
class PgPasswordResetRepository {
  constructor(pool) {
    this.pool = pool;
  }

  async save({ userId, tokenHash, expiresAt }) {
    await this.pool.query(
      'INSERT INTO password_reset_token (user_id, token_hash, expires_at) VALUES ($1, $2, $3)',
      [userId, tokenHash, expiresAt],
    );
  }

  // Marca el token como usado y devuelve su usuario, en una sola sentencia:
  // si llegan dos peticiones con el mismo token a la vez, solo una lo consigue.
  async consume(tokenHash) {
    const { rows } = await this.pool.query(
      `UPDATE password_reset_token SET used_at = now()
       WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
       RETURNING user_id`,
      [tokenHash],
    );
    return rows[0] ? { userId: rows[0].user_id } : null;
  }

  // Al pedir un enlace nuevo, los anteriores del mismo usuario dejan de servir.
  async invalidateAllForUser(userId) {
    await this.pool.query(
      'UPDATE password_reset_token SET used_at = now() WHERE user_id = $1 AND used_at IS NULL',
      [userId],
    );
  }
}

module.exports = { PgPasswordResetRepository };
