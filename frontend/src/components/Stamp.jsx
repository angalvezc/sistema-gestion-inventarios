import './stamp.css';

// Sello de estado. Se "estampa" una sola vez al aparecer (el gesto propio del sistema)
// y nunca tapa datos: vive en el talón del cupón o al lado del dato.
const STAMPS = {
  // Órdenes de compra (ms-purchases)
  DRAFT: { label: 'Borrador', tone: 'mute' },
  APPROVED: { label: 'Aprobada', tone: 'navy' },
  RECEIVED: { label: 'Recibida', tone: 'carbon' },
  CANCELLED: { label: 'Anulada', tone: 'void' },
  // Alertas de stock (ms-inventory-stock)
  LOW: { label: 'Stock bajo', tone: 'warn' },
  OUT_OF_STOCK: { label: 'Agotado', tone: 'void' },
  OK: { label: 'En orden', tone: 'ok' },
};

export default function Stamp({ status, label, tone, size = 'md', animate = true }) {
  const preset = STAMPS[status] || {};
  const text = label || preset.label || status;
  const color = tone || preset.tone || 'navy';
  return (
    <span className={`stamp stamp-${color} stamp-${size} ${animate ? 'stamp-press' : ''}`}>
      <span className="caps">{text}</span>
    </span>
  );
}
