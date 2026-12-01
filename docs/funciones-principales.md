# Funciones principales — Ruta Contable

Guía de lectura del código: qué hace cada función importante del backend y del frontend, dónde vive y con qué se conecta. Escrita a partir del código de la rama `main` (commit `cb538a20`) más las optimizaciones del 12 de noviembre de 2026 que siguen sin confirmar en el árbol de trabajo.

> La rama `fix/problemas-qa-07-nov` (commit `288380a5`) no está fusionada en `main`: `backend/utils/periodoCerrado.js` y su prueba solo existen allí. Todo lo que sigue describe lo que hay realmente en `main`.

## Índice

1. [Mapa general](#1-mapa-general)
2. [Backend](#2-backend)
   - [Arranque e infraestructura](#21-arranque-e-infraestructura)
   - [Autenticación y usuarios](#22-autenticación-y-usuarios)
   - [Contabilidad](#23-contabilidad)
   - [Socios y cobros](#24-socios-y-cobros)
   - [Pagos en línea (PayPal)](#25-pagos-en-línea-paypal)
   - [Compras, inventario y facturas](#26-compras-inventario-y-facturas)
   - [Asistencia, jersey y landing](#27-asistencia-jersey-y-landing)
   - [Portal del socio](#28-portal-del-socio)
3. [Frontend](#3-frontend)
   - [Arranque, sesión y navegación](#31-arranque-sesión-y-navegación)
   - [Capa de acceso a la API](#32-capa-de-acceso-a-la-api)
   - [Hooks de datos](#33-hooks-de-datos)
   - [Componentes transversales](#34-componentes-transversales)
   - [Páginas del administrador](#35-páginas-del-administrador)
   - [Páginas del socio](#36-páginas-del-socio)
   - [Utilidades](#37-utilidades)
4. [Flujos de punta a punta](#4-flujos-de-punta-a-punta)

---

## 1. Mapa general

```
Navegador (React + Vite)
  páginas  →  hooks (useSocios, useCartera…)  →  services (socioService…)  →  api.js (axios + token)
                                                                                   │  HTTP /api/*
Servidor (Express 5)                                                               ▼
  server.js  →  routes/*.js  →  middleware/auth.js  →  controllers/*.js  →  db.js (pool pg)  →  PostgreSQL (Supabase)
                                                              │
                                                              └→ services/paypalClient.js  →  PayPal sandbox
```

Convención del backend: cada archivo de `routes/` solo enlaza una URL con una función de `controllers/` y aplica el middleware de permisos. La lógica vive en el controlador. Cuatro archivos de rutas rompen la convención y tienen la lógica dentro: `routes/auth.js`, `routes/users.js`, `routes/admin.js` y `routes/forgotPassword.js`.

Todas las respuestas siguen la forma `{ success, data, message }`. `routes/admin.js` usa `error` en vez de `message` en los fallos.

---

## 2. Backend

### 2.1 Arranque e infraestructura

**`backend/server.js`** — punto de entrada. Todo corre dentro de una función asíncrona autoejecutada porque primero resuelve la IP del host de la base de datos.

| Bloque | Qué hace |
|---|---|
| Resolución DNS | Convierte `DB_HOST` en una IPv4 y la guarda en `DB_HOST_IP` antes de cargar `db.js`. Evita fallos de conexión con Supabase por IPv6. |
| Validación de entorno | Detiene el proceso si faltan las variables de PayPal, si `PAYPAL_BASE_URL` no apunta al sandbox, o si falta `JWT_SECRET`. |
| Middlewares globales | `morgan` (bitácora de accesos), `helmet` (cabeceras de seguridad), `cors` (orígenes de `CORS_ORIGIN`), `express.json()`, y `apiLimiter` (300 peticiones cada 15 minutos por IP sobre `/api`). |
| Montaje de rutas | 20 routers bajo `/api/*`. `/api/admin/landing` va antes que `/api/admin` para que no lo capture. |
| `GET /health` | Hace `SELECT 1` y responde 200 o 503. Lo usan Render y Docker. |
| Manejador global de errores | Registra el error, guarda una fila en `alerta_sistema` si es un 5xx (aparece en la campana del administrador) y responde sin filtrar el detalle. |
| `verificarEsquema()` | Compara `ESQUEMA_REQUERIDO` (12 tablas y sus columnas clave) contra `information_schema`. Si falta algo, el servidor no arranca. El esquema nunca se crea desde el código: solo con migraciones. |
| `runMonthlyClose()` | Tarea programada el día 1 a las 00:15 (hora de Bogotá). Suma ingresos y gastos confirmados del mes anterior y escribe el cierre en `meses_periodo`. No pisa un periodo ya cerrado. |
| Sondeo de la base | Un `setInterval` hace `SELECT 1` cada 15 segundos para mantener viva la conexión. |
| `start()` | Ejecuta `verificarEsquema()` y abre el puerto. |

**`backend/db.js`** — crea y exporta el `Pool` de `pg` (máximo 10 conexiones, SSL salvo `DB_SSL=false`). Todos los controladores lo importan.

**`backend/middleware/auth.js`** — los tres guardianes de permisos:

- `requireAuth(req, res, next)` — lee `Authorization: Bearer <token>`, verifica el JWT, busca al usuario en `users` y lo deja en `req.user`. Rechaza con 401 si el token no sirve y con 403 si la cuenta está inactiva.
- `requireAdmin(req, res, next)` — igual que el anterior y además exige `role === 'admin'`.
- `requireRole(...roles)` — fábrica que devuelve un middleware; envuelve a `requireAuth` y comprueba que el rol esté en la lista.

**`backend/utils/`**

- `jwt.js` → `firmar(payload)` y `verificar(token)`: único lugar donde se firma y valida el JWT (HS256, 1 día, emisor y audiencia fijos).
- `helpers.js` → `validateInput(username, password)` valida longitudes en el login; `logFailedAttempt(username, ip, reason)` añade una línea a `logs/security.log`.
- `format.js` → `formatCurrency(amount, currency)` formatea montos con `Intl.NumberFormat`. Solo lo usa el resumen del administrador.
- `periodo.js` → `rangoMes(anio, mes)` y `rangoAnio(anio)` devuelven `{ inicio, fin }` para filtrar con `fecha >= inicio AND fecha < fin` (así PostgreSQL usa el índice de la columna); `leerPeriodo(anio, mes)` interpreta los filtros `?anio=&mes=` de un listado y rechaza valores inválidos.
- `paginacion.js` → `leerPaginacion(query)` lee `?page=&limit=` (devuelve `null` si no se pide paginar; máximo 100 por página) y `metaPaginacion(paginacion, total)` arma el bloque `paginacion` de la respuesta.

**`backend/scripts/crear-admin.js`** — script de consola (`npm run crear-admin`) que crea el primer administrador.

### 2.2 Autenticación y usuarios

**`backend/routes/auth.js`**

- `POST /api/auth/login` — el flujo completo de acceso:
  1. Valida el formato con `validateInput`.
  2. Busca al usuario por nombre o correo. Si no existe, igual ejecuta un `bcrypt.compare` contra `HASH_FICTICIO` para que el tiempo de respuesta no revele si la cuenta existe.
  3. Suma el intento fallido **antes** de comprobar la clave, en un solo `UPDATE` atómico. Al quinto intento fija `locked_until` a 15 minutos. Si la cuenta ya está bloqueada, responde 429.
  4. Compara la clave. Si coincide y la cuenta está activa, reinicia el contador y devuelve el usuario con el token.
- `GET /api/auth/verify` — valida el token guardado y devuelve el usuario. El frontend lo llama al abrir la aplicación para recuperar la sesión.
- `loginLimiter` (10 intentos / 15 min) y `registerLimiter` (5 / 15 min) limitan por IP.

**`backend/controllers/AuthController.js`**

- `register(req, res)` — registro público. Normaliza usuario y correo a minúsculas, valida, comprueba duplicados, guarda la clave con bcrypt (coste 12) y crea al usuario **siempre con rol `user`** (el rol nunca se lee del cuerpo). Un disparador de la base crea la fila en `socio_perfil`; aquí solo se rellena el teléfono. No devuelve token: hay que iniciar sesión después.

**`backend/routes/forgotPassword.js`** — recuperación de clave en tres pasos:

- `POST /forgot-password` — genera un código de 6 dígitos (`generateOTP`), lo guarda hasheado con caducidad y lo envía por correo (`buildEmailHTML`; lo envía `enviarCorreo` con la API HTTPS de Brevo). Responde lo mismo exista o no el correo.
- `POST /verify-otp` — compara el código contra el hash. Tras 3 fallos lo invalida. Si acierta, entrega un token temporal de un solo uso.
- `POST /reset-password` — con ese token, guarda la nueva clave.

**`backend/routes/users.js`** — gestión de cuentas por el administrador: listar, `GET /sin-socio` (cuentas con rol `user` sin ficha de socio, para el desplegable de vinculación), crear, editar, `PUT /:id/desbloquear` (quita el bloqueo por intentos fallidos) y eliminar.

### 2.3 Contabilidad

**`backend/controllers/TransactionController.js`** — el libro de ingresos y gastos (tabla `transactions`).

Funciones de apoyo:

- `normalizeTipo(tipo)` — traduce `income`/`expense` (vocabulario antiguo del frontend) a `ingreso`/`gasto` (vocabulario de la base).
- `tipoToCategoryType(tipo)` — la traducción inversa, porque `categories.type` sí usa `income`/`expense`.
- `fechaIsoValida(s)` — acepta solo `AAAA-MM-DD` que exista en el calendario.
- `findValidCategory(id, tipo)` — comprueba que la categoría exista, esté activa y sea del mismo tipo que la transacción.
- `resolveCategoryByName(nombre, tipo)` — respaldo para cuando llega el nombre de la categoría en lugar del id.
- `resolveMemberId(memberId)` — valida el socio asociado, si viene.

Endpoints:

- `getAll` — lista con filtros opcionales: tipo, mes, año, categoría, rango de fechas y texto. Arma el `WHERE` dinámicamente con parámetros numerados. Con `?page=&limit=` responde una sola página y añade `paginacion: { page, limit, total, totalPaginas }`; sin ellos responde la lista completa (la usan los reportes).
- `getById` — una transacción con el nombre de su categoría.
- `create` — aplica las reglas de negocio en orden: monto mayor que cero (RN-001), fecha válida y no futura (RN-002), tipo y descripción obligatorios, categoría válida (RN-003), y toma el responsable del token (RN-004). Luego inserta.
- `update` / `remove` — edición y borrado con las mismas validaciones.

**`backend/routes/admin.js`** — resumen y cierre contable.

- `GET /api/admin/overview?anio=&mes=` — el tablero del administrador. Hace cuatro consultas: conteo de socios, ingresos y gastos confirmados del mes, estado de las cuotas (pagadas, pendientes, morosas) y datos del club. Devuelve cada monto en crudo y formateado.
- `POST /api/admin/cierre-mensual` — cierre manual de un mes. Solo admite meses ya terminados, rechaza con 409 un periodo ya cerrado, suma ingresos y gastos confirmados y guarda el cierre con `INSERT … ON CONFLICT … WHERE cerrado = false`. Ese `WHERE` es lo que impide que dos cierres simultáneos se pisen.
- `GET /api/admin/periodos` — historial de cierres con el usuario que cerró.
- `GET /api/admin/alertas-sistema` y `PUT /alertas-sistema/:id/leida` — errores del servidor guardados por el manejador global.

**`backend/controllers/PeriodoController.js`** — CRUD de `meses_periodo`. `update` y `remove` rechazan con 409 cualquier periodo cerrado; `remove` tampoco borra un periodo que tenga pagos mensuales.

**`backend/controllers/CategoryController.js`** — CRUD de categorías de ingreso y gasto. `update` impide nombres duplicados dentro del mismo tipo; `remove` no borra una categoría con transacciones.

**`backend/controllers/ClubDataController.js`** — datos del club (fila única `system_data.id = 1`). `validarDatosClub(body)` valida nombre, correo, moneda y los umbrales de inasistencia; `get` crea la fila si no existe; `update` la guarda.

### 2.4 Socios y cobros

**`backend/controllers/Membercontroller.js`** — fichas de socio (tabla `socio`).

- `getAll`, `getById` — usan `SELECT_CON_USUARIO`, que añade a cada socio su cuenta de acceso vinculada (`usuarioVinculado`) mediante `socio_perfil`.
- `create`, `update` — validan documento, correo y fecha de nacimiento.
- `remove` — traduce los errores de clave foránea a un mensaje claro cuando el socio tiene registros asociados.
- `vincular` / `desvincular` — enlazan o sueltan la cuenta de acceso de un socio escribiendo `socio_perfil.id_socio`. La base garantiza un usuario por socio; aquí esos errores se convierten en 409.

**`backend/controllers/SocioDocumentoController.js`** — archivos adjuntos del socio, guardados como binario en la base. `subir` recibe el archivo crudo, y `detectarTipo(buf)` identifica PDF, JPG o PNG por los primeros bytes, no por lo que declare el cliente. Límite: 5 MB.

**`backend/controllers/PagoMensualController.js`** — cuotas mensuales (tabla `pago_mensual`).

- `TRANSICIONES_VALIDAS` — tabla que define a qué estado puede pasar cada cuota (por ejemplo, una cuota `cancelado` no cambia más).
- `update` — la función más delicada del módulo. Calcula los días de mora y, si la cuota pasa a `pagado`, llama a la función SQL `registrar_pago_mensual`, que crea el asiento en `transactions` y lo enlaza en la misma transacción. Un `UPDATE` directo a `pagado` lo rechaza una restricción de la base.
- `remove` — solo borra cuotas pendientes.

**`backend/controllers/CarteraController.js`** — cuentas por cobrar (recargos, multas, otros cobros).

- `update` — misma idea que en las cuotas: cobrar un registro usa la función SQL `registrar_pago_cartera` para crear el asiento contable. Un registro ya pagado no se puede modificar ni devolver a pendiente.
- `getTipos`, `createTipo`, `removeTipo` — catálogo de tipos de cartera.

### 2.5 Pagos en línea (PayPal)

**`backend/services/paypalClient.js`** — todas las llamadas salientes a PayPal.

- `peticion(ruta, opciones)` — `fetch` con tiempo límite de 10 segundos y reintentos con espera creciente ante errores 5xx, 429 o fallos de red.
- `obtenerToken()` — pide el token OAuth2 y lo guarda en memoria hasta un minuto antes de que caduque.
- `peticionAutenticada()` — añade ese token a la petición.
- `crearOrden()`, `capturarOrden()`, `consultarOrden()` — las tres operaciones sobre una orden. La referencia propia viaja en `custom_id`.
- `verificarFirmaWebhook(cabeceras, evento)` — pregunta a PayPal si el evento recibido es auténtico.

**`backend/controllers/PagoController.js`**

- `CONCEPTOS` — catálogo de lo que se puede cobrar con su precio. **El monto siempre lo fija el servidor**; el cliente solo elige el concepto.
- `generarReferencia(userId)` — crea la referencia única `RC-<usuario>-<tiempo>-<aleatorio>`, que funciona como clave de idempotencia.
- `checkout` — comprueba que la cuenta tenga socio vinculado, guarda el pago en estado `PENDING`, crea la orden en PayPal y guarda su id. Si PayPal falla, marca el pago como `ERROR`.
- `capturar` — el comprador ya aprobó; bloquea la fila con `FOR UPDATE`, comprueba que el pago sea suyo, cobra en PayPal y aplica el resultado. Si ya estaba procesado, responde lo mismo sin volver a cobrar.
- `webhook` — endpoint público que recibe los avisos de PayPal. Verifica la firma, traduce el evento con la tabla `EVENTOS`, localiza el pago y aplica el resultado. Responde 200 a los eventos repetidos o desconocidos para que PayPal no reintente.
- `aplicarResultado(client, pago, datos)` — el núcleo compartido por `capturar` y `webhook`. Actualiza el pago y, solo si queda `APPROVED` y aún no tiene asiento, inserta el ingreso en `transactions`.
- `vincularMensualidad()` — tras un pago aprobado de mensualidad, busca la cuota pendiente más antigua del socio con el mismo valor y la marca pagada con el asiento ya creado.
- `buscarCategoriaIngreso()` — elige la categoría de ingreso donde cae el pago.
- `getByReferencia` — consulta de un pago; solo su dueño o un administrador.
- `getAll` — listado paginado para el panel.

### 2.6 Compras, inventario y facturas

**`backend/controllers/CompraController.js`** — una compra pasa por `pendiente → aprobada`.

- `create`, `update` — solo se edita mientras está pendiente.
- `aprobar` — cambia el estado y habilita el detalle.
- `addDetalle` — añade una línea a una compra aprobada. Si la línea corresponde a un producto, **suma al stock y registra un movimiento de entrada** en la misma transacción.
- `removeDetalle`, `remove`.

**`backend/controllers/InventarioController.js`**

- Productos: `getAllProducts`, `getProductById`, `createProduct`, `updateProduct` (si cambia el stock registra un movimiento de ajuste), `removeProduct`.
- `createMovimiento` — entrada, salida o ajuste manual. Bloquea el producto con `FOR UPDATE`, calcula el stock nuevo, rechaza si quedaría negativo y guarda el movimiento con el stock anterior y el nuevo.
- `getMovimientos` — historial (últimos 200).
- `getAllCategorias`, `createCategoria`, `getPedidosJersey`.

**`backend/controllers/FacturaController.js`**

- `centavos(v)` y `totalLineaCentavos({cantidad, valorUnitario, descuento, iva})` — todo el dinero se calcula en centavos enteros para evitar errores de coma flotante.
- `validarFactura(body)` — valida cabecera y líneas, exige un socio o un proveedor (uno de los dos) y devuelve los totales ya calculados.
- `enTransaccion(fn)` — abre una transacción, ejecuta `fn` y hace `COMMIT` o `ROLLBACK`.
- `fallo(status, mensaje)` y `responderError()` — permiten cortar una transacción con un código HTTP concreto.
- `create` — inserta la factura, genera el consecutivo `FAC-<año>-<id>` si no viene número, e inserta las líneas.
- `update` — solo facturas emitidas y sin pagos; reemplaza todas las líneas.
- `anular` — un solo `UPDATE` condicionado: solo anula si está emitida y sin pagos.
- `registrarPago` — admite pagos parciales, no permite superar el saldo y marca la factura como `Pagada` al cubrir el total.

### 2.7 Asistencia, jersey y landing

**`backend/controllers/AsistenciaController.js`**

- `getAll`, `getById`, `create`, `update`, `remove` — registros individuales. `getAll` filtra por socio, estado, fechas y nombre (`search`), y pagina con `?page=&limit=` igual que transacciones.
- `saveChecklist` — registra la asistencia de muchos socios para una fecha. Valida que no haya repetidos y que todos estén activos; luego, por cada socio, actualiza el registro si existe o lo crea.
- `getAlertas` — lee el historial de los últimos días, lo agrupa por socio y calcula ausencias acumuladas y la racha máxima de ausencias consecutivas. Devuelve a quienes superan los umbrales configurados.
- `exportarExcel` — genera un `.xlsx` con ExcelJS y lo envía como descarga.

**`backend/controllers/JerseyController.js`** — campañas de uniformes y sus pedidos.

- Administrador: `getCampanas`, `createCampana`, `updateCampana` (editar o cerrar), `getPedidos`, `createPedido`, `updatePedido` (cambio de estado; marcar `Entregado` pone la fecha de hoy), `deletePedido`.
- Socio: `portalGetJersey` (campañas activas con su pedido en cada una) y `portalCrearPedido` (crea el pedido o lo modifica mientras siga en `Solicitado`; máximo 10 unidades).
- Apoyo: `normalizarTallas`, `mapCampana`, `mapPedido`, `idSocioDeUsuario`.

**`backend/controllers/LandingController.js`** — editor de la página pública con borrador, publicación y versiones.

- `limpiarTexto(valor)` — elimina etiquetas HTML y scripts repitiendo la limpieza hasta que el texto no cambie.
- `validarContenido(entrada)` — conserva solo los campos conocidos de las 8 secciones fijas, ya saneados.
- `detectarTipoImagen(buf)` — reconoce JPG, PNG o WEBP por sus bytes.
- `getEstado` — borrador, versión publicada y si hay cambios sin publicar.
- `guardarBorrador`, `publicar` (crea una versión numerada), `listarVersiones`, `restaurarVersion`.
- `subirImagen`, `listarImagenes`, `eliminarImagen` (no borra una imagen en uso).
- `getPublicada` y `archivoImagenPublica` — lo único público: sirven la versión publicada sin sesión.
- `auditar()` — deja constancia de cada cambio en `auditoria`.

### 2.8 Portal del socio

**`backend/controllers/PortalController.js`** — todo filtrado por el usuario de la sesión (`req.user.id`).

- `getResumen` — busca la ficha del socio y lanza cuatro consultas en paralelo: cuotas, cartera, asistencias y pagos en línea. Si la cuenta no está vinculada, devuelve `resumenVacio()`.
- `getPagos` — pagos de la pasarela del propio usuario.
- `updatePerfil` — cambio de datos personales y de contraseña (exige la clave actual).

---

## 3. Frontend

### 3.1 Arranque, sesión y navegación

**`frontend/src/main.tsx`** — monta `<App />` y carga los estilos globales.

**`frontend/src/App.tsx`**

- `App()` — envuelve todo en `AuthProvider` y añade `FeedbackHost` (avisos y diálogos de confirmación).
- Carga diferida — las 13 páginas del administrador y las 4 del portal se declaran con `React.lazy`: cada una se descarga la primera vez que se abre. `CargandoPagina` es lo que se ve mientras llega, y un `ErrorBoundary` por página evita la pantalla en blanco si la descarga falla.
- `AppContent()` — hace de enrutador. La aplicación **no usa una librería de rutas**: la pantalla visible depende de variables de estado (`currentPage`, `currentAdminPage`, `currentPortalPage`).
  - Sin sesión: landing, login, registro o recuperación de clave.
  - Con rol `admin`: `AdminLayout` con una de las 13 páginas del administrador.
  - Con rol `user`: el mismo `AdminLayout` con una de las 4 páginas del portal.
- `handleRegister(data)` — adapta el formulario de registro a lo que espera la API: deriva el nombre de usuario del correo y une nombre y apellido.
- `handleAdminNavigate(pagina)` — cambia de página; redirige los alias antiguos (`users`, `club-data`, `landing`) a pestañas de Configuración.
- `handlePortalNavigate(pagina)` — igual para el portal; solo acepta sus cuatro vistas.

**`frontend/src/features/auth/contexts/AuthContext.tsx`**

- `AuthProvider` — guarda `isAuthenticated` y `currentUser`. Al montar llama a `authService.verify()` para recuperar la sesión guardada.
- `login(username, password)`, `logout()`, `register(userData)` — operaciones de sesión. El registro no inicia sesión.
- `useAuth()` — hook para leer la sesión desde cualquier componente.

**`frontend/src/features/admin/components/AdminLayout.tsx`** — armazón común: menú lateral (`MENU_ITEMS` filtrado por rol), cabecera con el nombre y la campana de notificaciones (solo para administradores).

### 3.2 Capa de acceso a la API

**`frontend/src/services/apiConfig.ts`** — decide la URL del backend: `VITE_API_URL` si está definida; si no, ruta relativa en desarrollo (el proxy de Vite la reenvía al puerto 3001) o el backend de Render en producción. Exporta `API_BASE` y `API_URL`.

**`frontend/src/services/api.js`** — instancia de axios con dos interceptores:

- De petición: añade `Authorization: Bearer <token>` desde `localStorage`.
- De respuesta: tras cualquier escritura correcta (POST, PUT, DELETE) emite un aviso al bus de datos con el recurso afectado; ante un 401 borra el token y el usuario guardados.

**`frontend/src/lib/dataEvents.ts`** — bus de eventos mínimo.

- `resourceFromUrl(url)` — extrae el recurso de la URL (`/pagos-mensuales/3` → `pagos-mensuales`).
- `emitDataChanged(recurso)` — avisa a todos los suscriptores.
- `onDataChanged(listener)` — suscribe y devuelve la función para darse de baja.

**`frontend/src/services/*Service.ts`** — un archivo por módulo (`socioService`, `carteraService`, `facturaService`, `pagoService`…). Cada función es una llamada HTTP que devuelve `response.data`. No contienen lógica.

**`frontend/src/services/authService.js`** — `login` (guarda token y usuario en `localStorage`), `register`, `verify`, `logout`, `getCurrentUser`, `isAuthenticated`.

### 3.3 Hooks de datos

Todos los hooks de módulo siguen el mismo patrón: estado `{ lista, loading, error }`, una función `fetchX` que carga la lista, y funciones `createX`, `updateX`, `deleteX` que llaman al servicio, **recargan la lista completa** y devuelven `{ success, message }` para que la página muestre el aviso.

| Hook | Módulo | Particularidades |
|---|---|---|
| `useSocios` | Socios | Añade `vincularUsuario` y `desvincularUsuario`, que no recargan la lista. |
| `usePagosMensuales` | Cuotas | Filtros por estado, periodo y texto. |
| `useCartera` | Cartera | — |
| `useCompras` | Compras | Incluye `aprobarCompra`, `getDetalleCompra`, `addDetalle`, `removeDetalle`. |
| `useInventario` | Inventario | Productos, movimientos y categorías en un solo hook. |
| `useAsistencia` | Asistencia | Incluye `fetchAlertas` y `saveChecklist`. El listado llega paginado por el servidor: expone `total` y recuerda la última consulta para recargar la misma página tras crear, editar o eliminar. |
| `useCategories`, `usePeriodos`, `useUsers`, `useClubData` | Catálogos y configuración | — |
| `usePortalJersey` | Jersey del socio | Calcula las campañas sin pedido para el aviso del menú. |

Hooks transversales:

- **`useAutoRefresh(refresh, opciones)`** — mantiene una vista al día sin recargar la página. Ejecuta `refresh` cuando el bus avisa de un cambio en los recursos vigilados, cuando la pestaña recupera el foco y cada cierto tiempo (60 s por defecto). Guarda `refresh` en una referencia para no reinstalar los escuchadores en cada render.
- **`usePaginacion(items, tamano)`** — paginación en el cliente sobre una lista ya cargada (5 por página). Vuelve a la página 1 cuando cambia el total y nunca deja la página fuera de rango. Devuelve `itemsPagina`, `pagina`, `totalPaginas`, `desde`, `hasta`, `irA`, `anterior`, `siguiente`.
- **`usePaginacionServidor(tamano)`** — paginación resuelta por el backend. Solo guarda la página actual y el total que respondió el servidor (`setTotal`); `reiniciar()` vuelve a la página 1 al cambiar un filtro. Devuelve la misma forma que `usePaginacion`, así que se pasa igual a `<Paginacion>`. La usan Transacciones y Asistencia.
- **`useAlerts()`** — alimenta la campana. Pide en paralelo las cuotas pendientes, las morosas y las alertas del sistema; las convierte en avisos (`danger` o `warning`) con su mensaje y las ordena por gravedad. Usa un contador de peticiones para que una respuesta lenta no pise a otra más reciente.

### 3.4 Componentes transversales

**`frontend/src/components/ui/feedback.tsx`** — avisos unificados de toda la aplicación.

- `toast(mensaje, tipo, ms)` — muestra un aviso emergente desde cualquier lugar, incluso fuera de un componente.
- `confirmar(opciones)` — abre un diálogo de confirmación y devuelve una promesa con `true` o `false`. Sustituye a `window.confirm`.
- `useToast()` — versión en hook: `const { show } = useToast()`.
- `FeedbackHost` — componente montado una sola vez en `App` que dibuja los avisos y el diálogo.

**`frontend/src/components/ui/Paginacion.tsx`** — botones de página; `paginasVisibles(actual, total)` decide qué números mostrar y dónde poner los puntos suspensivos.

**`frontend/src/components/ui/NotificationBell.tsx`** — campana con el contador y la lista de avisos de `useAlerts`.

**`frontend/src/utils/ErrorBoundary.tsx`** — captura errores de render para que no quede la pantalla en blanco.

### 3.5 Páginas del administrador

Todas viven en `frontend/src/pages/admin/` y comparten estructura: cargan datos con su hook, paginan con `usePaginacion` (en memoria) o `usePaginacionServidor` (Transacciones y Asistencia), y abren un modal para crear o editar.

| Página | Funciones principales |
|---|---|
| `AdminOverview` | `useOverviewData(anio, mes)` pide `/admin/overview` y se refresca en silencio con `useAutoRefresh`. `StatCard`, `InfoRow` y `SkeletonCard` dibujan las tarjetas. |
| `AdminTransactions` | `fetchTransactions` pide al servidor solo la página visible, con los filtros de tipo, texto y rango de fechas en la URL (el texto espera 400 ms a que se deje de escribir). `handleSubmit` crea la transacción. `verDetallePago` abre el detalle de un pago de la pasarela. `formatFechaMask` y `parseFechaInput` manejan fechas `dd/mm/aaaa`. |
| `AdminMembers` | `handleSubmit` (crear o editar socio), `handleDeleteConfirmed`, `handleVincular` y `handleDesvincular` (cuenta de acceso), `cargarUsuariosSinSocio`. Abre `SocioDocumentos` para los archivos adjuntos. |
| `AdminMonthlyPayments` | `handleSubmit` crea la cuota; `handlePagar` + `confirmarPago` registran el pago con su método; `handleMoroso` marca la mora. |
| `AdminCartera` | `handleSubmit`, `handlePagar` + `confirmarPago`, `abrirEdicion` + `guardarEdicion`, y gestión de tipos (`handleCrearTipo`, `handleEliminarTipo`). |
| `AdminFacturas` | `FormFactura` (formulario con líneas; `calcLinea` replica el cálculo del servidor para mostrar el total), `VerFactura` (detalle, pagos y anulación), `cargar` y `abrir`. |
| `AdminCompras` | `handleSubmit`, `handleAprobar`, `handleDeleteConfirmed`; `DetalleModal` añade y quita líneas. |
| `AdminInventario` | `handleSubmit` (producto), `handleCreateMovimiento`, `handleCreateCategoria`, `handleDeleteConfirmed`. |
| `AdminAsistencia` | `handleChecklistSubmit` (lista masiva), `handleSubmit` (registro individual), `handleExport` (descarga el Excel), `abrirUmbrales` + `guardarUmbrales`. |
| `AdminJersey` | Campañas: `handleCrearCampana`, `handleCerrarCampana`, `handleReabrirCampana`. Pedidos: `handleCrearPedido`, `handleCambiarEstado`, `handleEliminarPedido`. |
| `AdminReports` | `useDatosPeriodo(anio, mes)` pide en paralelo resumen, transacciones y cartera. `handleExportCSV`, `handleExportPDF`, `handleExportJSON` exportan el reporte elegido. `handleCierreMensual` ejecuta el cierre. |
| `AdminCategories` | `handleSubmit`, `handleDeleteConfirmed`. |
| `AdminSystem` | Contenedor de tres pestañas: `ClubDataPanel` (datos del club), `UsersPanel` (cuentas) y `LandingPanel` (editor de la página pública con vista previa, borrador, publicación y versiones). |

### 3.6 Páginas del socio

En `frontend/src/pages/portal/`:

- `PortalOverview` — resumen propio: cuotas, cartera, asistencias y aviso de campañas de jersey sin pedido.
- `PortalPayments` — pago en línea. `cargarSdkPayPal()` inserta el script de PayPal una sola vez; al aprobar el comprador, la página llama a `capturar` y, si queda aprobado, ofrece el comprobante en PDF.
- `PortalJersey` — pedido de uniforme por campaña (`abrirForm`, `cerrarForm`).
- `PortalSettings` — `guardarDatos` y `guardarPassword`.

Autenticación pública, en `frontend/src/features/auth/`: `LoginForm` (`handleSubmit`), `RegisterForm`, y `ForgotPassword`, que recorre los tres pasos con `handleSendOTP`, `handleVerifyOTP` y `handleResetPassword`.

Landing pública, en `frontend/src/features/landing/`: `Home` pide el contenido publicado y `LandingVista` lo dibuja con las secciones `Hero`, `Stats`, `Club`, `Features`, `Sedes`, `Entrenadores`, `Galeria`, `CTA` y `Footer`. El editor del administrador reutiliza `LandingVista` para la vista previa.

### 3.7 Utilidades

- **`utils/format.ts`** — `formatCurrency`, `formatDate`, `formatDateShort`, `formatDateTime`, `aFecha` (convierte texto a fecha sin desfase de zona horaria), `hoyLocal` (fecha de hoy en `AAAA-MM-DD` local), `getMonthName`, `capitalizeFirst`, `truncateText`.
- **`utils/validation.ts`** — `validateEmail`, `validatePhone`, `validateAmount`, `validateUsername`, `validatePassword`, `validateRequired`, `validateDate`.
- **`utils/export.tsx`** — `exportToCSV`, `exportToJSON`, `exportReportePDF` y `descargarComprobantePago`; las dos últimas generan el PDF en el navegador. `cargarPdf()` descarga el generador de PDF y sus plantillas solo en ese momento.
- **`utils/pdfDocuments.tsx`** — plantillas de PDF: `ReportePDF` (tabla del reporte) y `ComprobantePagoPDF`.

---

## 4. Flujos de punta a punta

**Inicio de sesión**
`LoginForm.handleSubmit` → `AuthContext.login` → `authService.login` → `POST /api/auth/login` → contador de intentos → `bcrypt.compare` → `firmar()` → el token se guarda en `localStorage` → `AppContent` muestra el panel según el rol.

**Petición protegida**
Página → hook → servicio → `api.js` añade el token → `requireAdmin` verifica el JWT y consulta `users` → controlador → `pool.query` → respuesta `{ success, data }`.

**Registrar un ingreso**
`AdminTransactions.handleSubmit` → `POST /api/transactions` → `TransactionController.create` valida monto, fecha, tipo y categoría → `INSERT` → la página avisa al bus de datos (`emitDataChanged('transactions')`) → la campana y el resumen se refrescan solos.

**Cobrar una cuota mensual**
`AdminMonthlyPayments.confirmarPago` → `PUT /api/pagos-mensuales/:id` → `PagoMensualController.update` → función SQL `registrar_pago_mensual` → crea el asiento en `transactions` y marca la cuota pagada en una sola transacción.

**Pago en línea**
`PortalPayments` → `POST /api/pagos/checkout` (fila `PENDING` + orden en PayPal) → el comprador aprueba en la ventana de PayPal → `POST /api/pagos/:referencia/capturar` → `aplicarResultado` crea el ingreso → `vincularMensualidad` salda la cuota. En paralelo, PayPal llama a `POST /api/pagos/webhook`; el que llegue segundo encuentra el pago ya cerrado y no duplica nada.

**Cierre mensual**
Manual: `AdminReports.handleCierreMensual` → `POST /api/admin/cierre-mensual`. Automático: `runMonthlyClose` en `server.js`, el día 1 de cada mes. Ambos escriben en `meses_periodo` y ninguno pisa un periodo ya cerrado.

**Compra que alimenta el inventario**
`AdminCompras` crea la compra (`pendiente`) → `handleAprobar` → `DetalleModal` añade una línea → `CompraController.addDetalle` suma al stock del producto y registra el movimiento de entrada.
