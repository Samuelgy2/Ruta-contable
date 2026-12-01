# Manual técnico — Ruta Contable

**Versión documentada:** rama `fix/problemas-qa-07-nov` (noviembre de 2026)
**Estructura:** sigue la plantilla SENA `docs/fuentes/plantillas/Manual_Tecnico_Estructura.docx` y añade tres secciones pensadas para estudiar y exponer: funciones principales explicadas por dentro, patrones de diseño y guía para hacer cambios.

> Este manual explica **cómo funciona el código y por qué está hecho así**. El paso a paso de instalación está en el `README.md` (sección *Primeros Pasos*) y el modelo de datos completo en `docs/bd/`.

---

## Tabla de contenido

1. [Introducción](#1-introducción)
2. [Descripción general del sistema](#2-descripción-general-del-sistema)
3. [Arquitectura y diseño](#3-arquitectura-y-diseño)
4. [Funciones principales (cómo funcionan por dentro)](#4-funciones-principales-cómo-funcionan-por-dentro)
5. [Patrones de diseño usados](#5-patrones-de-diseño-usados)
6. [Estructura interna: código, módulos y configuración](#6-estructura-interna-código-módulos-y-configuración)
7. [Base de datos](#7-base-de-datos)
8. [Seguridad](#8-seguridad)
9. [Cómo hacer cambios (guía práctica)](#9-cómo-hacer-cambios-guía-práctica)
10. [Instalación, configuración y despliegue](#10-instalación-configuración-y-despliegue)
11. [Operación y mantenimiento](#11-operación-y-mantenimiento)
12. [Pruebas y calidad](#12-pruebas-y-calidad)
13. [Solución de problemas](#13-solución-de-problemas)
14. [Guía para la exposición](#14-guía-para-la-exposición)
15. [Glosario](#15-glosario)
16. [Bibliografía](#16-bibliografía)

---

## 1. Introducción

**Propósito.** Describir la arquitectura, el funcionamiento interno y la forma correcta de modificar Ruta Contable, una aplicación web para la gestión financiera y administrativa de un club deportivo de BMX.

**Alcance.** Backend (API REST en Node.js + Express), frontend (React + TypeScript), base de datos (PostgreSQL en Supabase), integraciones (PayPal sandbox, correo por la API HTTPS de Brevo) y despliegue (Vercel + Render).

**Audiencia.** Desarrolladores que mantengan el sistema, instructores y evaluadores técnicos.

**Convenciones.**
- `ruta/archivo.js:NN` indica archivo y línea aproximada.
- Los códigos `RF-xxx` (requisito funcional), `RN-xxx` (regla de negocio) y `RNF-xxx` (requisito no funcional) vienen de la matriz de requisitos (`docs/matriz/`). Aparecen en comentarios del código para mantener la trazabilidad.
- Todo el código, la base y los mensajes están en español; algunas tablas heredadas conservan nombre en inglés (`users`, `transactions`, `categories`, `products`).

**Relación con otros manuales.** Manual de usuario: uso de pantallas. Manual de instalación: `README.md` y plantilla `Manual_de_Instalacion_Estructura.docx`.

---

## 2. Descripción general del sistema

### 2.1 Objetivo

Reemplazar el control manual (hojas de cálculo) de un club: quién pagó la mensualidad, quién debe, en qué se gastó, qué hay en inventario, y dar al socio un portal donde ver y pagar lo suyo.

### 2.2 Actores

| Actor | Rol en la BD | Qué puede hacer |
|---|---|---|
| Visitante | — | Ver la landing pública, registrarse, recuperar contraseña |
| Socio | `user` | Portal: resumen de su cuenta, sus pagos, pago en línea con PayPal, pedir jersey, editar su perfil |
| Administrador | `admin` | Todo el panel: finanzas, socios, mensualidades, cartera, compras, inventario, facturas, asistencia, reportes, usuarios, landing |
| PayPal | — | Sistema externo: notifica pagos por webhook |
| Cron interno | — | Cierra el mes anterior automáticamente el día 1 a las 00:15 (hora Colombia) |

### 2.3 Módulos

| Módulo | Qué resuelve | Backend | Frontend |
|---|---|---|---|
| Autenticación | Login, registro, recuperar contraseña con código OTP | `routes/auth.js`, `routes/forgotPassword.js`, `controllers/AuthController.js` | `features/auth/` |
| Usuarios | Crear, editar, desbloquear y desactivar cuentas | `routes/users.js` | `pages/admin/system/UsersPanel.tsx` |
| Socios | Ficha del deportista, vínculo con su usuario, documentos | `controllers/Membercontroller.js`, `SocioDocumentoController.js` | `AdminMembers.tsx`, `SocioDocumentos.tsx` |
| Transacciones | Libro de ingresos y gastos con categoría | `TransactionController.js` | `AdminTransactions.tsx` |
| Categorías | Catálogo de categorías de ingreso y gasto | `CategoryController.js` | `AdminCategories.tsx` |
| Mensualidades | Cuotas por socio y mes; pagarlas crea el ingreso | `PagoMensualController.js` + función SQL `registrar_pago_mensual` | `AdminMonthlyPayments.tsx` |
| Cartera | Deudas (recargos por mora y otras); pagarlas crea el ingreso | `CarteraController.js` + `registrar_pago_cartera` | `AdminCartera.tsx` |
| Periodos y cierre | Cierre mensual que congela los totales | `routes/admin.js`, `PeriodoController.js`, `utils/periodoCerrado.js` | `AdminReports.tsx` |
| Compras | Órdenes de compra con detalle y aprobación | `CompraController.js` | `AdminCompras.tsx` |
| Inventario | Productos, categorías y kardex de movimientos | `InventarioController.js` | `AdminInventario.tsx` |
| Facturación | Facturas con líneas, IVA, descuento, pagos y anulación | `FacturaController.js` | `AdminFacturas.tsx` |
| Jersey | Campañas de uniforme y pedidos de los socios | `JerseyController.js` | `AdminJersey.tsx`, `PortalJersey.tsx` |
| Asistencia | Registro diario, alertas de inasistencia, Excel | `AsistenciaController.js` | `AdminAsistencia.tsx` |
| Reportes | Resumen financiero, CSV/PDF/JSON | `routes/admin.js` (`/overview`) | `AdminReports.tsx`, `utils/export.tsx`, `utils/pdfDocuments.tsx` |
| Portal del socio | Lo que ve el socio | `PortalController.js` | `pages/portal/` |
| Pagos en línea | Checkout y webhook de PayPal | `PagoController.js`, `services/paypalClient.js` | `PortalPayments.tsx` |
| Landing editable | Página pública con borrador, publicación y versiones | `LandingController.js` | `features/landing/`, `pages/admin/system/LandingPanel.tsx` |
| Datos del club | Nombre, NIT, % de mora, umbrales de asistencia | `ClubDataController.js` | `pages/admin/system/ClubDataPanel.tsx` |
| Alertas del sistema | Errores 5xx guardados para el administrador | `server.js`, `routes/admin.js` | `components/ui/NotificationBell.tsx` |

### 2.4 Límites del sistema

- No hay módulo de proveedores: el proveedor es texto libre en compra y factura (decisión D7, `docs/alineacion/DECISIONES_G1.md`).
- PayPal solo en sandbox; el servidor se niega a arrancar si `PAYPAL_BASE_URL` no contiene `sandbox`.
- La única exportación a Excel es la de asistencia; los reportes financieros salen en CSV, PDF y JSON.

### 2.5 Flujo principal (de la cuota al reporte)

```mermaid
flowchart LR
  A[Admin genera cuotas<br/>pago_mensual] --> B{Socio paga?}
  B -- En el panel --> C[registrar_pago_mensual]
  B -- Con PayPal --> D[Webhook PAYMENT.CAPTURE.COMPLETED]
  D --> E[transactions: ingreso] --> F[vincularMensualidad]
  C --> E
  C -- pagó tarde --> G[Trigger tr_generar_recargo_mora<br/>crea deuda en cartera]
  E --> H[Resumen y reportes del mes]
  H --> I[Cierre mensual<br/>meses_periodo.cerrado = true]
  I --> J[Mes bloqueado: no se crean,<br/>editan ni borran movimientos]
```

---

## 3. Arquitectura y diseño

### 3.1 Estilo arquitectónico

**Cliente-servidor en tres niveles** con API REST, dentro de un **monorepo**:

```mermaid
flowchart TB
  subgraph Presentacion["Nivel de presentación — Vercel"]
    SPA["SPA React 18 + TypeScript + Vite<br/>Tailwind + Radix UI"]
  end
  subgraph Logica["Nivel de lógica — Render"]
    API["API Express 5 (Node 20)<br/>middleware → rutas → controladores"]
    CRON["node-cron<br/>cierre mensual"]
  end
  subgraph Datos["Nivel de datos — Supabase"]
    PG[("PostgreSQL 17<br/>34 tablas, funciones, triggers, vistas")]
  end
  PAYPAL["PayPal sandbox"]
  MAIL["API de correo Brevo<br/>(HTTPS)"]

  SPA -- "HTTPS JSON + JWT Bearer" --> API
  API -- "pg.Pool (SQL parametrizado)" --> PG
  CRON --> PG
  API -- "REST OAuth2" --> PAYPAL
  PAYPAL -- "Webhook firmado" --> API
  API -- "HTTPS (código OTP)" --> MAIL
```

**Por qué así:** el frontend es estático (barato de alojar en Vercel), toda la seguridad y las reglas viven en el backend, y la base guarda reglas críticas (cobros, mora) en funciones y triggers para que no dependan de un solo controlador.

### 3.2 Capas del backend

```
Petición HTTP
   │
   ▼
server.js ──► morgan (log) ► helmet (cabeceras) ► cors ► express.json ► rate limit /api
   │
   ▼
routes/*.js ──► requireAuth / requireAdmin / requireRole (middleware/auth.js)
   │
   ▼
controllers/*.js ──► validar entrada ► reglas de negocio ► SQL con pool ► respuesta JSON
   │                       │
   │                       └► utils/ (jwt, periodoCerrado, helpers) · services/paypalClient.js
   ▼
db.js (pg.Pool único) ──► PostgreSQL (funciones y triggers)
   │
   ▼  (si algo lanza error)
Manejador global de errores en server.js ──► 500 genérico + fila en alerta_sistema
```

No hay capa de modelos ni ORM: cada controlador escribe su SQL. Es una decisión consciente (simplicidad, control total del SQL) y una deuda reconocida en el README.

**Formato de respuesta uniforme** en toda la API:

```json
{ "success": true,  "data": { ... }, "message": "Texto para mostrar" }
{ "success": false, "message": "Motivo del error" }
```

Códigos usados: `200/201` éxito, `400` validación, `401` sin sesión o token inválido, `403` sin permiso o usuario inactivo, `404` no existe, `409` conflicto de negocio (mes cerrado, registro ya pagado), `429` demasiadas peticiones o cuenta bloqueada, `500` error interno, `503` base caída (`/health`).

### 3.3 Capas del frontend

```
main.tsx ─► App.tsx (AuthProvider ► DataProvider ► AppContent ► FeedbackHost)
                │
                ▼ elige la pantalla según sesión, rol y estado
         pages/ (pantallas)   features/ (auth, landing, admin layout)
                │
                ▼
         hooks/useXxx.ts  ─── estado, carga, errores, CRUD de un módulo
                │
                ▼
         services/xxxService.ts ─── una función por endpoint
                │
                ▼
         services/api.js (instancia Axios + interceptores) ─► apiConfig.ts (URL)
                │
                └─► lib/dataEvents.ts (avisa que cambió un recurso) ─► useAutoRefresh
```

**Navegación sin router.** `App.tsx` no usa `react-router`: guarda la página actual en estado (`currentPage`, `currentAdminPage`) y renderiza con un `switch`. Por eso `vercel.json` reescribe toda ruta a `index.html`.

### 3.4 Tecnologías y dependencias

| Capa | Tecnología | Versión | Para qué |
|---|---|---|---|
| Frontend | React | 18.3 | Interfaz por componentes |
| | TypeScript | 5.x/6.x | Tipado estático |
| | Vite | 6.x | Servidor de desarrollo y build (`frontend/build`) |
| | Tailwind CSS | 3.4 | Estilos utilitarios |
| | Radix UI (estilo shadcn) | varias | Componentes accesibles en `components/ui/` |
| | Axios | 1.7 | Cliente HTTP con interceptores |
| | Recharts | 2.15 | Gráficos del resumen |
| | @react-pdf/renderer | 4.3 | PDF en el navegador (reportes, comprobantes) |
| | lucide-react | 0.487 | Iconos |
| Backend | Node.js | 20 | Runtime |
| | Express | 5.x | Servidor HTTP; captura errores de rutas `async` |
| | pg | 8.x | Driver PostgreSQL (sin ORM) |
| | jsonwebtoken | 9.x | JWT HS256 |
| | bcryptjs | 3.x | Hash de contraseñas |
| | helmet, cors, express-rate-limit | 8 / 2.8 / 8 | Seguridad HTTP |
| | morgan | 1.x | Log de accesos |
| | `fetch` nativo + API de Brevo | — | Correo del código OTP por HTTPS (Render bloquea el SMTP saliente) |
| | exceljs | 3.x | Excel de asistencia |
| | node-cron | 4.x | Cierre mensual automático |
| BD | PostgreSQL | 17 (Supabase) | Datos, funciones PL/pgSQL, triggers, vistas |
| Infra | Vercel / Render / Docker | — | Hosting frontend / backend / entorno local |

### 3.5 Decisiones técnicas clave

| Decisión | Motivo | Consecuencia |
|---|---|---|
| SQL directo con `pg`, sin ORM | Control total, consultas legibles, sin magia | Los controladores mezclan lógica y acceso a datos |
| Cobros en funciones SQL (`registrar_pago_mensual`, `registrar_pago_cartera`) | Que marcar "pagado" y crear el ingreso ocurran juntos o no ocurran | Para cambiar cómo se cobra hay que tocar una migración |
| `CHECK` que exige transacción para estado `pagado` | Imposible marcar pagado "a mano" sin asiento contable | Un `UPDATE ... estado='pagado'` directo falla |
| El backend no crea tablas al arrancar (`verificarEsquema`) | El esquema solo cambia con migraciones versionadas | Si falta una columna, el servidor no arranca y dice cuál |
| Monto de PayPal fijado por el servidor (`CONCEPTOS`) | El cliente podría mandar cualquier monto | El cliente solo elige el concepto |
| Una sola URL de API (`apiConfig.ts`) | Antes seis archivos la resolvían distinto y producción llamaba a `localhost` | Componentes nuevos deben importar `API_URL` |
| Avisos propios (`toast`, `confirmar`) en vez de `alert`/`confirm` | Estilo uniforme y no bloquear el hilo | Usar siempre `components/ui/feedback.tsx` |

---

## 4. Funciones principales (cómo funcionan por dentro)

Esta sección recorre las piezas que más conviene dominar para exponer.

### 4.1 Arranque del servidor — `backend/server.js`

Orden de ejecución:

1. **Resuelve la IP de la base** (`dns.lookup` con IPv4) antes de cargar `db.js`, porque algunos hosts (Render) fallan con IPv6 hacia Supabase.
2. **Falla rápido** si faltan variables: las cuatro de PayPal, `PAYPAL_BASE_URL` sin `sandbox`, o `JWT_SECRET`. También valida `TRUST_PROXY` (entero ≥ 0).
3. **Monta middleware** en orden: `morgan` → `helmet` → `cors` → `express.json` → limitador general (300 peticiones / 15 min en `/api`).
4. **Monta las rutas** bajo `/api/...` y `GET /health` (hace `SELECT 1`; responde 503 si la base no contesta).
5. **Manejador global de errores**: cualquier error no atrapado responde un mensaje genérico (no filtra detalles) y, si es 5xx, inserta una fila en `alerta_sistema` que el admin ve en la campana.
6. **`verificarEsquema()`**: compara `ESQUEMA_REQUERIDO` (tablas y columnas que el código necesita) con `information_schema.columns`. Si falta algo, lista qué y termina el proceso.
7. **Programa el cron** `15 0 1 * *` (zona `America/Bogota`) que ejecuta `runMonthlyClose()`.
8. **Health check** cada 15 s para mantener viva la conexión del pool.
9. `app.listen(PORT)`.

### 4.2 Autenticación y sesión

**Login** (`backend/routes/auth.js`, `POST /api/auth/login`):

```mermaid
sequenceDiagram
  participant F as Frontend (LoginForm)
  participant A as POST /api/auth/login
  participant DB as users
  F->>A: { username, password }
  A->>A: validateInput + loginLimiter (10/15min)
  A->>DB: SELECT por username o email
  alt no existe
    A->>A: bcrypt.compare con HASH_FICTICIO (mismo tiempo)
    A-->>F: 401 "Usuario o contraseña incorrectos"
  end
  A->>DB: UPDATE atómico failed_attempts (+1) y locked_until si llega a 5
  alt cuenta bloqueada
    A-->>F: 429 bloqueada 15 min
  end
  A->>A: bcrypt.compare(password, hash)
  alt incorrecta
    A-->>F: 401
  end
  A->>DB: failed_attempts = 0
  A->>A: firmar({id, username, role}) → JWT 1 día
  A-->>F: { user, token }
  F->>F: guarda token en localStorage (clubfinance_token)
```

Detalles que vale la pena explicar:
- **Hash ficticio:** si el usuario no existe se compara igual contra un hash falso. Así el tiempo de respuesta no revela qué usuarios existen (ataque de enumeración por tiempo).
- **Contador atómico:** el intento fallido se cuenta *antes* de comprobar la clave, en un solo `UPDATE`. Dos peticiones simultáneas no pueden leer el mismo contador.
- **JWT centralizado** (`utils/jwt.js`): `firmar()` y `verificar()` fijan algoritmo `HS256`, emisor `ruta-contable-api`, audiencia `ruta-contable-frontend` y expiración `1d`. Ningún archivo llama a `jsonwebtoken` con opciones propias.

**Middleware de autorización** (`backend/middleware/auth.js`):

| Función | Qué exige | Uso típico |
|---|---|---|
| `requireAuth` | Token válido y usuario activo; deja `req.user` | Portal del socio, checkout PayPal |
| `requireAdmin` | Lo anterior y `role === 'admin'` | Casi todo el panel (`router.use(requireAdmin)`) |
| `requireRole(...roles)` | Token válido y rol dentro de la lista | Rutas compartidas por varios roles |

En cada petición se vuelve a consultar `users`: si un admin desactiva una cuenta, el token de esa persona deja de servir de inmediato, aunque no haya expirado.

**Frontend:** `AuthContext.tsx` al montar llama `authService.verify()` (`GET /api/auth/verify`). Si el token sigue siendo válido, restaura la sesión; si no, limpia `localStorage`. El interceptor de `services/api.js` añade `Authorization: Bearer <token>` a toda petición y borra la sesión ante un 401.

**Recuperar contraseña** (`routes/forgotPassword.js`): `forgot-password` genera un código OTP de 6 dígitos, guarda su hash bcrypt con vencimiento de 10 minutos y lo envía por correo con la API HTTPS de Brevo → `verify-otp` valida código y número de intentos → `reset-password` cambia la clave con un token de un solo uso guardado como hash SHA-256. Todo con limitadores propios.

### 4.3 Transacciones y la regla del periodo cerrado

`TransactionController.create` (`backend/controllers/TransactionController.js:165`) aplica en orden las reglas:

1. **RN-001** monto numérico > 0.
2. **RN-002** fecha válida y no futura.
3. **RN-018.3** la fecha no puede caer en un mes cerrado → `buscarPeriodoCerrado([fecha])` → `409`.
4. Tipo `ingreso` o `gasto`; descripción obligatoria.
5. **RN-003** categoría válida, activa y del mismo tipo (no se puede registrar un gasto en una categoría de ingreso).
6. **RN-004** responsable = `req.user.id` (sale del token, no del cliente).
7. `INSERT INTO transactions ... RETURNING *`.

`utils/periodoCerrado.js` es un buen ejemplo de **regla reutilizable**: recibe una lista de fechas, hace una sola consulta con `unnest($1::date[])` y devuelve el primer periodo cerrado que contiene alguna. La usan transacciones (crear, editar, borrar: se revisan la fecha vieja y la nueva) y mensualidades. La comparación se hace en SQL para no depender de la zona horaria del servidor.

### 4.4 Mensualidades, mora y cartera

**Pagar una cuota** (`PagoMensualController.update` → función SQL):

```sql
SELECT registrar_pago_mensual(p_id_pago, p_metodo_pago, p_referencia, p_user_id, p_fecha_pago);
```

Dentro de la función (`backend/migrations/0000_baseline.sql:913`):
1. Bloquea la fila con `FOR UPDATE` (dos admins no pueden cobrar la misma cuota a la vez).
2. Si ya estaba pagada, devuelve la transacción existente (**idempotente**).
3. Si estaba cancelada, lanza error.
4. Inserta el ingreso en `transactions` (categoría de mensualidad) o enlaza uno existente (caso PayPal).
5. Marca la cuota `pagado` con su `id_transaccion`.

Luego actúan **triggers** de `pago_mensual`:
- `tr_actualizar_mora` (BEFORE UPDATE): calcula `dias_mora`.
- `tr_generar_recargo_mora` (AFTER UPDATE): si se pagó después del vencimiento, crea automáticamente una deuda en `cartera` por `valor × porcentaje_mora` (configurado en `system_data`).
- `tr_prevenir_pago_duplicado` (BEFORE INSERT): impide dos cuotas del mismo socio y periodo.

**Cobrar una deuda de cartera** (`CarteraController.update`): abre una transacción SQL explícita (`BEGIN` … `COMMIT`), actualiza concepto u observaciones si llegaron, llama `registrar_pago_cartera(...)` y confirma. Si algo falla, `ROLLBACK`. Un registro ya pagado solo admite editar concepto y observaciones (`409` en cualquier otro cambio) para no descuadrar la transacción ya creada.

### 4.5 Cierre mensual

Dos caminos llegan al mismo `INSERT ... ON CONFLICT` sobre `meses_periodo`:
- **Manual:** `POST /api/admin/cierre-mensual` (`backend/routes/admin.js:112`). Solo meses ya terminados; `409` si ya estaba cerrado.
- **Automático:** `runMonthlyClose()` en `server.js`, el día 1 a las 00:15.

Ambos suman ingresos y gastos confirmados del mes y guardan `total_ingresos`, `total_gastos`, `balance`, `cerrado = true`. El `ON CONFLICT ... DO UPDATE ... WHERE meses_periodo.cerrado = false` evita una **condición de carrera**: si el cierre manual y el automático corren a la vez, solo uno escribe; el otro no actualiza filas y responde 409.

### 4.6 Pagos en línea con PayPal

```mermaid
sequenceDiagram
  participant S as Socio (PortalPayments)
  participant B as Backend /api/pagos
  participant P as PayPal sandbox
  participant DB as Postgres
  S->>B: POST /checkout { concepto: "mensualidad" }
  B->>B: monto = CONCEPTOS[concepto] (lo fija el servidor)
  B->>DB: INSERT pagos_pasarela PENDING, referencia única RC-<user>-<ts>-<rand>
  B->>P: crear orden (intent CAPTURE)
  P-->>S: ventana de aprobación
  S->>P: aprueba
  P->>B: webhook CHECKOUT.ORDER.APPROVED (firmado)
  B->>P: verificarFirmaWebhook → OK
  B->>DB: SELECT ... FOR UPDATE, sigue PENDING
  B->>P: capturar orden
  P->>B: webhook PAYMENT.CAPTURE.COMPLETED
  B->>DB: BEGIN, estado APPROVED, INSERT transactions (ingreso), vincular mensualidad, COMMIT
```

Claves de diseño (`backend/controllers/PagoController.js`):
- **Monto del servidor:** el cliente nunca envía el valor.
- **Firma del webhook:** si no se verifica, `401` y no se toca la base.
- **Idempotencia:** PayPal reintenta hasta 25 veces en 3 días. La `referencia` es la clave de idempotencia; si el pago ya tiene `finalized_at`, responde 200 sin duplicar nada. Antes de insertar el asiento revisa si ya existe una transacción con esa referencia.
- **Bloqueo pesimista:** `SELECT ... FOR UPDATE` serializa los reintentos simultáneos sobre la misma fila.
- **Mapa de eventos** (`EVENTOS`): traduce los eventos de PayPal al vocabulario propio (`PENDING`, `APPROVED`, `DECLINED`, `REFUNDED`). Eventos desconocidos se aceptan con 200 para que PayPal no reintente.
- **Cliente HTTP robusto** (`services/paypalClient.js`): `fetch` nativo con tiempo límite de 10 s, hasta 2 reintentos con espera exponencial (500 ms, 1000 ms) solo para 429 y 5xx, y token OAuth en caché hasta un minuto antes de expirar. El `PAYPAL_CLIENT_SECRET` nunca sale del backend.

### 4.7 Landing editable

`LandingController.js` maneja un ciclo **borrador → publicar → versiones → restaurar**:
- El admin edita el borrador (`PUT /api/admin/landing/borrador`); el contenido se valida y limpia (`validarContenido`, `limpiarTexto`, solo URLs `https`).
- `publicar` copia el borrador a una nueva fila de `landing_version` y la marca publicada; `restaurarVersion` vuelve a una anterior.
- Las imágenes se suben como binario (`express.raw`), se valida su tipo por la firma de bytes (`detectarTipoImagen`, no por la extensión) y se guardan en `landing_imagen.datos` (`bytea`).
- Cada acción queda en `auditoria`.
- Si no hay versión publicada, el público ve `landingPorDefecto.json`.

### 4.8 Facturación

`FacturaController.js` calcula en **centavos enteros** (`centavos = Math.round(v*100)`) para evitar errores de coma flotante (`0.1 + 0.2 ≠ 0.3`). `totalLineaCentavos` aplica cantidad, valor unitario, descuento e IVA por línea. Crear o editar una factura con sus líneas ocurre dentro de `enTransaccion(fn)`, un helper que hace `BEGIN`/`COMMIT`/`ROLLBACK` y libera la conexión.

### 4.9 Refresco automático en el frontend

Problema: si el admin registra un pago, la campana de notificaciones y el resumen deberían actualizarse sin recargar.

Solución en tres piezas:
1. `services/api.js`: el interceptor de respuesta, ante toda petición **no GET** exitosa, llama `emitDataChanged(resourceFromUrl(url))`. Por ejemplo `PUT /pagos-mensuales/3` emite `'pagos-mensuales'`.
2. `lib/dataEvents.ts`: un bus de eventos mínimo (un `Set` de listeners).
3. `hooks/useAutoRefresh.ts`: una vista se suscribe a ciertos recursos y se refresca cuando cambian, cuando la pestaña recupera el foco y, opcionalmente, cada N ms.

### 4.10 Avisos y confirmaciones — `components/ui/feedback.tsx`

`toast('Guardado')` muestra un aviso; `await confirmar({ title, message })` abre un diálogo y devuelve una `Promise<boolean>`. Internamente es un estado global con listeners y `<FeedbackHost />` montado una sola vez en `App.tsx`. Reemplaza `alert()` y `confirm()` del navegador.

### 4.11 Exportaciones

| Qué | Dónde se genera | Archivo |
|---|---|---|
| Reportes CSV / PDF / JSON | Navegador, con las mismas filas que muestra la pantalla | `frontend/src/utils/export.tsx`, `utils/pdfDocuments.tsx` |
| Comprobante de pago del socio | Navegador (PDF) | `utils/pdfDocuments.tsx` |
| Asistencia en Excel | Backend (`exceljs`), `GET /api/asistencia/exportar-excel` | `AsistenciaController.exportarExcel` |

Inventario detallado: `docs/exportaciones-implementadas.md`.

---

## 5. Patrones de diseño usados

Para cada patrón: qué es, dónde está y por qué se usó. En la exposición conviene mostrar el archivo.

### 5.1 Patrones arquitectónicos

| Patrón | Dónde | Explicación |
|---|---|---|
| **Cliente-servidor en 3 niveles** | Vercel / Render / Supabase | Presentación, lógica y datos separados y desplegados por separado |
| **API REST** | `backend/routes/` | Recursos con verbos HTTP: `GET /api/cartera`, `POST /api/cartera`, `PUT /api/cartera/:id`, `DELETE ...` |
| **Arquitectura en capas** | Backend: rutas → controladores → BD. Frontend: páginas → hooks → servicios → api | Cada capa solo habla con la de abajo |
| **MVC adaptado (sin modelo)** | Rutas = enrutador, controladores = lógica, React = vista | La "M" no existe como capa: el SQL está en el controlador |
| **Transaction Script** (Fowler) | Cada función de controlador | Un procedimiento por caso de uso que valida, aplica reglas y ejecuta SQL de principio a fin |
| **Monorepo** | Raíz con `backend/` y `frontend/` | Un repositorio, un push despliega las dos mitades |

### 5.2 Patrones del backend

| Patrón | Dónde | Por qué |
|---|---|---|
| **Middleware / Cadena de responsabilidad** | `server.js` (helmet, cors, rate limit), `middleware/auth.js` | Cada eslabón decide si responde (corta la cadena) o llama `next()` |
| **Fábrica de funciones (función de orden superior)** | `requireRole(...roles)` devuelve un middleware | Configurar el middleware con distintos roles sin duplicarlo |
| **Singleton** | `db.js` exporta un único `pg.Pool`; Node cachea el módulo | Todas las consultas comparten el mismo pool de 10 conexiones |
| **Fachada** | `utils/jwt.js` (`firmar`, `verificar`); `services/paypalClient.js` | Esconden la complejidad de la librería o API externa detrás de 2–3 funciones |
| **Adaptador** | `datosDelEvento(evento)` y el mapa `EVENTOS` en `PagoController.js` | Traducen el formato de PayPal al modelo propio |
| **Tabla de búsqueda (estrategia por diccionario)** | `CONCEPTOS`, `EVENTOS`, `METODOS_PAGO_VALIDOS` | Agregar un concepto o evento es agregar una línea, sin nuevos `if` |
| **Unidad de trabajo / transacción** | `enTransaccion(fn)` en `FacturaController.js` y `LandingController.js`; `BEGIN/COMMIT/ROLLBACK` en cartera y pagos | Varias escrituras se confirman juntas o ninguna |
| **Clave de idempotencia** | `referencia` en `pagos_pasarela`; `registrar_pago_mensual` devuelve la transacción existente si ya está pagado | Repetir la misma operación no duplica dinero |
| **Bloqueo pesimista** | `SELECT ... FOR UPDATE` en webhook y funciones de pago | Serializa operaciones concurrentes sobre la misma fila |
| **Reintento con espera exponencial** | `peticion()` en `paypalClient.js` | Tolerar fallos pasajeros de red sin saturar al proveedor |
| **Caché** | `tokenCache` en `paypalClient.js` | No pedir un token OAuth en cada llamada |
| **Falla rápido (fail-fast)** | Validación de variables y `verificarEsquema()` al arrancar | Detectar mala configuración antes de atender usuarios |
| **Manejador centralizado de errores** | Último `app.use((err, req, res, next) => ...)` en `server.js` | Un solo lugar decide qué ve el cliente y qué se registra |
| **Tarea programada** | `node-cron` en `server.js` | Cierre mensual sin intervención humana |
| **Versionado (tipo Memento)** | `landing_version` + `restaurarVersion` | Guardar estados anteriores y poder volver |

### 5.3 Patrones en la base de datos

| Patrón | Dónde | Por qué |
|---|---|---|
| **Procedimiento almacenado** | `registrar_pago_mensual`, `registrar_pago_cartera`, `sp_generar_mensualidades_anual` | La operación crítica vive junto a los datos y es atómica |
| **Trigger (reacción a eventos, estilo Observador)** | `tr_generar_recargo_mora`, `crear_perfil_por_rol`, `set_updated_at` | La base reacciona sola a cambios: crea el recargo, el perfil, actualiza fechas |
| **Restricciones como reglas** | `CHECK`, `FOREIGN KEY`, índices únicos | La base rechaza datos inválidos aunque el código tenga un error |
| **Vistas** | `v_resumen_mensual`, `v_cartera_general`, `vista_socios` | Consultas reutilizables, con `security_invoker` |
| **Migraciones versionadas** | `backend/migrations/AAAAMMDD_nombre.up.sql / .down.sql` | Historial reproducible y reversible del esquema |

### 5.4 Patrones del frontend

| Patrón | Dónde | Por qué |
|---|---|---|
| **Provider / Context** | `AuthContext.tsx` (`AuthProvider` + `useAuth`) | Compartir la sesión con toda la app sin pasar props |
| **Custom hooks (separar lógica de vista)** | `hooks/useCartera.ts`, `useSocios.ts`, `useCrudState.ts`, `usePaginacion.ts` | El componente solo pinta; el hook maneja estado, carga y errores |
| **Capa de servicios (tipo Repository)** | `services/*Service.ts` | Una función por endpoint; la vista no conoce URLs |
| **Interceptor** | `services/api.js` (token en request, 401 y evento en response) | Lógica transversal en un solo lugar |
| **Observador / Publicar-suscribir** | `lib/dataEvents.ts` + `useAutoRefresh`; `feedback.tsx` | Desacoplar quien cambia datos de quien debe refrescarse |
| **Configuración centralizada** | `services/apiConfig.ts` | Una sola fuente de la URL del backend |
| **Composición de componentes** | `AdminLayout` recibe `children` | El mismo layout sirve a admin y socio |
| **Menú dirigido por datos** | `MENU_ITEMS` con `roles` en `AdminLayout.tsx` | Mostrar u ocultar opciones por rol cambiando una lista |
| **Navegación por estado (máquina de estados simple)** | `App.tsx` (`switch (currentAdminPage)`) | Navegación sin librería de rutas |
| **Error Boundary** | `utils/ErrorBoundary.tsx` | Un error en un componente no tumba toda la app |
| **Biblioteca de componentes** | `components/ui/` (Radix + Tailwind, estilo shadcn) | Botones, diálogos, tablas consistentes y accesibles |

> **Importante para exponer:** ocultar un menú en el frontend es solo cosmético. La autorización real la hace el backend (`requireAdmin`, filtro por `req.user.id`). Así lo dice el comentario de `App.tsx`.

---

## 6. Estructura interna: código, módulos y configuración

### 6.1 Repositorio

```
Ruta contable/
├─ backend/
│   ├── server.js            arranque, middleware, rutas, errores, cron
│   ├── db.js                pool de PostgreSQL
│   ├── middleware/auth.js   requireAuth / requireAdmin / requireRole
│   ├── routes/              21 archivos: URL + middleware → controlador
│   ├── controllers/         18 controladores: lógica de cada módulo
│   ├── services/            paypalClient.js
│   ├── utils/               jwt.js, periodoCerrado.js, helpers.js, format.js
│   ├── migrations/          0000_baseline.sql + pares .up/.down.sql
│   ├── scripts/             crear-admin.js
│   └── tests/               node --test
├─ frontend/
│   ├── src/App.tsx          raíz y navegación
│   ├── src/features/        auth, landing, admin (layout)
│   ├── src/pages/admin/     una pantalla por módulo
│   ├── src/pages/portal/    pantallas del socio
│   ├── src/hooks/           un hook por módulo + utilitarios
│   ├── src/services/        un servicio por módulo + api.js + apiConfig.ts
│   ├── src/components/ui/   biblioteca de componentes, feedback, campana
│   ├── src/lib/             dataEvents.ts
│   ├── src/utils/           formato, validación, exportación, PDF
│   └── src/types/           tipos compartidos
├─ docs/                     bd, matriz, alineación, pruebas, plantillas
├─ scripts/                  verificadores Python de la matriz
├─ graphify-out/             grafo de conocimiento del código
├─ docker-compose.yml · vercel.json · README.md
```

### 6.2 Convenciones de nombres

| Elemento | Convención | Ejemplo |
|---|---|---|
| Ruta backend | minúsculas, plural | `routes/cartera.js` → `/api/cartera` |
| Controlador | `NombreController.js`, funciones `getAll/getById/create/update/remove` | `CarteraController.js` |
| Cuerpo JSON | camelCase | `idSocio`, `metodoPago` |
| Columnas SQL | snake_case | `id_socio`, `metodo_pago` |
| Hook | `useNombre` | `useCartera` |
| Servicio | `nombreService` con métodos por endpoint | `carteraService.getAll()` |
| Página admin | `AdminNombre.tsx` | `AdminCartera.tsx` |
| Migración | `AAAAMMDD_descripcion.up.sql` / `.down.sql` | `20261106_indices_fk_faltantes.up.sql` |
| Commit | `tipo: resumen` en español e imperativo | `fix: bloquear movimientos con fecha en periodos cerrados` |

### 6.3 Parámetros y configuración

| Dónde | Qué guarda |
|---|---|
| `backend/.env` | Conexión a BD, `JWT_SECRET`, correo (`BREVO_API_KEY`, `BREVO_SENDER`), PayPal, CORS, `TRUST_PROXY`. Plantilla: `backend/.env.example` |
| `frontend/.env` | `VITE_API_URL`, `VITE_PAYPAL_CLIENT_ID` (se fijan al compilar) |
| Tabla `system_data` | Datos del club, `porcentaje_mora`, `dia_vencimiento_default`, umbrales de alerta de asistencia |
| Tabla `categories` | Catálogo de categorías de ingreso y gasto |
| Tabla `tipo_cartera` | Catálogo de tipos de deuda |
| `PagoController.CONCEPTOS` | Conceptos y montos cobrables por PayPal (en código) |
| `vercel.json` | Build del frontend y reescritura SPA |
| `docker-compose.yml` | Entorno local con backend y frontend |

---

## 7. Base de datos

- **Motor:** PostgreSQL 17 en Supabase. Una sola base; no hay Postgres en Docker.
- **Esquema:** `public`, 34 tablas, 59 relaciones, RLS activado en todas.
- **Documentación generada desde el catálogo (no se edita a mano):** `docs/bd/er.md` (diagrama), `docs/bd/diccionario.md` (columnas), `docs/bd/bd-estandar.md` (convenciones), `docs/bd/CAMBIOS.md`.

### 7.1 Entidades principales

```mermaid
erDiagram
  users ||--o| socio_perfil : "tiene (rol user)"
  users ||--o| admin_perfil : "tiene (rol admin)"
  socio_perfil }o--|| socio : "vincula"
  socio ||--o{ pago_mensual : "debe"
  meses_periodo ||--o{ pago_mensual : "periodo"
  pago_mensual |o--o| transactions : "al pagarse crea"
  socio ||--o{ cartera : "debe"
  cartera |o--o| transactions : "al pagarse crea"
  categories ||--o{ transactions : "clasifica"
  users ||--o{ pagos_pasarela : "paga en línea"
  pagos_pasarela |o--o| transactions : "aprobado crea"
  compra ||--o{ detalle_compra : "líneas"
  products ||--o{ movimiento_inventario : "kardex"
  factura ||--o{ detalle_factura : "líneas"
  factura ||--o{ pago_factura : "abonos"
  jersey_campana ||--o{ pedido_jersey : "pedidos"
  socio ||--o{ asistencia : "asiste"
  socio ||--o{ socio_documento : "archivos"
```

Separación clave: **`users`** es la cuenta para entrar al sistema; **`socio`** es el deportista. Se unen por `socio_perfil` (un usuario con rol `user` se vincula a un socio desde el panel: `PUT /api/socios/:id/vincular`). El trigger `crear_perfil_por_rol` crea el perfil al insertar un usuario.

### 7.2 Funciones, triggers y vistas

| Objeto | Tipo | Qué hace |
|---|---|---|
| `registrar_pago_mensual` | Función | Paga una cuota y crea o enlaza el ingreso (idempotente) |
| `registrar_pago_cartera` | Función | Paga una deuda de cartera y crea el ingreso |
| `sp_generar_mensualidades_anual` | Función | Genera las cuotas de un año |
| `sp_estado_cuenta_socio` | Función | Estado de cuenta de un socio |
| `tr_actualizar_mora` / `tr_generar_recargo_mora` | Trigger | Calcula días de mora y crea el recargo en cartera |
| `tr_prevenir_pago_duplicado` | Trigger | Evita cuotas repetidas |
| `crear_perfil_por_rol` | Trigger | Crea `socio_perfil` o `admin_perfil` al crear usuario |
| `fn_sync_unidades_jersey` | Trigger | Sincroniza unidades solicitadas y entregadas por pedido |
| `set_updated_at` / `update_updated_at_column` | Trigger | Mantienen `updated_at` |
| `v_resumen_mensual`, `v_cartera_general`, `v_estado_resultados`, ... | Vistas | Consultas de reporte |

### 7.3 Migraciones

Procedimiento para cambiar el esquema (detallado en la sección 9.4):
1. Crear el par `backend/migrations/AAAAMMDD_nombre.up.sql` y `.down.sql`.
2. Ensayar dentro de `DO $$ BEGIN ... RAISE EXCEPTION 'ensayo'; END $$;` (se revierte solo) en la base de pruebas.
3. Aplicar en la base de pruebas, probar, luego en Supabase con su herramienta de migraciones.
4. Revisar los avisos de seguridad de Supabase.
5. Regenerar `docs/bd/er.md` y `diccionario.md` con los SQL de `docs/bd/`.
6. Si el código depende de la columna nueva, agregarla a `ESQUEMA_REQUERIDO` en `server.js`.

### 7.4 Respaldo y recuperación

Los respaldos automáticos dependen del plan contratado en Supabase (revisar *Database → Backups* en su panel). Cada migración tiene su `.down.sql` para revertir. Antes de cambios grandes se guardó un snapshot (`graphify-out/_pre_migration_snapshot.sql`) y un esquema `respaldo` (caso proveedores).

---

## 8. Seguridad

| Capa | Control | Archivo |
|---|---|---|
| Transporte | HTTPS de Vercel y Render | — |
| Cabeceras | `helmet` | `server.js` |
| Orígenes | `cors` con lista de `CORS_ORIGIN` | `server.js` |
| Abuso | Rate limit general (300/15 min), login 10/15 min, registro 5/15 min, OTP propios | `server.js`, `routes/auth.js`, `routes/forgotPassword.js` |
| Contraseñas | bcrypt coste 12 | `routes/auth.js`, `AuthController.js` |
| Sesión | JWT HS256, 1 día, emisor y audiencia fijos | `utils/jwt.js` |
| Autorización | `requireAuth`, `requireAdmin`, `requireRole`; usuario activo revisado en cada petición | `middleware/auth.js` |
| Datos del socio | El portal filtra siempre por `req.user.id`, nunca por un id enviado por el cliente | `PortalController.js` |
| Bloqueo | 5 intentos fallidos → 15 minutos | `routes/auth.js` |
| Enumeración | Hash ficticio y mismo mensaje para usuario inexistente o clave incorrecta | `routes/auth.js` |
| Inyección SQL | Consultas parametrizadas `$1, $2` en todo el backend | controladores |
| Archivos | Tipo validado por firma de bytes y límite de tamaño | `LandingController.js`, `SocioDocumentoController.js` |
| Pagos | Monto fijado por el servidor, firma del webhook, idempotencia | `PagoController.js` |
| Errores | Mensaje genérico al cliente; detalle solo en logs y `alerta_sistema` | `server.js` |
| Auditoría | Tabla `auditoria`, `logs/security.log`, `morgan` | varios |
| RLS | Activado en todas las tablas para bloquear la API pública de Supabase. El backend usa un rol que lo ignora, así que **la autorización real es la del middleware** | `docs/alineacion/seguridad.md` |

**Riesgos conocidos y aceptados** (decirlos con honestidad si preguntan): los `.env` estuvieron en el historial de git y no se rotaron las credenciales; el token vive en `localStorage` (expuesto si hubiera XSS) sin refresh token ni CSRF; el contenedor de producción corre como root.

---

## 9. Cómo hacer cambios (guía práctica)

### 9.1 Antes de tocar nada

> **Advertencia:** `backend/.env` y `frontend/.env` apuntan a **producción** (Supabase y Render reales). Arrancar el backend con ese `.env` y crear datos de prueba escribe en los datos reales del club.

Entorno seguro para desarrollar:

1. Base local de PostgreSQL con solo datos ficticios (por ejemplo `ruta_contable_test`, creada desde `0000_baseline.sql` + migraciones).
2. Arrancar el backend con variables que sobrescriban las de producción:
   ```bash
   cd backend
   DB_HOST=localhost DB_NAME=ruta_contable_test DB_SSL=false TRUST_PROXY=0 \
   JWT_SECRET=un_secreto_local_de_mas_de_32_caracteres \
   CORS_ORIGIN=http://localhost:5173 npm run dev
   ```
3. Arrancar el frontend apuntando al backend local (el proxy de Vite manda `/api` a `localhost:3001`):
   ```bash
   cd frontend
   VITE_API_URL= npm run dev
   ```
4. Crear una rama: `git checkout -b feat/nombre-del-cambio`.
5. Consultar el grafo antes de buscar a mano: `graphify query "dónde se calcula la mora"`.

### 9.2 Mapa mental: ¿dónde vive cada cosa?

| Quiero cambiar... | Archivo(s) |
|---|---|
| Una validación de un formulario del backend | `backend/controllers/XxxController.js` (función `create` o `update`) |
| Quién puede usar un endpoint | `backend/routes/xxx.js` (`requireAdmin`, `requireAuth`, `requireRole`) |
| Una URL nueva | `backend/routes/xxx.js` + función en el controlador |
| Cómo se cobra una cuota o deuda | Función SQL en una **migración nueva** (no editar la baseline) |
| El % de mora o umbrales | Datos de `system_data` desde *Configuración del Sistema* (no requiere código) |
| Montos de PayPal | `CONCEPTOS` en `backend/controllers/PagoController.js` |
| Una pantalla | `frontend/src/pages/admin/AdminXxx.tsx` |
| Qué datos trae una pantalla | `frontend/src/hooks/useXxx.ts` y `services/xxxService.ts` |
| El menú lateral | `MENU_ITEMS` en `frontend/src/features/admin/components/AdminLayout.tsx` |
| Un aviso o confirmación | `toast()` / `confirmar()` de `components/ui/feedback.tsx` |
| La URL del backend | Variable `VITE_API_URL` (no tocar componentes) |

### 9.3 Receta A — Agregar un endpoint a un módulo existente

Ejemplo: listar solo las deudas vencidas de un socio, `GET /api/cartera/socio/:idSocio/pendientes`.

**1. Controlador** — `backend/controllers/CarteraController.js`:

```js
// GET /api/cartera/socio/:idSocio/pendientes
async function getPendientesSocio(req, res) {
  try {
    const idSocio = parseInt(req.params.idSocio, 10);
    if (!Number.isInteger(idSocio)) {
      return res.status(400).json({ success: false, message: 'Socio no válido' });
    }
    const result = await pool.query(
      `${SELECT_WITH_SOCIO} WHERE c.id_socio = $1 AND c.estado = 'pendiente' ORDER BY c.fecha`,
      [idSocio]
    );
    res.json({ success: true, data: result.rows });
  } catch (error) {
    console.error('Error getPendientesSocio:', error);
    res.status(500).json({ success: false, message: 'Error al obtener la cartera del socio' });
  }
}

module.exports = { /* ...las existentes..., */ getPendientesSocio };
```

**2. Ruta** — `backend/routes/cartera.js`. Ojo con el orden: las rutas fijas van **antes** de `/:id`, si no Express interpreta `socio` como un id.

```js
router.get('/socio/:idSocio/pendientes', carteraController.getPendientesSocio);
router.get('/:id', carteraController.getById);
```

**3. Servicio** — `frontend/src/services/carteraService.ts`:

```ts
getPendientesSocio: async (idSocio: number) =>
  (await api.get(`/cartera/socio/${idSocio}/pendientes`)).data,
```

**4. Usarlo** en el hook o la página, mostrando errores con `toast(mensaje, 'error')`.

**5. Probar** con la app local o con `curl` y un token de prueba.

Reglas que nunca se rompen:
- SQL siempre con parámetros `$1`, jamás concatenando texto del usuario.
- El usuario responsable sale de `req.user.id`, nunca del cuerpo.
- Respuesta con forma `{ success, data, message }`.
- Si el endpoint escribe y afecta un mes, revisar `buscarPeriodoCerrado`.

### 9.4 Receta B — Agregar una columna

Ejemplo: `telefono_emergencia` en `socio`.

1. **Migración** `backend/migrations/20261110_socio_telefono_emergencia.up.sql`:
   ```sql
   ALTER TABLE public.socio ADD COLUMN telefono_emergencia varchar(20);
   COMMENT ON COLUMN public.socio.telefono_emergencia IS 'Teléfono de contacto en caso de emergencia';
   ```
   Y su reverso `...down.sql`:
   ```sql
   ALTER TABLE public.socio DROP COLUMN telefono_emergencia;
   ```
2. Aplicar en la base de pruebas (y luego en Supabase).
3. **Backend** — `Membercontroller.js`: leer `telefonoEmergencia` del cuerpo en `create` y `update`, validarlo y agregarlo al `INSERT`/`UPDATE`. Los `SELECT *` ya lo devuelven.
4. **Frontend** — agregar el campo al tipo (`types/index.ts` o la interfaz del hook) y al formulario de `AdminMembers.tsx`.
5. Si el arranque debe exigirla, agregar `'telefono_emergencia'` a `ESQUEMA_REQUERIDO.socio` en `server.js` (solo después de aplicar la migración en producción, o el servidor no arrancará).
6. Regenerar `docs/bd/diccionario.md` y `er.md`.

### 9.5 Receta C — Crear un módulo completo

Ejemplo: módulo **Eventos** (competencias del club). Lista de archivos a crear o tocar:

| # | Capa | Archivo | Qué hacer |
|---|---|---|---|
| 1 | BD | `migrations/AAAAMMDD_eventos.up.sql` / `.down.sql` | `CREATE TABLE evento (...)`, `ENABLE ROW LEVEL SECURITY`, comentarios, índices de FK |
| 2 | Backend | `controllers/EventoController.js` | `getAll`, `getById`, `create`, `update`, `remove` (copiar la forma de `CategoryController.js`, que es el más simple) |
| 3 | Backend | `routes/eventos.js` | `router.use(requireAdmin)` y las 5 rutas |
| 4 | Backend | `server.js` | `const eventoRoutes = require('./routes/eventos');` y `app.use('/api/eventos', eventoRoutes);` |
| 5 | Backend | `server.js` (opcional) | Agregar `evento: ['id_evento']` a `ESQUEMA_REQUERIDO` |
| 6 | Frontend | `services/eventoService.ts` | `getAll`, `create`, `update`, `remove` sobre `api` |
| 7 | Frontend | `hooks/useEventos.ts` | Estado `eventos/loading/error` + CRUD (copiar `useCartera.ts`) |
| 8 | Frontend | `pages/admin/AdminEventos.tsx` | Tabla, formulario, `usePaginacion`, `toast`, `confirmar` |
| 9 | Frontend | `pages/admin/index.ts` | Exportar `AdminEventos` |
| 10 | Frontend | `features/admin/components/AdminLayout.tsx` | Agregar `'eventos'` al tipo `AdminPage` y una entrada en `MENU_ITEMS` con `roles: ['admin']` |
| 11 | Frontend | `App.tsx` | Agregar `'eventos'` a `validPages` y `case 'eventos': return <AdminEventos .../>` |
| 12 | Frontend | `lib/dataEvents.ts` | Agregar `'eventos'` al tipo `DataResource` si otras vistas deben refrescarse |
| 13 | Docs | `README.md`, `docs/bd/` | Tabla de endpoints y diccionario |
| 14 | Pruebas | `backend/tests/eventos.test.js` | Al menos validaciones del controlador (ver 12.2) |

Esqueleto de controlador listo para adaptar:

```js
const pool = require('../db');

async function getAll(req, res) {
  try {
    const { rows } = await pool.query('SELECT * FROM evento ORDER BY fecha DESC');
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('Error getAll evento:', error);
    res.status(500).json({ success: false, message: 'Error al obtener eventos' });
  }
}

async function create(req, res) {
  try {
    const { nombre, fecha, lugar } = req.body;
    if (!nombre || !String(nombre).trim()) {
      return res.status(400).json({ success: false, message: 'El nombre es obligatorio' });
    }
    if (!fecha || isNaN(Date.parse(fecha))) {
      return res.status(400).json({ success: false, message: 'Debe ingresar una fecha válida' });
    }
    const { rows } = await pool.query(
      `INSERT INTO evento (nombre, fecha, lugar, created_by)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [String(nombre).trim(), fecha, lugar || null, req.user.id]
    );
    res.status(201).json({ success: true, data: rows[0], message: 'Evento creado correctamente' });
  } catch (error) {
    console.error('Error create evento:', error);
    res.status(500).json({ success: false, message: 'Error al crear el evento' });
  }
}

module.exports = { getAll, create /*, getById, update, remove */ };
```

### 9.6 Receta D — Cambiar una regla de negocio

Primero ubicar **dónde vive** la regla, porque puede estar en tres sitios:

| Si la regla está en... | Cómo reconocerla | Cómo cambiarla |
|---|---|---|
| Controlador | `if (...) return res.status(400/409)` con comentario `RN-xxx` | Editar el JS y probar |
| Función SQL o trigger | El controlador llama `SELECT registrar_...()` o el efecto ocurre "solo" (recargo de mora) | **Migración nueva** con `CREATE OR REPLACE FUNCTION`; su `.down.sql` restaura la versión anterior |
| Restricción (`CHECK`, `UNIQUE`, FK) | Error de Postgres `23514`, `23505`, `23503` | Migración `ALTER TABLE ... DROP/ADD CONSTRAINT` |

Ejemplo real de la historia del proyecto: el commit `fix: bloquear movimientos con fecha en periodos cerrados` creó `utils/periodoCerrado.js` y lo llamó desde transacciones y mensualidades, con pruebas en `tests/periodo-cerrado.test.js`. Es el modelo a seguir: **regla en un solo lugar + llamada desde cada punto de entrada + prueba**.

Busca todos los puntos de entrada antes de cambiar una regla: `graphify query "dónde se inserta en transactions"` o `grep -rn "INSERT INTO transactions" backend`. Hoy se inserta desde `TransactionController`, `PagoController` y las funciones SQL de pago.

### 9.7 Receta E — Cambios solo de interfaz

- Textos y estilos: el componente de `pages/` correspondiente. Clases Tailwind.
- Componentes base (botón, diálogo, tabla): `components/ui/` — un cambio ahí afecta toda la app.
- Avisos: `toast('Mensaje')`, `toast('Error', 'error')`, `await confirmar({ title, message })`. No usar `alert()` ni `confirm()`.
- Fechas y moneda: `utils/format.ts` (`formatCurrency`, `formatDateShort`, `hoyLocal`).
- Logo: `frontend/src/images/logo/` y `components/common/Logo.tsx`.

### 9.8 Checklist antes de entregar un cambio

- [ ] Probado en la base local, **nunca** contra producción.
- [ ] `cd backend && npm test` pasa.
- [ ] `cd frontend && npm run build` compila sin errores.
- [ ] Migración con `.up.sql` y `.down.sql`, y `docs/bd/` regenerado si cambió el esquema.
- [ ] README actualizado si cambió un endpoint o una variable.
- [ ] `graphify update .` para refrescar el grafo.
- [ ] Commit en español: `feat: ...`, `fix: ...`, `docs: ...`, `refactor: ...`, `test: ...`, `chore: ...`.
- [ ] Pull request hacia `main`. Al hacer merge, Vercel y Render despliegan solos.
- [ ] Si hubo migración: aplicarla en Supabase **antes** de desplegar el backend que la necesita.

---

## 10. Instalación, configuración y despliegue

Resumen (paso a paso completo en `README.md`):

| Entorno | Frontend | Backend | Base |
|---|---|---|---|
| Desarrollo sin Docker | `npm run dev` → `localhost:5173` | `npm run dev` (nodemon) → `localhost:3001` | Postgres local de pruebas |
| Desarrollo con Docker | `docker compose up --build` → `localhost:3000` | contenedor → `localhost:3001` | La indicada en `backend/.env` |
| Producción | Vercel (`vercel.json`, salida `frontend/build`) | Render (`node server.js`) | Supabase |

- Primer administrador: `cd backend && npm run crear-admin`.
- `VITE_API_URL` es de compilación: tras cambiarla en Vercel hay que redesplegar.
- El Root Directory de Vercel debe ser `/` para que use el `vercel.json` de la raíz.
- Comprobar que el backend vive: `GET https://ruta-contable.onrender.com/health`.

---

## 11. Operación y mantenimiento

| Tarea | Cómo |
|---|---|
| Iniciar / detener local | `npm run dev` / Ctrl+C; Docker: `docker compose up` / `docker compose down` |
| Reiniciar producción | Panel de Render (Manual Deploy o Restart) |
| Monitoreo | `GET /health`; logs de Render (morgan + mensajes `✅` / `❌`); campana de alertas del panel (`alerta_sistema`) |
| Intentos de acceso fallidos | `backend/logs/security.log` |
| Cierre mensual | Automático el día 1 a las 00:15; manual desde Reportes |
| Desbloquear un usuario | Panel → Configuración del Sistema → Usuarios → Desbloquear (`PUT /api/users/:id/desbloquear`) |
| Actualizar dependencias | `npm outdated` / `npm update` en cada carpeta, luego pruebas y build |
| Arranque en frío | El plan gratuito de Render duerme el servicio; la primera petición tarda ~30 s |

---

## 12. Pruebas y calidad

### 12.1 Estrategia

| Tipo | Herramienta | Dónde |
|---|---|---|
| Unitarias / integración de backend | `node --test` (nativo, sin dependencias) | `backend/tests/` |
| Funcionales manuales | Planes de prueba SENA | `docs/pruebas/`, `docs/fuentes/planes/` |
| Evidencia | Capturas y registros | `docs/pruebas/evidencia/` |
| Anomalías encontradas | Registro | `docs/pruebas/ANOMALIAS.md` |
| Coherencia de requisitos | Scripts Python | `scripts/check_cobertura.py`, `scripts/check_matriz.py` |

Pruebas existentes: `jwt.test.js` (firma y verificación), `landing.test.js` (requiere `TEST_ESQUEMA_TEMPORAL=1` y se niega a correr sobre `public`), `periodo-cerrado.test.js`, `rf-faltantes.test.js`.

### 12.2 Cómo escribir una prueba sin tocar la base

`tests/periodo-cerrado.test.js` muestra la técnica: reemplaza `pool.query` y `pool.connect` por una **base simulada en memoria** y apunta las variables de BD a un puerto cerrado como cinturón de seguridad. Así se prueba el controlador real sin red ni datos.

```js
process.env.DB_HOST_IP = '127.0.0.1'; process.env.DB_PORT = '1'; process.env.DB_SSL = 'false';
const test = require('node:test');
const assert = require('node:assert/strict');
const pool = require('../db');
const controlador = require('../controllers/EventoController');

// Respuesta falsa de Express que guarda status y cuerpo.
function respuesta() {
  return { statusCode: 200, body: null,
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; } };
}

test('crear evento sin nombre responde 400', async () => {
  pool.query = async () => { throw new Error('no debería consultar la base'); };
  const res = respuesta();
  await controlador.create({ body: { fecha: '2026-12-01' }, user: { id: 1 } }, res);
  assert.equal(res.statusCode, 400);
});
```

Ejecutar: `cd backend && npm test`.

---

## 13. Solución de problemas

| Síntoma | Causa probable | Acción |
|---|---|---|
| El backend se detiene con "Faltan variables de entorno de PayPal" | `.env` incompleto | Completar las 4 variables `PAYPAL_*` (sandbox) |
| "El esquema de la base de datos está incompleto" | Migración no aplicada | Aplicar las migraciones que lista el mensaje |
| `401 Token inválido o expirado` | Token de más de 1 día o `JWT_SECRET` cambiado | Volver a iniciar sesión |
| `403 Usuario inactivo` | Cuenta desactivada | Reactivar desde Usuarios |
| `429` en login | 5 intentos fallidos o límite por IP | Esperar 15 min o desbloquear desde Usuarios |
| `409 El periodo de ... está cerrado` | Movimiento con fecha en un mes cerrado | Registrar con fecha de un mes abierto; el cierre es inmutable |
| `409 El registro ya está pagado` | Edición de cartera pagada | Solo se editan concepto y observaciones |
| El frontend llama a `localhost:3001` en producción | `VITE_API_URL` no definida al compilar | Definirla en Vercel y redesplegar |
| CORS bloquea peticiones | `CORS_ORIGIN` no incluye el dominio | Actualizarlo en Render |
| 404 al recargar `/admin` | Falta el rewrite SPA | Revisar `vercel.json` y Root Directory `/` |
| Primera petición muy lenta | Render dormido | Esperar ~30 s |
| No llega el correo OTP | Faltan `BREVO_API_KEY` o `BREVO_SENDER`, el remitente no está verificado en Brevo o Brevo bloquea la IP de Render | En los logs: `❌ Correo sin configurar` o `Brevo respondió 4xx`. Verificar el remitente en Brevo y desactivar Authorised IPs |

**Escalamiento:** 1) revisar logs de Render y la campana de alertas; 2) revisar `/health`; 3) revisar avisos y logs de Supabase; 4) abrir issue en el repositorio con pasos para reproducir.

---

## 14. Guía para la exposición

### 14.1 Guion sugerido (10–15 minutos)

1. **Problema y solución** (1 min): club que llevaba cuentas a mano → sistema web con panel y portal.
2. **Arquitectura** (2 min): diagrama 3.1. Tres niveles, monorepo, despliegue automático con push a `main`.
3. **Recorrido de una petición** (2 min): de `AdminCartera.tsx` → `useCartera` → `carteraService` → `api.js` (token) → `routes/cartera.js` (`requireAdmin`) → `CarteraController.getAll` → SQL → JSON → tabla.
4. **Funciones estrella** (4 min): elegir dos:
   - Pago de cuota con función SQL, trigger de mora y cartera (4.4).
   - PayPal con webhook firmado e idempotencia (4.6).
   - Cierre mensual y bloqueo de periodos (4.5 y 4.3).
5. **Patrones** (2 min): Middleware, Singleton (`db.js`), Fachada (`paypalClient`), Provider (`AuthContext`), Observador (`dataEvents`), procedimientos almacenados y triggers.
6. **Seguridad** (2 min): bcrypt, JWT, bloqueo, rate limit, SQL parametrizado, autorización en backend, riesgos aceptados.
7. **Cómo se mantiene** (1 min): migraciones versionadas, pruebas, receta para agregar un módulo.

### 14.2 Preguntas probables y respuestas cortas

**¿Por qué no usaron un ORM?**
Para tener control total del SQL y aprovechar funciones, triggers y bloqueos de PostgreSQL. A cambio, el acceso a datos queda dentro de los controladores; separar una capa de modelos está registrado como mejora futura.

**¿Cómo evitan que alguien pague lo que quiera con PayPal?**
El cliente solo envía el concepto; el monto lo toma el servidor de `CONCEPTOS`. Además, el webhook se acepta solo con firma válida.

**¿Qué pasa si PayPal envía el mismo webhook dos veces?**
Nada se duplica: la referencia es clave de idempotencia, la fila se bloquea con `FOR UPDATE` y, si el pago ya está finalizado, se responde 200 sin cambios.

**¿Dónde está la autorización? ¿Basta con ocultar el menú?**
No basta. El menú se oculta por comodidad, pero cada ruta del backend exige `requireAdmin` o `requireAuth`, y el portal filtra por el id del token.

**¿Por qué RLS si el backend lo ignora?**
RLS cierra la API pública de Supabase (PostgREST) a clientes anónimos. El backend usa un rol que lo omite, por eso la autorización real está en Express.

**¿Cómo garantizan que pagar y registrar el ingreso no queden a medias?**
Ambas cosas pasan dentro de una función SQL o de una transacción `BEGIN/COMMIT`; si algo falla, `ROLLBACK`. Un `CHECK` impide marcar pagado sin transacción asociada.

**¿Qué pasa si se intenta registrar un gasto en un mes ya cerrado?**
Responde 409. `buscarPeriodoCerrado` revisa la fecha (y en ediciones también la fecha anterior) contra `meses_periodo.cerrado`.

**¿Cómo se agrega un módulo nuevo?**
Migración → controlador → ruta → montaje en `server.js` → servicio → hook → página → menú y `App.tsx` (sección 9.5).

**¿Qué mejorarían?**
Capa de modelos, refresh tokens y cookies `httpOnly`, documentación OpenAPI, code-splitting del frontend (bundle de 1,9 MB), más pruebas automáticas, contenedor sin root y rotar las credenciales que estuvieron en git.

---

## 15. Glosario

| Término | Definición |
|---|---|
| API REST | Interfaz HTTP donde cada URL es un recurso y el verbo (GET, POST, PUT, DELETE) indica la acción |
| JWT | JSON Web Token: credencial firmada que el cliente envía en cada petición |
| bcrypt | Algoritmo de hash lento, diseñado para contraseñas |
| Middleware | Función que se ejecuta entre la llegada de la petición y el controlador |
| Controlador | Función que atiende un caso de uso de la API |
| Pool de conexiones | Conjunto de conexiones abiertas a la base que se reutilizan |
| Transacción SQL | Grupo de operaciones que se confirman todas (`COMMIT`) o ninguna (`ROLLBACK`) |
| Trigger | Código de la base que se ejecuta automáticamente ante un INSERT/UPDATE/DELETE |
| Función / procedimiento almacenado | Lógica escrita en PL/pgSQL que vive en la base |
| Migración | Script versionado que cambia el esquema de la base |
| RLS | Row Level Security: políticas de PostgreSQL que filtran filas por usuario |
| Idempotencia | Propiedad de una operación que produce el mismo resultado aunque se repita |
| Webhook | Petición que un sistema externo envía a nuestra API para avisar de un evento |
| Rate limiting | Límite de peticiones por IP en una ventana de tiempo |
| CORS | Política del navegador que controla qué orígenes pueden llamar a la API |
| SPA | Single Page Application: una sola página HTML que cambia su contenido con JavaScript |
| Hook (React) | Función `useXxx` que encapsula estado y efectos reutilizables |
| Context (React) | Mecanismo para compartir datos con todo un árbol de componentes |
| OTP | One-Time Password: código de un solo uso (recuperación de contraseña) |
| Kardex | Registro de entradas y salidas de inventario por producto |
| Cartera | Dinero que los socios deben al club (recargos y otras deudas) |
| Cierre mensual | Congelar los totales de un mes; después no admite movimientos |
| Sandbox | Entorno de pruebas de PayPal, sin dinero real |

---

## 16. Bibliografía

- Documentación de Express 5: https://expressjs.com/
- node-postgres (`pg`): https://node-postgres.com/
- PostgreSQL 17, PL/pgSQL y triggers: https://www.postgresql.org/docs/17/
- Supabase, RLS y migraciones: https://supabase.com/docs
- React 18: https://react.dev/
- Vite: https://vitejs.dev/
- PayPal REST API y webhooks (sandbox): https://developer.paypal.com/
- OWASP Cheat Sheet Series (autenticación, contraseñas, JWT): https://cheatsheetseries.owasp.org/
- Fowler, M. *Patterns of Enterprise Application Architecture* (Transaction Script, Unit of Work).
- Gamma, Helm, Johnson, Vlissides. *Design Patterns* (Singleton, Facade, Adapter, Observer, Chain of Responsibility).
- Documentación interna: `README.md`, `docs/bd/`, `docs/alineacion/`, `docs/matriz/`, `docs/exportaciones-implementadas.md`.
- SENA — Estructura de manual técnico: `docs/fuentes/plantillas/Manual_Tecnico_Estructura.docx`.
