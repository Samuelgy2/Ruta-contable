-- Rollback de 20261112_indice_transactions_fecha.up.sql: quita el índice que creó.

BEGIN;

DROP INDEX public.idx_transactions_fecha;

COMMIT;
