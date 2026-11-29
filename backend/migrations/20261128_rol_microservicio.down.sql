-- Rollback de 20261128_rol_microservicio.up.sql.
-- Borra las políticas, los permisos y el rol.

BEGIN;

DROP POLICY microservicio_rt_transactions ON public.transactions;
DROP POLICY microservicio_rt_categories ON public.categories;

REVOKE ALL ON public.transactions FROM microservicio_rt;
REVOKE ALL ON SEQUENCE public.transactions_id_seq FROM microservicio_rt;
REVOKE ALL ON public.categories FROM microservicio_rt;
REVOKE USAGE ON SCHEMA public FROM microservicio_rt;

DROP ROLE microservicio_rt;

COMMIT;
