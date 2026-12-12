-- db_auth: tokens de recuperación de contraseña (Entrega 4, RF de autenticación).
-- Igual que refresh_token: solo se guarda el SHA-256 del token, nunca el token plano.
-- Cada token sirve una sola vez (used_at) y vence a los pocos minutos (expires_at).

CREATE TABLE password_reset_token (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES users(id),
  token_hash VARCHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_password_reset_user ON password_reset_token(user_id);
