import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import './overlays.css';

// Avisos breves ("Movimiento registrado"). Se anuncian a lectores de pantalla.
const ToastContext = createContext(() => {});

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const seq = useRef(0);
  const layer = useRef(null);

  // Los avisos van en la capa superior (popover) para verse por encima de un
  // diálogo abierto: si no, el fondo oscuro del diálogo los tapa.
  useEffect(() => {
    const el = layer.current;
    if (!el?.showPopover) return;
    if (toasts.length) {
      if (el.matches(':popover-open')) el.hidePopover();
      el.showPopover();
    } else if (el.matches(':popover-open')) {
      el.hidePopover();
    }
  }, [toasts]);

  const notify = useCallback((message, tone = 'ok') => {
    seq.current += 1;
    const id = seq.current;
    setToasts((list) => [...list, { id, message, tone }]);
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), 4500);
  }, []);

  return (
    <ToastContext.Provider value={notify}>
      {children}
      <div className="toasts" role="status" aria-live="polite" popover="manual" ref={layer}>
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.tone}`}>
            <Icon name={t.tone === 'void' ? 'alert' : 'check'} size={18} />
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
