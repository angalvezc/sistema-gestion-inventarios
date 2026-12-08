import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { modulesFor, ROLE_LABELS } from '../auth/permissions.js';
import Icon from '../components/Icon.jsx';
import BrandMark from '../components/BrandMark.jsx';
import './layout.css';

const ICONS = {
  inicio: 'home',
  productos: 'box',
  proveedores: 'supplier',
  stock: 'stock',
  movimientos: 'movement',
  transferencias: 'transfer',
  ordenes: 'order',
  devoluciones: 'returns',
  kardex: 'kardex',
  dashboard: 'chart',
  usuarios: 'users',
};

function initials(name = '') {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
}

const today = new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'long' });

export default function AppLayout() {
  const { user, role, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const location = useLocation();

  // Al navegar en tablet/celular, el menú se cierra solo.
  useEffect(() => setOpen(false), [location.pathname]);

  // Agrupa los módulos permitidos por sección, conservando el orden.
  const groups = [];
  modulesFor(role).forEach((m) => {
    let group = groups.find((g) => g.name === m.group);
    if (!group) groups.push((group = { name: m.group, items: [] }));
    group.items.push(m);
  });

  return (
    <div className={`shell ${open ? 'nav-open' : ''}`}>
      <aside className="rail" aria-label="Navegación principal">
        <div className="rail-brand">
          <BrandMark />
          <div>
            <strong>StockFlow</strong>
            <span>Inventarios</span>
          </div>
          <button type="button" className="rail-close" onClick={() => setOpen(false)} aria-label="Cerrar menú">
            <Icon name="close" />
          </button>
        </div>

        <nav className="rail-nav">
          {groups.map((group) => (
            <div className="rail-group" key={group.name}>
              {group.name !== 'General' && <p className="rail-group-name caps">{group.name}</p>}
              <ul>
                {group.items.map((m) => (
                  <li key={m.key}>
                    <NavLink to={m.path} end={m.path === '/'} className="rail-link">
                      <Icon name={ICONS[m.key]} />
                      <span>{m.label}</span>
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className="rail-foot">
          <span className="caps">StockFlow Solutions S.A.S.</span>
          <span>Manizales · Medellín</span>
        </div>
      </aside>

      <div className="rail-scrim" onClick={() => setOpen(false)} aria-hidden="true" />

      <div className="workspace">
        <header className="topbar">
          <button type="button" className="topbar-menu" onClick={() => setOpen(true)} aria-label="Abrir menú">
            <Icon name="menu" />
          </button>
          <p className="topbar-date">{today.format(new Date())}</p>
          <div className="topbar-user">
            <span className="avatar" aria-hidden="true">
              {initials(user?.fullName)}
            </span>
            <div className="topbar-who">
              <strong>{user?.fullName}</strong>
              <span className="role-tag caps">{ROLE_LABELS[role] || role}</span>
            </div>
            <NavLink to="/cambiar-contrasena" className="topbar-logout topbar-password" title="Cambiar contraseña">
              <Icon name="lock" size={18} />
              <span>Contraseña</span>
            </NavLink>
            <button type="button" className="topbar-logout" onClick={logout}>
              <Icon name="logout" size={18} />
              <span>Salir</span>
            </button>
          </div>
        </header>

        <main className="page" id="contenido">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
