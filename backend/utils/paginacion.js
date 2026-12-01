// Paginación opcional de los listados (?page=&limit=).
//
// Sin ninguno de los dos parámetros el endpoint responde la lista completa,
// como siempre: los reportes, las exportaciones y los desplegables la necesitan
// entera. Con ellos responde una página y añade `paginacion` a la respuesta.

const LIMITE_POR_DEFECTO = 20;
const LIMITE_MAXIMO = 100;

// Devuelve null si la petición no pide paginar; si no, { page, limit, offset }.
function leerPaginacion(query = {}) {
  if (query.page === undefined && query.limit === undefined) return null;

  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(LIMITE_MAXIMO, Math.max(1, parseInt(query.limit, 10) || LIMITE_POR_DEFECTO));
  return { page, limit, offset: (page - 1) * limit };
}

// Bloque `paginacion` de la respuesta, a partir del total de filas del filtro.
function metaPaginacion({ page, limit }, total) {
  return { page, limit, total, totalPaginas: Math.max(1, Math.ceil(total / limit)) };
}

module.exports = { leerPaginacion, metaPaginacion, LIMITE_MAXIMO };
