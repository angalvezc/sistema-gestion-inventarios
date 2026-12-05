import { useCallback, useState } from 'react';

// Comprobantes registrados en esta sesión del navegador. ms-inventory-stock no
// tiene un endpoint para listar movimientos: el historial completo es el Kardex.
export default function useReceipts(key) {
  const storageKey = `logitech.receipts.${key}`;
  const [receipts, setReceipts] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem(storageKey)) || [];
    } catch {
      return [];
    }
  });

  const add = useCallback(
    (receipt) => {
      setReceipts((list) => {
        const next = [receipt, ...list].slice(0, 12);
        sessionStorage.setItem(storageKey, JSON.stringify(next));
        return next;
      });
    },
    [storageKey],
  );

  return [receipts, add];
}
