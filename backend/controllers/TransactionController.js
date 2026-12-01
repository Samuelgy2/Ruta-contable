const pool = require('../db');
const { leerPeriodo } = require('../utils/periodo');
const { leerPaginacion, metaPaginacion } = require('../utils/paginacion');

// Normaliza 'income'/'expense' (frontend legacy) → 'ingreso'/'gasto' (BD, columna transactions.tipo)
function normalizeTipo(tipo) {
  if (tipo === 'income')  return 'ingreso';
  if (tipo === 'expense') return 'gasto';
  return tipo;
}

// Traduce tipo de transacción ('ingreso'/'gasto') → tipo de categoría ('income'/'expense')
// Necesario porque transactions.tipo y categories.type usan vocabularios distintos.
function tipoToCategoryType(tipoNormalizado) {
  if (tipoNormalizado === 'ingreso') return 'income';
  if (tipoNormalizado === 'gasto')   return 'expense';
  return null;
}

// AAAA-MM-DD que exista en el calendario (rechaza 2026-02-30).
const fechaIsoValida = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;

// Busca una categoría por id, validando que exista, esté activa y coincida en tipo.
// Devuelve la fila de categories o null.
async function findValidCategory(categoriaId, tipoNormalizado) {
  if (!categoriaId) return null;
  const categoryType = tipoToCategoryType(tipoNormalizado);
  const result = await pool.query(
    `SELECT id, name, type, active FROM categories WHERE id = $1`,
    [categoriaId]
  );
  if (result.rows.length === 0) return null;
  const cat = result.rows[0];
  if (!cat.active) return { ...cat, _error: 'inactive' };
  if (categoryType && cat.type !== categoryType) return { ...cat, _error: 'type_mismatch' };
  return cat;
}

// Fallback temporal: si el frontend todavía manda "categoria" como texto en vez de
// categoriaId, intenta resolverla contra categories.name (case-insensitive).
// Permite migrar el frontend sin romper la creación de transacciones mientras tanto.
async function resolveCategoryByName(categoriaNombre, tipoNormalizado) {
  if (!categoriaNombre) return null;
  const categoryType = tipoToCategoryType(tipoNormalizado);
  const result = await pool.query(
    `SELECT id, name, type, active FROM categories
     WHERE LOWER(name) = LOWER($1) AND ($2::varchar IS NULL OR type = $2)
     LIMIT 1`,
    [categoriaNombre.trim(), categoryType]
  );
  const cat = result.rows[0];
  if (cat && !cat.active) return { ...cat, _error: 'inactive' }; // mismo criterio que findValidCategory
  return cat || null;
}

// El LEFT JOIN con pagos_pasarela distingue los movimientos que entraron por la
// pasarela de los cargados a mano por el administrador.
const SELECT_WITH_CATEGORY = `
  SELECT t.*, c.name AS categoria_nombre, c.type AS categoria_tipo, u.username AS creado_por_username,
         s.nombre       AS socio_nombre,
         p.id           AS pago_id,
         p.referencia   AS pago_referencia,
         p.estado       AS pago_estado,
         p.proveedor    AS pago_proveedor,
         CASE WHEN p.id IS NULL THEN 'manual' ELSE 'pasarela' END AS origen
  FROM transactions t
  LEFT JOIN categories c ON c.id = t.categoria_id
  LEFT JOIN users u ON u.id = t.created_by
  LEFT JOIN socio s ON s.id_socio = t.id_socio
  LEFT JOIN pagos_pasarela p ON p.transaction_id = t.id
`;

// memberId opcional desde el frontend → transactions.id_socio.
// Devuelve { idSocio } o { error } si el id no es válido o el socio no existe.
async function resolveMemberId(memberId) {
  if (memberId === undefined || memberId === null || memberId === '') return { idSocio: null };
  const idSocio = parseInt(memberId, 10);
  if (isNaN(idSocio)) return { error: 'memberId debe ser numérico.' };
  const socio = await pool.query('SELECT id_socio FROM socio WHERE id_socio = $1', [idSocio]);
  if (socio.rows.length === 0) return { error: 'El socio indicado no existe.' };
  return { idSocio };
}

// GET /api/transactions
async function getAll(req, res) {
  try {
    const { tipo, mes, anio, categoriaId, fechaInicio, fechaFin, search = '' } = req.query;

    // RF-028 RN-006.2: rango de fechas válido.
    if ([fechaInicio, fechaFin].some(f => f && !fechaIsoValida(f))) {
      return res.status(400).json({ success: false, message: 'Las fechas deben tener el formato AAAA-MM-DD' });
    }
    if (fechaInicio && fechaFin && fechaFin < fechaInicio) {
      return res.status(400).json({ success: false, message: 'La fecha final no puede ser menor que la fecha inicial' });
    }

    const periodo = leerPeriodo(anio, mes);
    if (periodo.error) {
      return res.status(400).json({ success: false, message: periodo.error });
    }

    let conditions = [];
    let params = [];
    let i = 1;

    if (tipo) {
      conditions.push(`t.tipo = $${i++}`);
      params.push(normalizeTipo(tipo));
    }
    // Periodo como rango sobre la columna: así se usa el índice de transactions.fecha.
    if (periodo.rango) {
      conditions.push(`t.fecha >= $${i++} AND t.fecha < $${i++}`);
      params.push(periodo.rango.inicio, periodo.rango.fin);
    } else if (periodo.mes) {
      // Solo mes, sin año (ese mes de cualquier año): no hay rango posible.
      conditions.push(`EXTRACT(MONTH FROM t.fecha) = $${i++}`);
      params.push(periodo.mes);
    }
    if (categoriaId) {
      conditions.push(`t.categoria_id = $${i++}`);
      params.push(parseInt(categoriaId));
    }
    if (fechaInicio) {
      conditions.push(`t.fecha >= $${i++}`);
      params.push(fechaInicio);
    }
    if (fechaFin) {
      conditions.push(`t.fecha <= $${i++}`);
      params.push(fechaFin);
    }
    if (search) {
      conditions.push(`(t.descripcion ILIKE $${i} OR c.name ILIKE $${i})`);
      params.push(`%${search}%`);
      i++;
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    // t.id desempata: sin un orden total, dos páginas podrían repetir o saltarse filas.
    const orden = 'ORDER BY t.fecha DESC, t.created_at DESC, t.id DESC';

    // Sin ?page ni ?limit se responde la lista completa (reportes y exportaciones).
    const paginacion = leerPaginacion(req.query);
    if (!paginacion) {
      const result = await pool.query(`${SELECT_WITH_CATEGORY} ${where} ${orden}`, params);
      return res.json({ success: true, data: result.rows });
    }

    const [total, result] = await Promise.all([
      pool.query(
        `SELECT COUNT(*)::int AS total
           FROM transactions t
           LEFT JOIN categories c ON c.id = t.categoria_id
           ${where}`,
        params
      ),
      pool.query(
        `${SELECT_WITH_CATEGORY} ${where} ${orden} LIMIT $${i++} OFFSET $${i++}`,
        [...params, paginacion.limit, paginacion.offset]
      ),
    ]);

    res.json({
      success: true,
      data: result.rows,
      paginacion: metaPaginacion(paginacion, total.rows[0].total),
    });
  } catch (error) {
    console.error('Error getAll transactions:', error);
    res.status(500).json({ success: false, message: 'Error al obtener transacciones' });
  }
}

// GET /api/transactions/:id
async function getById(req, res) {
  try {
    const { id } = req.params;
    const result = await pool.query(
      `${SELECT_WITH_CATEGORY} WHERE t.id = $1`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Transacción no encontrada' });
    }

    res.json({ success: true, data: result.rows[0] });
  } catch (error) {
    console.error('Error getById transaction:', error);
    res.status(500).json({ success: false, message: 'Error al obtener transacción' });
  }
}

// POST /api/transactions
async function create(req, res) {
  try {
    const { tipo, monto, fecha, descripcion, categoriaId, categoria, metodoPago, referencia, memberId } = req.body;

    // RN-001: monto numérico positivo mayor a cero
    const montoNum = parseFloat(monto);
    if (!monto || isNaN(montoNum) || montoNum <= 0) {
      return res.status(400).json({
        success: false,
        message: 'El monto debe ser un valor numérico positivo mayor a cero.',
      });
    }

    // RN-002: fecha válida y obligatoria
    const fechaDate = new Date(fecha);
    const hoy = new Date();
    hoy.setHours(23, 59, 59, 999); // permite hasta el final del día de hoy

    if (!fecha || isNaN(Date.parse(fecha)) || fechaDate > hoy) {
      return res.status(400).json({
        success: false,
        message: 'RN-002: Debe ingresar una fecha válida para la transacción.',
      });
    }

    // tipo obligatorio
    if (!tipo) {
      return res.status(400).json({ success: false, message: 'El tipo de transacción es obligatorio.' });
    }

    const tipoNormalizado = normalizeTipo(tipo);
    if (!descripcion || String(descripcion).trim() === '') {
      return res.status(400).json({ success: false, message: 'La descripción es obligatoria' });
    }
    if (!['ingreso', 'gasto'].includes(tipoNormalizado)) {
      return res.status(400).json({
        success: false,
        message: "tipo debe ser 'ingreso' o 'gasto'",
      });
    }

    // RN-003: categoría obligatoria — ahora resuelta contra la tabla categories.
    // Se acepta categoriaId (preferido) o categoria como texto (legacy, se resuelve por nombre).
    let categoryRow = null;
    if (categoriaId) {
      categoryRow = await findValidCategory(categoriaId, tipoNormalizado);
    } else if (categoria && categoria.trim() !== '') {
      categoryRow = await resolveCategoryByName(categoria, tipoNormalizado);
    }

    if (!categoryRow) {
      return res.status(400).json({
        success: false,
        message: 'RN-003: Debe seleccionar una categoría válida para la transacción.',
      });
    }
    if (categoryRow._error === 'inactive') {
      return res.status(400).json({
        success: false,
        message: 'La categoría seleccionada está inactiva.',
      });
    }
    if (categoryRow._error === 'type_mismatch') {
      return res.status(400).json({
        success: false,
        message: `La categoría "${categoryRow.name}" no corresponde a un ${tipoNormalizado === 'ingreso' ? 'ingreso' : 'gasto'}.`,
      });
    }

    // RN-004: usuario responsable desde el token (inyectado por requireAdmin)
    const responsableId = req.user?.id ?? null;

    const socio = await resolveMemberId(memberId);
    if (socio.error) {
      return res.status(400).json({ success: false, message: socio.error });
    }

    const result = await pool.query(
      `INSERT INTO transactions
        (tipo, monto, fecha, descripcion, categoria_id, metodo_pago, created_by, referencia, id_socio)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        tipoNormalizado,
        montoNum,
        fecha,
        descripcion || null,
        categoryRow.id,
        metodoPago  || null,
        responsableId,
        referencia  || null,
        socio.idSocio,
      ]
    );

    res.status(201).json({
      success: true,
      data: result.rows[0],
      message: 'Transacción registrada correctamente',
    });
  } catch (error) {
    console.error('Error create transaction:', error);
    res.status(500).json({ success: false, message: 'Error al crear transacción' });
  }
}

// PUT /api/transactions/:id
async function update(req, res) {
  try {
    const { id } = req.params;
    const { tipo, monto, fecha, descripcion, categoriaId, categoria, metodoPago, referencia, memberId } = req.body;

    const existing = await pool.query('SELECT * FROM transactions WHERE id = $1', [id]);
    if (descripcion !== undefined && String(descripcion).trim() === '') {
      return res.status(400).json({ success: false, message: 'La descripción es obligatoria' });
    }
    if (existing.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Transacción no encontrada' });
    }

    const tipoNormalizado = tipo ? normalizeTipo(tipo) : existing.rows[0].tipo;
    if (tipo && !['ingreso', 'gasto'].includes(tipoNormalizado)) {
      return res.status(400).json({
        success: false,
        message: "tipo debe ser 'ingreso' o 'gasto'",
      });
    }

    // Solo se revalida categoría si el request trae categoriaId o categoria
    let categoryRow = null;
    if (categoriaId) {
      categoryRow = await findValidCategory(categoriaId, tipoNormalizado);
    } else if (categoria && categoria.trim() !== '') {
      categoryRow = await resolveCategoryByName(categoria, tipoNormalizado);
    }

    if ((categoriaId || categoria) && !categoryRow) {
      return res.status(400).json({
        success: false,
        message: 'RN-003: Debe seleccionar una categoría válida para la transacción.',
      });
    }
    if (categoryRow?._error === 'inactive') {
      return res.status(400).json({
        success: false,
        message: 'La categoría seleccionada está inactiva.',
      });
    }
    if (categoryRow?._error === 'type_mismatch') {
      return res.status(400).json({
        success: false,
        message: `La categoría "${categoryRow.name}" no corresponde a un ${tipoNormalizado === 'ingreso' ? 'ingreso' : 'gasto'}.`,
      });
    }

    const socio = await resolveMemberId(memberId);
    if (socio.error) {
      return res.status(400).json({ success: false, message: socio.error });
    }

    const result = await pool.query(
      `UPDATE transactions SET
        tipo        = COALESCE($1, tipo),
        monto       = COALESCE($2, monto),
        fecha       = COALESCE($3, fecha),
        descripcion = COALESCE($4, descripcion),
        categoria_id= COALESCE($5, categoria_id),
        metodo_pago = COALESCE($6, metodo_pago),
        referencia  = COALESCE($7, referencia),
        id_socio    = COALESCE($8, id_socio)
       WHERE id = $9
       RETURNING *`,
      [
        tipo        ? tipoNormalizado     : null,
        monto       ? parseFloat(monto)   : null,
        fecha       || null,
        descripcion || null,
        categoryRow ? categoryRow.id      : null,
        metodoPago  || null,
        referencia  || null,
        socio.idSocio,
        id,
      ]
    );

    res.json({
      success: true,
      data: result.rows[0],
      message: 'Transacción actualizada correctamente',
    });
  } catch (error) {
    console.error('Error update transaction:', error);
    res.status(500).json({ success: false, message: 'Error al actualizar transacción' });
  }
}

// DELETE /api/transactions/:id
async function remove(req, res) {
  try {
    const { id } = req.params;
    const result = await pool.query(
      'DELETE FROM transactions WHERE id = $1 RETURNING id', [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Transacción no encontrada' });
    }

    res.json({ success: true, message: 'Transacción eliminada correctamente' });
  } catch (error) {
    console.error('Error delete transaction:', error);
    res.status(500).json({ success: false, message: 'Error al eliminar transacción' });
  }
}

module.exports = { getAll, getById, create, update, remove };