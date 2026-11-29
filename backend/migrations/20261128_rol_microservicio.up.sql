-- Rol del microservicio Java (Spring Boot + bot de Telegram) de transacciones.
-- 1. Rol propio microservicio_rt con el mínimo de permisos: lee y escribe
--    transactions y solo lee categories (para buscar la categoría por nombre).
--    No ve users, socio ni ninguna otra tabla. La contraseña NO va en este
--    archivo: se asigna aparte con ALTER ROLE microservicio_rt PASSWORD '...';
--    hasta entonces no puede entrar.
-- 2. Todas las tablas tienen RLS sin políticas (el backend Node usa postgres,
--    que tiene BYPASSRLS). Un rol nuevo no vería filas, así que se agregan
--    políticas solo para microservicio_rt en las dos tablas que usa.
-- Las comprobaciones de FK (categories, users, socio) y los ON DELETE SET NULL
-- de otras tablas los ejecuta Postgres como dueño de la tabla, sin RLS, así que
-- el rol no necesita permisos sobre esas tablas.
-- Rollback: 20261128_rol_microservicio.down.sql

BEGIN;

CREATE ROLE microservicio_rt LOGIN NOINHERIT;
COMMENT ON ROLE microservicio_rt IS 'Microservicio Java de transacciones. Solo transactions (lectura y escritura) y categories (lectura).';

GRANT USAGE ON SCHEMA public TO microservicio_rt;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.transactions TO microservicio_rt;
GRANT USAGE ON SEQUENCE public.transactions_id_seq TO microservicio_rt;
GRANT SELECT ON public.categories TO microservicio_rt;

CREATE POLICY microservicio_rt_transactions ON public.transactions
  FOR ALL TO microservicio_rt USING (true) WITH CHECK (true);
CREATE POLICY microservicio_rt_categories ON public.categories
  FOR SELECT TO microservicio_rt USING (true);

COMMIT;
