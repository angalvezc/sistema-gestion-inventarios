// Adaptador que "entrega" el enlace de recuperación de contraseña.
//
// El proyecto no tiene servidor de correo (agregarlo sería una tecnología nueva,
// fuera de lo visto en clase), así que el enlace se escribe en el log del servicio.
// Se consulta con:
//   Docker Compose: docker compose logs ms-auth-users
//   Kubernetes:     bash k8s/logs.sh ms-auth-users
// Para enviarlo por correo bastaría otro adaptador con el mismo método send():
// AuthService no cambia (arquitectura hexagonal, RNF11).
class LogPasswordResetNotifier {
  constructor({ frontendUrl }) {
    this.frontendUrl = String(frontendUrl || '').replace(/\/+$/, '');
  }

  async send({ email, token, expiresAt }) {
    const link = `${this.frontendUrl}/restablecer-contrasena?token=${token}`;
    console.log(
      `[ms-auth-users] [RECUPERACION] Enlace para ${email} (vence ${expiresAt.toISOString()}): ${link}`,
    );
  }
}

module.exports = { LogPasswordResetNotifier };
