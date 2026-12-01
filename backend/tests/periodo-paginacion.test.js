// Utilidades puras de los listados: rango de fechas de un periodo y paginación (sin base de datos).
// Ejecutar: node --test tests/periodo-paginacion.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const { rangoMes, rangoAnio, leerPeriodo } = require('../utils/periodo');
const { leerPaginacion, metaPaginacion, LIMITE_MAXIMO } = require('../utils/paginacion');

test('rangoMes: fin exclusivo en el primer día del mes siguiente, también en diciembre', () => {
  assert.deepEqual(rangoMes(2026, 2), { inicio: '2026-02-01', fin: '2026-03-01' });
  assert.deepEqual(rangoMes(2026, 12), { inicio: '2026-12-01', fin: '2027-01-01' });
  assert.deepEqual(rangoAnio(2026), { inicio: '2026-01-01', fin: '2027-01-01' });
});

test('leerPeriodo: año y mes dan rango; solo mes no puede darlo', () => {
  assert.deepEqual(leerPeriodo('2026', '11'), { rango: { inicio: '2026-11-01', fin: '2026-12-01' }, mes: null });
  assert.deepEqual(leerPeriodo('2026', undefined), { rango: { inicio: '2026-01-01', fin: '2027-01-01' }, mes: null });
  assert.deepEqual(leerPeriodo(undefined, '3'), { rango: null, mes: 3 });
  assert.deepEqual(leerPeriodo(undefined, undefined), { rango: null, mes: null });
  assert.deepEqual(leerPeriodo('', ''), { rango: null, mes: null });
});

test('leerPeriodo: rechaza valores que no son un periodo', () => {
  assert.match(leerPeriodo('abc', '3').error, /anio/);
  assert.match(leerPeriodo('1999', '3').error, /anio/);
  assert.match(leerPeriodo('2026', '13').error, /mes/);
  assert.match(leerPeriodo('2026', '1.5').error, /mes/);
});

test('leerPaginacion: sin page ni limit no se pagina (lista completa)', () => {
  assert.equal(leerPaginacion({}), null);
  assert.equal(leerPaginacion({ search: 'x' }), null);
});

test('leerPaginacion: acota la página y el tamaño', () => {
  assert.deepEqual(leerPaginacion({ page: '3', limit: '5' }), { page: 3, limit: 5, offset: 10 });
  assert.deepEqual(leerPaginacion({ page: '-2', limit: '0' }), { page: 1, limit: 20, offset: 0 });
  assert.equal(leerPaginacion({ limit: '999' }).limit, LIMITE_MAXIMO);
});

test('metaPaginacion: siempre hay al menos una página', () => {
  assert.deepEqual(metaPaginacion({ page: 1, limit: 5 }, 0), { page: 1, limit: 5, total: 0, totalPaginas: 1 });
  assert.equal(metaPaginacion({ page: 1, limit: 5 }, 11).totalPaginas, 3);
});
