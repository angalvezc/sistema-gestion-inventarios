import { useState } from 'react';
import Icon from './Icon.jsx';

// Campo de contraseña con botón para mostrarla u ocultarla.
// Recibe las mismas props que un <input> normal.
export default function PasswordInput({ className = '', ...props }) {
  const [visible, setVisible] = useState(false);
  const label = visible ? 'Ocultar contraseña' : 'Mostrar contraseña';
  return (
    <div className="password-input">
      <input {...props} className={`input ${className}`.trim()} type={visible ? 'text' : 'password'} />
      <button
        type="button"
        className="password-toggle"
        onClick={() => setVisible((v) => !v)}
        aria-label={label}
        aria-pressed={visible}
        title={label}
      >
        <Icon name={visible ? 'eyeOff' : 'eye'} size={18} />
      </button>
    </div>
  );
}
