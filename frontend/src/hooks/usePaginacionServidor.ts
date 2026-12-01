import { useCallback, useState } from 'react';
import { TAMANO_PAGINA } from './usePaginacion';

// Paginación resuelta por el backend (?page=&limit=): la vista sólo guarda en
// qué página está y cuántos registros dice el servidor que hay en total.
// Devuelve la misma forma que usePaginacion para pasarla tal cual a <Paginacion>.
export function usePaginacionServidor(tamano: number = TAMANO_PAGINA) {
  const [pagina, setPagina] = useState(1);
  const [total, setTotalInterno] = useState(0);

  const totalPaginas = Math.max(1, Math.ceil(total / tamano));
  const inicio = (pagina - 1) * tamano;

  // Guarda el total que respondió el servidor. Si la página actual quedó fuera
  // de rango (se borraron registros), retrocede a la última que existe.
  const setTotal = useCallback((nuevoTotal: number) => {
    setTotalInterno(nuevoTotal);
    setPagina(p => Math.min(p, Math.max(1, Math.ceil(nuevoTotal / tamano))));
  }, [tamano]);

  // Vuelve a la primera página; se llama al cambiar un filtro.
  const reiniciar = useCallback(() => setPagina(1), []);

  return {
    pagina,
    totalPaginas,
    total,
    tamano,
    // Índices 1-based para "Mostrando 1–5 de 23".
    desde: total === 0 ? 0 : inicio + 1,
    hasta: Math.min(inicio + tamano, total),
    irA: (p: number) => setPagina(Math.min(Math.max(1, p), totalPaginas)),
    anterior: () => setPagina(p => Math.max(1, p - 1)),
    siguiente: () => setPagina(p => Math.min(totalPaginas, p + 1)),
    setTotal,
    reiniciar,
  };
}
