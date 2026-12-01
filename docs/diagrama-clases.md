# Diagrama de clases

Diagrama de clases de Ruta Contable construido con los procesos principales de la **Matriz de requisitos v3** (Drive, modificada el 2026-11-13). Cada clase es un proceso de la matriz, sus atributos salen de los requisitos de información (RI) y sus métodos de los requisitos funcionales (RF) del proceso.

## Trazabilidad clase → RF

| Clase (proceso) | Subprocesos | RF |
|---|---|---|
| Administrador | Inicio de sesión, Gestión de administrador | RF-001 a RF-007 |
| ConfiguracionSistema | Visualización del sistema, Datos del club, Landing Page, Notificaciones | RF-008 a RF-028 |
| GestionUsuarios | Configuración de usuario | RF-029 a RF-034 |
| Financiera | Gestión financiera | RF-035 a RF-058 |
| Socios | Gestión de socios | RF-059 a RF-069 |
| Pagos | Gestión de pagos | RF-070 a RF-075 |
| Compras | Gestión de compras | RF-076, RF-077 |
| Jersey | Gestión de jersey | RF-078 a RF-082 |
| Categoria | Gestión de categorías | RF-083 a RF-086 |
| Inventario | Gestión de inventario | RF-087 a RF-092 |
| Cartera | Gestión de cartera | RF-093 a RF-097 |
| Asistencia | Gestión de asistencia | RF-098 a RF-104 |

## Diagrama

```mermaid
classDiagram
direction TB

class Administrador {
  +int Id
  +string NombreCompleto
  +string NombreUsuario
  +string Correo
  +string Contrasena
  +string Rol
  +RegistrarAdministrador() void
  +IniciarSesion() bool
  +RecuperarContrasena() bool
  +CambiarContrasena() bool
  +EditarAdministrador() void
  +EliminarAdministrador() void
  +ConsultarAdministrador() void
}

class ConfiguracionSistema {
  +string NombreClub
  +string Nit
  +string Moneda
  +int AnioFiscal
  +decimal SaldoActual
  +VisualizarSaldo() decimal
  +VisualizarSociosActivos() int
  +VisualizarEstadisticas() void
  +VisualizarResumen() void
  +ConfigurarDatosClub() void
  +EditarLanding() void
  +PublicarLanding() void
  +RestaurarVersion() void
  +RegistrarAuditoria() void
  +ActualizarNotificaciones() void
}

class GestionUsuarios {
  +int Id
  +string Nombre
  +string Correo
  +string Rol
  +bool Activo
  +RegistrarUsuario() void
  +ActualizarDatos() void
  +VisualizarInformacion() void
  +GenerarTransaccion() void
  +InhabilitarUsuario() void
  +EscogerJersey() void
}

class Financiera {
  +int Id
  +DateTime Fecha
  +string Tipo
  +decimal Monto
  +string Descripcion
  +string Estado
  +RegistrarIngreso() void
  +RegistrarEgreso() void
  +ValidarCampos() bool
  +ConsultarPorFechas() void
  +ConsultarHistorial() void
  +GenerarReporte() void
  +ExportarReporte() void
  +VisualizarDashboard() void
  +GenerarAlertas() void
  +GestionarPeriodos() void
  +CerrarPeriodo() void
}

class Socios {
  +int Id
  +string NombreCompleto
  +string Documento
  +DateTime FechaNacimiento
  +string Correo
  +string Nivel
  +string Estado
  +RegistrarSocio() void
  +ConsultarSocio() void
  +EditarSocio() void
  +EliminarSocio() void
  +ClasificarNivel() void
  +GestionarDocumentos() void
  +VerResumenCuenta() void
  +PagarEnLinea() bool
  +VincularUsuario() void
}

class Pagos {
  +int Id
  +int Anio
  +int Mes
  +decimal Valor
  +DateTime FechaPago
  +string MetodoPago
  +string Estado
  +RegistrarMensualidad() void
  +RegistrarMetodoPago() void
  +ConsultarHistorial() void
  +GestionarFacturacion() void
  +AnularFactura() void
}

class Compras {
  +int Id
  +DateTime Fecha
  +string Concepto
  +string Proveedor
  +decimal Total
  +string Estado
  +RegistrarCompra() void
  +RegistrarDetalle() void
  +CalcularTotal() decimal
}

class Jersey {
  +int Id
  +string Talla
  +string Estampado
  +int Cantidad
  +string EstadoEntrega
  +SeleccionarSocio() void
  +RegistrarPedido() void
  +GenerarUnidades() void
  +ConsultarEntregas() void
  +GestionarCampana() void
}

class Categoria {
  +int Id
  +string Nombre
  +string Tipo
  +bool Activa
  +ConsultarCategorias() void
  +RegistrarCategoriaIngreso() void
  +RegistrarCategoriaGasto() void
  +EditarCategoria() void
}

class Inventario {
  +int Id
  +string Codigo
  +string Nombre
  +int Cantidad
  +decimal Valor
  +RegistrarProducto() void
  +ActualizarInventario() void
  +ConsultarInventario() void
  +EditarProducto() void
  +EliminarProducto() void
  +RegistrarCategoriaProducto() void
}

class Cartera {
  +int Id
  +string Concepto
  +decimal Valor
  +string TipoCartera
  +DateTime FechaVencimiento
  +string Estado
  +RegistrarCartera() void
  +ConsultarCartera() void
  +EditarCartera() void
  +EliminarCartera() void
  +RegistrarTipoCartera() void
}

class Asistencia {
  +int Id
  +DateTime Fecha
  +string TipoEntrenamiento
  +string Estado
  +RegistrarAsistencia() void
  +RegistrarMasivo() void
  +VisualizarAsistencia() void
  +EditarAsistencia() void
  +EliminarAsistencia() void
  +GestionarAlertas() void
  +ExportarReporte() void
}

%% Relaciones escritas para repartir las clases en tres filas
Administrador --> ConfiguracionSistema : configura
Administrador --> GestionUsuarios : gestiona
Administrador --> Socios : registra
Categoria --> Financiera : clasifica
Socios --> Pagos : realiza
Socios --> Cartera : adeuda
Socios --> Asistencia : registra
Socios --> Jersey : solicita
GestionUsuarios ..> Jersey : personaliza
Financiera <-- Pagos : genera
Financiera <-- Cartera : liquida
Financiera <-- Compras : genera
Inventario <-- Compras : abastece

style Administrador stroke:#f472b6,stroke-width:2px
style ConfiguracionSistema stroke:#d16ae0,stroke-width:2px
style GestionUsuarios stroke:#2ec4b6,stroke-width:2px
style Financiera stroke:#9b6ff0,stroke-width:2px
style Socios stroke:#22c1e0,stroke-width:2px
style Pagos stroke:#ef5f5f,stroke-width:2px
style Compras stroke:#f5c518,stroke-width:2px
style Jersey stroke:#fb7185,stroke-width:2px
style Categoria stroke:#f08c2e,stroke-width:2px
style Inventario stroke:#8fd61f,stroke-width:2px
style Cartera stroke:#3ecf6e,stroke-width:2px
style Asistencia stroke:#7b83eb,stroke-width:2px
```
