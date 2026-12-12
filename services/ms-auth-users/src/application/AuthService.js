// Casos de uso de autenticación: login, refresh, validación de token,
// recuperación y cambio de contraseña (RF01, RNF07).
// Recibe sus dependencias (puertos) por constructor: no sabe si detrás hay
// PostgreSQL, bcrypt o JWT. Eso es lo que hace "hexagonal" a este servicio (RNF11).
const { ValidationError, UnauthorizedError } = require('../domain/errors');
const { normalizeEmail, toPublicUser, assertValidNewPassword } = require('../domain/user');

class AuthService {
  constructor({
    userRepository,
    refreshTokenRepository,
    passwordResetRepository,
    passwordHasher,
    tokenService,
    resetNotifier,
    resetTtl = 900,
  }) {
    this.users = userRepository;
    this.refreshTokens = refreshTokenRepository;
    this.resets = passwordResetRepository;
    this.hasher = passwordHasher;
    this.tokens = tokenService;
    this.notifier = resetNotifier;
    this.resetTtl = resetTtl;
  }

  async login({ email, password } = {}) {
    if (!email || !password) {
      throw new ValidationError('email y password son obligatorios');
    }
    const user = await this.users.findByEmail(normalizeEmail(email));
    const valid = user && user.active && (await this.hasher.compare(password, user.passwordHash));
    if (!valid) {
      // Mismo mensaje para usuario inexistente, inactivo o contraseña errada:
      // no le revelamos a un atacante cuál de las tres falló.
      throw new UnauthorizedError('Credenciales inválidas');
    }
    await this.users.updateLastLogin(user.id);
    user.lastLoginAt = new Date(); // refleja en la respuesta el login que se acaba de registrar
    return this.#issueTokens(user);
  }

  async refresh({ refreshToken } = {}) {
    if (!refreshToken) throw new ValidationError('refreshToken es obligatorio');

    const stored = await this.refreshTokens.findValidByHash(this.tokens.hashRefreshToken(refreshToken));
    if (!stored) throw new UnauthorizedError('Refresh token inválido o expirado');

    const user = await this.users.findById(stored.userId);
    if (!user || !user.active) throw new UnauthorizedError('Usuario inactivo');

    // Rotación: cada refresh token sirve una sola vez.
    await this.refreshTokens.revoke(stored.id);
    return this.#issueTokens(user);
  }

  // RF08 (Entrega 4): cierre de sesión. Revoca el refresh token en el servidor, así
  // ya no sirve para pedir tokens nuevos aunque alguien lo haya copiado. El access
  // token que ya se emitió vence solo (15 minutos). Es idempotente: si el token ya
  // estaba revocado o vencido, no pasa nada.
  async logout({ refreshToken } = {}) {
    if (!refreshToken) throw new ValidationError('refreshToken es obligatorio');
    const stored = await this.refreshTokens.findValidByHash(this.tokens.hashRefreshToken(refreshToken));
    if (stored) await this.refreshTokens.revoke(stored.id);
  }

  // Usado por GET /auth/validate (endpoint interno, Entrega 2 §2.1).
  validate(accessToken) {
    if (!accessToken) throw new UnauthorizedError('Falta el token');
    try {
      return this.tokens.verifyAccessToken(accessToken);
    } catch {
      throw new UnauthorizedError('Token inválido o expirado');
    }
  }

  // Paso 1 de la recuperación: genera un enlace de un solo uso.
  // No devuelve nada: la respuesta es la misma exista o no el correo, para no
  // revelarle a un atacante qué correos están registrados.
  async requestPasswordReset({ email } = {}) {
    if (!email) throw new ValidationError('email es obligatorio');
    const user = await this.users.findByEmail(normalizeEmail(email));
    if (!user || !user.active) return;

    await this.resets.invalidateAllForUser(user.id);
    const reset = this.tokens.generateResetToken(this.resetTtl);
    await this.resets.save({ userId: user.id, tokenHash: reset.hash, expiresAt: reset.expiresAt });
    await this.notifier.send({ email: user.email, token: reset.token, expiresAt: reset.expiresAt });
  }

  // Paso 2 de la recuperación: con el token del enlace se fija la contraseña nueva.
  async resetPassword({ token, newPassword } = {}) {
    if (!token) throw new ValidationError('token es obligatorio');
    assertValidNewPassword(newPassword);

    const consumed = await this.resets.consume(this.tokens.hashRefreshToken(token));
    if (!consumed) throw new UnauthorizedError('El enlace de recuperación no es válido o ya venció');

    const user = await this.users.findById(consumed.userId);
    if (!user || !user.active) throw new UnauthorizedError('Usuario inactivo');

    await this.users.update(user.id, { passwordHash: await this.hasher.hash(newPassword) });
    // Quien tenía la contraseña anterior pierde las sesiones abiertas.
    await this.refreshTokens.revokeAllForUser(user.id);
  }

  // Cambio de contraseña con sesión iniciada. userId lo pone el API Gateway
  // (X-User-Id) después de validar el JWT.
  async changePassword(userId, { currentPassword, newPassword } = {}) {
    if (!userId) throw new UnauthorizedError('No autenticado');
    if (!currentPassword) throw new ValidationError('currentPassword es obligatorio');
    assertValidNewPassword(newPassword);

    const user = await this.users.findById(userId);
    if (!user || !user.active) throw new UnauthorizedError('Usuario inactivo');
    if (!(await this.hasher.compare(currentPassword, user.passwordHash))) {
      throw new ValidationError('La contraseña actual no es correcta', ['currentPassword: no coincide']);
    }
    if (currentPassword === newPassword) {
      throw new ValidationError('La contraseña nueva debe ser distinta de la actual', ['newPassword: igual a la actual']);
    }

    await this.users.update(user.id, { passwordHash: await this.hasher.hash(newPassword) });
    // Se cierran las demás sesiones y se entregan tokens nuevos para esta.
    await this.refreshTokens.revokeAllForUser(user.id);
    return this.#issueTokens(user);
  }

  async #issueTokens(user) {
    const accessToken = this.tokens.signAccessToken({ sub: user.id, email: user.email, role: user.role });
    const refresh = this.tokens.generateRefreshToken();
    await this.refreshTokens.save({ userId: user.id, tokenHash: refresh.hash, expiresAt: refresh.expiresAt });
    return {
      accessToken,
      refreshToken: refresh.token,
      expiresIn: this.tokens.accessTtl,
      user: toPublicUser(user),
    };
  }
}

module.exports = { AuthService };
