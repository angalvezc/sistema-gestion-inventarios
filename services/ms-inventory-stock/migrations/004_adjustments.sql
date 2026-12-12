-- RF04 (Entrega 4): ajustes de inventario. Corrigen el saldo cuando el conteo físico
-- no coincide con el sistema (faltante, sobrante, error de digitación). Se registran
-- aparte de las entradas y salidas para que el Kardex muestre que fue un ajuste.
ALTER TABLE stock_movement DROP CONSTRAINT IF EXISTS stock_movement_type_check;
ALTER TABLE stock_movement ADD CONSTRAINT stock_movement_type_check
  CHECK (type IN ('ENTRY', 'EXIT', 'TRANSFER_IN', 'TRANSFER_OUT', 'RETURN_IN', 'ADJUSTMENT_IN', 'ADJUSTMENT_OUT'));
