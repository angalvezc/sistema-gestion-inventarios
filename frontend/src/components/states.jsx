import Icon from './Icon.jsx';

// Estados de carga, error y vacío compartidos por todas las pantallas.

export function Skeleton({ lines = 3 }) {
  return (
    <div className="skeleton" aria-busy="true" aria-label="Cargando">
      {Array.from({ length: lines }, (_, i) => (
        <span key={i} style={{ width: `${90 - i * 18}%` }} />
      ))}
    </div>
  );
}

export function ErrorNote({ error, onRetry }) {
  const message =
    error?.status === 0
      ? 'No hay conexión con el servidor.'
      : error?.status === 503 || error?.status === 502
        ? 'El servicio no está disponible en este momento.'
        : error?.message || 'No se pudo cargar la información.';
  return (
    <div className="error-note" role="alert">
      <Icon name="alert" size={18} />
      <span>{message}</span>
      {onRetry && (
        <button type="button" className="link-btn" onClick={onRetry}>
          <Icon name="refresh" size={16} /> Reintentar
        </button>
      )}
    </div>
  );
}

export function EmptyNote({ children }) {
  return <p className="empty-note">{children}</p>;
}
