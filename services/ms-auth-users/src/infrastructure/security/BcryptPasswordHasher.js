// Adaptador de hashing de contraseñas. En db_auth solo se guarda password_hash.
//
// Entrega 4 (optimización de M02): se usa "bcrypt" (nativo, C++) en lugar de
// "bcryptjs" (JavaScript puro). bcryptjs calculaba en el único hilo de Node, así que
// los logins simultáneos se atendían en fila (~14 logins/s). bcrypt nativo calcula en
// el pool de hilos de libuv: varios logins en paralelo y unas 3-4 veces más rápido.
// El algoritmo y el costo (10) son los mismos, así que la seguridad no cambia, y los
// hashes ya guardados ($2a$ de bcryptjs) se siguen verificando sin migrar nada.
const bcrypt = require('bcrypt');

const SALT_ROUNDS = 10;

class BcryptPasswordHasher {
  hash(plain) {
    return bcrypt.hash(plain, SALT_ROUNDS);
  }

  compare(plain, hash) {
    return bcrypt.compare(plain, hash);
  }
}

module.exports = { BcryptPasswordHasher };
