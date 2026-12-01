-- Índice sobre transactions.fecha. Los filtros de periodo del listado, del
-- resumen y del cierre mensual comparan la columna por rango
-- (fecha >= inicio AND fecha < fin) y hasta ahora no tenían índice que usar.
-- Nombre según la regla N8: idx_<tabla>_<columna>.
-- Tabla pequeña: CREATE INDEX normal, sin CONCURRENTLY.

BEGIN;

CREATE INDEX idx_transactions_fecha ON public.transactions (fecha);

COMMIT;
