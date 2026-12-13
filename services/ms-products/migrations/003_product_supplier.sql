-- Entrega 4: proveedor principal de cada producto.
-- El proveedor vive en db_suppliers (otro microservicio), así que aquí solo se guarda
-- su UUID, sin llave foránea (RNF02: base de datos por servicio). ms-products valida
-- por REST contra ms-suppliers que exista y esté activo al crear o cambiar el producto.
-- Nullable: los productos existentes quedan sin proveedor hasta que se les asigne.
ALTER TABLE product ADD COLUMN supplier_id UUID;
CREATE INDEX idx_product_supplier ON product (supplier_id);
