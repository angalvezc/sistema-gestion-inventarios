import { useEffect, useRef } from 'react';
import Icon from './Icon.jsx';
import './overlays.css';

// Diálogo modal sobre <dialog> nativo: atrapa el foco y se cierra con Esc.
// Se usa solo cuando la tarea necesita foco protegido (formularios, confirmaciones).
export default function Dialog({ open, title, onClose, children, footer, tone, wide }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={`dialog ${tone ? `dialog-${tone}` : ''} ${wide ? 'dialog-wide' : ''}`}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        // Clic en el fondo (fuera de la tarjeta) cierra.
        if (e.target === ref.current) onClose();
      }}
      aria-labelledby="dialog-title"
    >
      {open && (
        <div className="dialog-card">
          <header className="dialog-head">
            <span className="coupon-tab caps" id="dialog-title">
              {title}
            </span>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
              <Icon name="close" size={18} />
            </button>
          </header>
          <div className="dialog-body">{children}</div>
          {footer && <footer className="dialog-foot">{footer}</footer>}
        </div>
      )}
    </dialog>
  );
}

// Confirmación de una acción (por ejemplo desactivar un usuario).
export function ConfirmDialog({ open, title, message, confirmLabel, onConfirm, onClose, busy, tone = 'void' }) {
  return (
    <Dialog
      open={open}
      title={title}
      onClose={onClose}
      tone={tone}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button type="button" className={`btn ${tone === 'void' ? 'btn-void' : ''}`} onClick={onConfirm} disabled={busy}>
            {busy && <span className="spinner" aria-hidden="true" />}
            {confirmLabel}
          </button>
        </>
      }
    >
      <p>{message}</p>
    </Dialog>
  );
}
