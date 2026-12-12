-- RF02 (Entrega 4): subcategorías. Una categoría puede tener una categoría padre
-- (un solo nivel: Computadores > Portátiles). Sin padre = categoría principal.
ALTER TABLE category ADD COLUMN parent_id INT REFERENCES category(id);
CREATE INDEX idx_category_parent ON category (parent_id);
