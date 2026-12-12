// Rutas /api/v1/auth/** (Entrega 2, §2.1)
const express = require('express');
const { asyncHandler } = require('./errorHandler');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Identidad que pone el API Gateway en X-User-Id después de validar el JWT.
function requestUserId(req) {
  const id = req.get('x-user-id');
  return id && UUID_RE.test(id) ? id : null;
}

function bearerToken(req) {
  const header = req.headers.authorization || '';
  return header.startsWith('Bearer ') ? header.slice(7) : null;
}

function authRoutes(authService) {
  const router = express.Router();

  // Público: autentica y devuelve el JWT.
  router.post('/login', asyncHandler(async (req, res) => {
    res.json(await authService.login(req.body));
  }));

  // Renueva el access token usando el refresh token.
  router.post('/refresh', asyncHandler(async (req, res) => {
    res.json(await authService.refresh(req.body));
  }));

  // Cierre de sesión (RF08): revoca el refresh token. La credencial es el propio
  // refresh token (igual que /refresh), así funciona aunque el access token ya venció.
  router.post('/logout', asyncHandler(async (req, res) => {
    await authService.logout(req.body);
    res.status(204).end();
  }));

  // Público: pide el enlace de recuperación. Siempre 202 con el mismo mensaje.
  router.post('/forgot-password', asyncHandler(async (req, res) => {
    await authService.requestPasswordReset(req.body);
    res.status(202).json({
      message: 'Si el correo está registrado, se generó un enlace para restablecer la contraseña.',
    });
  }));

  // Público: fija la contraseña nueva con el token del enlace.
  router.post('/reset-password', asyncHandler(async (req, res) => {
    await authService.resetPassword(req.body);
    res.status(204).end();
  }));

  // Autenticado (cualquier rol): cambia la contraseña y devuelve tokens nuevos.
  router.post('/change-password', asyncHandler(async (req, res) => {
    res.json(await authService.changePassword(requestUserId(req), req.body));
  }));

  // Interno: devuelve los claims si el token es válido.
  router.get('/validate', (req, res) => {
    res.json(authService.validate(bearerToken(req)));
  });

  return router;
}

module.exports = { authRoutes };
