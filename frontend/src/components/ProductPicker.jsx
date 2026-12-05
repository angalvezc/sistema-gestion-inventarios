import { useEffect, useId, useRef, useState } from 'react';
import { api } from '../api/client.js';
import Icon from './Icon.jsx';
import './overlays.css';

// Buscador de productos del catálogo por nombre, SKU o código de barras
// (GET /products?q=). Lo usan Movimientos, Transferencias y los módulos de compras.
//   <ProductPicker value={product} onChange={setProduct} />
export default function ProductPicker({ value, onChange, label = 'Producto', id, required, invalid }) {
  const autoId = useId();
  const inputId = id || `product-${autoId}`;
  const listId = `${inputId}-list`;
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const boxRef = useRef(null);

  // Búsqueda con espera de 250 ms para no consultar en cada tecla.
  useEffect(() => {
    if (!open) return undefined;
    const text = query.trim();
    let cancelled = false;
    const timer = setTimeout(() => {
      setLoading(true);
      setError('');
      api
        .get('/products', { q: text || undefined, size: 8 })
        .then((page) => {
          if (cancelled) return;
          setResults(page?.content || []);
          setActive(0);
        })
        .catch(() => !cancelled && setError('No se pudo consultar el catálogo.'))
        .finally(() => !cancelled && setLoading(false));
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, open]);

  // Cerrar al hacer clic fuera.
  useEffect(() => {
    const onDoc = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  function choose(product) {
    onChange(product);
    setQuery('');
    setOpen(false);
  }

  function onKeyDown(e) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && open && results[active]) {
      e.preventDefault();
      choose(results[active]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  }

  return (
    <div className="field picker" ref={boxRef}>
      <label htmlFor={inputId} className="caps">
        {label}
      </label>

      {value ? (
        <div className="picker-chosen">
          <div>
            <span className="cell-title">{value.name}</span>
            <span className="cell-code">{value.sku}</span>
          </div>
          <button type="button" className="link-btn" onClick={() => onChange(null)}>
            Cambiar
          </button>
        </div>
      ) : (
        <div className="picker-input">
          <Icon name="search" size={18} />
          <input
            id={inputId}
            className="input"
            type="search"
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={open && results[active] ? `${listId}-${active}` : undefined}
            aria-invalid={invalid || undefined}
            placeholder="Nombre, SKU o código de barras"
            value={query}
            required={required}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
            autoComplete="off"
          />
        </div>
      )}

      {open && !value && (
        <ul className="picker-list" id={listId} role="listbox">
          {loading && <li className="picker-note">Buscando…</li>}
          {!loading && error && <li className="picker-note is-void">{error}</li>}
          {!loading && !error && results.length === 0 && <li className="picker-note">Ningún producto coincide con “{query}”.</li>}
          {!loading &&
            results.map((p, i) => (
              <li
                key={p.id}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                className={i === active ? 'is-active' : ''}
                onMouseDown={(e) => {
                  e.preventDefault();
                  choose(p);
                }}
                onMouseEnter={() => setActive(i)}
              >
                <span className="cell-title">{p.name}</span>
                <span className="cell-code">
                  {p.sku}
                  {p.barcode ? ` · ${p.barcode}` : ''}
                </span>
              </li>
            ))}
        </ul>
      )}
    </div>
  );
}
