import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';

// Saldo actual de un producto en cada bodega (GET /stock/{productId}).
// Devuelve { byWarehouse: { [warehouseId]: quantity }, loading, reload }.
export default function useBalance(productId) {
  const [state, setState] = useState({ byWarehouse: null, loading: false });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!productId) {
      setState({ byWarehouse: null, loading: false });
      return undefined;
    }
    let cancelled = false;
    setState((s) => ({ ...s, loading: true }));
    api
      .get(`/stock/${productId}`)
      .then((res) => {
        if (cancelled) return;
        const byWarehouse = Object.fromEntries((res?.warehouses || []).map((w) => [w.warehouseId, w.quantity]));
        setState({ byWarehouse, loading: false });
      })
      .catch(() => !cancelled && setState({ byWarehouse: null, loading: false }));
    return () => {
      cancelled = true;
    };
  }, [productId, tick]);

  return { ...state, reload: () => setTick((t) => t + 1) };
}
