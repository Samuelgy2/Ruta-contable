// Rangos de fechas de un periodo contable, para filtrar con
//   fecha >= inicio AND fecha < fin
// en lugar de EXTRACT(...) o date_trunc(...) sobre la columna. Con una función
// alrededor de la columna PostgreSQL no puede usar su índice; con el rango sí.
// `fin` es exclusivo: el primer día del periodo siguiente.

const ANIO_MINIMO = 2000;
const ANIO_MAXIMO = 2100;

const primerDia = (anio, mes) => `${String(anio).padStart(4, '0')}-${String(mes).padStart(2, '0')}-01`;

// rangoMes(2026, 12) → { inicio: '2026-12-01', fin: '2027-01-01' }
function rangoMes(anio, mes) {
  return {
    inicio: primerDia(anio, mes),
    fin: mes === 12 ? primerDia(anio + 1, 1) : primerDia(anio, mes + 1),
  };
}

// rangoAnio(2026) → { inicio: '2026-01-01', fin: '2027-01-01' }
function rangoAnio(anio) {
  return { inicio: primerDia(anio, 1), fin: primerDia(anio + 1, 1) };
}

// Interpreta los filtros ?anio=&mes= de un listado. Devuelve:
//   { error }            si algún valor no es válido
//   { rango, mes: null } con año (y opcionalmente mes): filtro por rango
//   { rango: null, mes } con solo mes (ese mes de cualquier año): no hay rango posible
//   { rango: null, mes: null } sin filtro de periodo
function leerPeriodo(anio, mes) {
  const hayAnio = anio !== undefined && anio !== '';
  const hayMes = mes !== undefined && mes !== '';
  const a = hayAnio ? Number(anio) : null;
  const m = hayMes ? Number(mes) : null;

  if (hayAnio && (!Number.isInteger(a) || a < ANIO_MINIMO || a > ANIO_MAXIMO)) {
    return { error: `Periodo inválido: anio entre ${ANIO_MINIMO} y ${ANIO_MAXIMO}` };
  }
  if (hayMes && (!Number.isInteger(m) || m < 1 || m > 12)) {
    return { error: 'Periodo inválido: mes entre 1 y 12' };
  }

  if (hayAnio && hayMes) return { rango: rangoMes(a, m), mes: null };
  if (hayAnio) return { rango: rangoAnio(a), mes: null };
  return { rango: null, mes: m };
}

module.exports = { rangoMes, rangoAnio, leerPeriodo };
