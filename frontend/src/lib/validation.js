// Validaciones de formulario iguales a las del backend, para avisar ANTES de enviar.
// El backend sigue siendo la autoridad: estas solo evitan viajes inútiles.

// ms-products (domain/product.js)
export const SKU_RE = /^[A-Z0-9][A-Z0-9-]{1,39}$/; // 2-40: letras, números y guiones
export const BARCODE_RE = /^\d{8,14}$/; // EAN-8, EAN-13, GTIN-14

// ms-suppliers (domain/supplier.js)
export const NIT_RE = /^(\d{6,15})-(\d)$/;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PHONE_RE = /^[0-9+()\- ]{7,30}$/;

// Pesos oficiales de la DIAN, aplicados desde el último dígito hacia la izquierda.
const DIAN_WEIGHTS = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];

export function nitCheckDigit(number) {
  const digits = String(number).split('').reverse();
  const sum = digits.reduce((acc, d, i) => acc + Number(d) * DIAN_WEIGHTS[i], 0);
  const remainder = sum % 11;
  return remainder > 1 ? 11 - remainder : remainder;
}

// Devuelve null si el NIT es válido, o el mensaje del problema.
export function nitProblem(nit) {
  const value = String(nit || '').trim();
  if (!value) return 'Escribe el NIT.';
  const match = NIT_RE.exec(value);
  if (!match) return 'Formato 900123456-7: número, guion y dígito de verificación.';
  const expected = nitCheckDigit(match[1]);
  if (Number(match[2]) !== expected) return `El dígito de verificación no corresponde: para ${match[1]} debe ser ${expected}.`;
  return null;
}

// Mensajes del backend (400 VALIDATION_ERROR trae details como lista de textos).
export function apiProblems(err) {
  if (Array.isArray(err?.details) && err.details.length) return err.details.map(String);
  return [err?.message || 'No se pudo guardar.'];
}

// ms-auth-users (domain/user.js): mínimo de caracteres de una contraseña.
export const MIN_PASSWORD_LENGTH = 8;

// Devuelve null si la contraseña nueva y su confirmación sirven, o el mensaje del problema.
export function passwordProblem(password, confirm) {
  if (String(password || '').length < MIN_PASSWORD_LENGTH) {
    return `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`;
  }
  if (password !== confirm) return 'Las dos contraseñas no coinciden.';
  return null;
}
