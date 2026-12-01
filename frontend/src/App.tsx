import React, { lazy, Suspense, useState } from 'react';
import { AuthProvider, useAuth } from './features/auth/contexts/AuthContext';
import { FeedbackHost } from './components/ui/feedback';
import { Login } from './features/auth/pages/Login';
import { Register } from './features/auth/pages/Register';
import { ForgotPassword } from './features/auth/pages/ForgotPassword';
import { Home } from './features/landing';
import type { SystemTab } from './pages/admin/AdminSystem';
import { AdminLayout, AdminPage as AdminPageType } from './features/admin/components/AdminLayout';
import { ErrorBoundary } from './utils/ErrorBoundary';
import { AppPage } from './types/index';

// Las páginas del panel se descargan la primera vez que se abren, cada una en su
// propio archivo: el arranque no carga las 17 pantallas para mostrar una sola.
// React.lazy espera un export default y las páginas exportan por nombre.
const AdminOverview        = lazy(() => import('./pages/admin/AdminOverview').then(m => ({ default: m.AdminOverview })));
const AdminTransactions    = lazy(() => import('./pages/admin/AdminTransactions').then(m => ({ default: m.AdminTransactions })));
const AdminMembers         = lazy(() => import('./pages/admin/AdminMembers').then(m => ({ default: m.AdminMembers })));
const AdminReports         = lazy(() => import('./pages/admin/AdminReports').then(m => ({ default: m.AdminReports })));
const AdminCategories      = lazy(() => import('./pages/admin/AdminCategories').then(m => ({ default: m.AdminCategories })));
const AdminSystem          = lazy(() => import('./pages/admin/AdminSystem').then(m => ({ default: m.AdminSystem })));
const AdminMonthlyPayments = lazy(() => import('./pages/admin/AdminMonthlyPayments').then(m => ({ default: m.AdminMonthlyPayments })));
const AdminCartera         = lazy(() => import('./pages/admin/AdminCartera').then(m => ({ default: m.AdminCartera })));
const AdminJersey          = lazy(() => import('./pages/admin/AdminJersey').then(m => ({ default: m.AdminJersey })));
const AdminCompras         = lazy(() => import('./pages/admin/AdminCompras').then(m => ({ default: m.AdminCompras })));
const AdminInventario      = lazy(() => import('./pages/admin/AdminInventario').then(m => ({ default: m.AdminInventario })));
const AdminAsistencia      = lazy(() => import('./pages/admin/AdminAsistencia').then(m => ({ default: m.AdminAsistencia })));
const AdminFacturas        = lazy(() => import('./pages/admin/AdminFacturas').then(m => ({ default: m.AdminFacturas })));
const PortalOverview       = lazy(() => import('./pages/portal/PortalOverview').then(m => ({ default: m.PortalOverview })));
const PortalPayments       = lazy(() => import('./pages/portal/PortalPayments').then(m => ({ default: m.PortalPayments })));
const PortalSettings       = lazy(() => import('./pages/portal/PortalSettings').then(m => ({ default: m.PortalSettings })));
const PortalJersey         = lazy(() => import('./pages/portal/PortalJersey').then(m => ({ default: m.PortalJersey })));

// Se ve dentro del panel mientras llega el archivo de la página.
function CargandoPagina() {
  return (
    <div role="status" style={{ padding: '48px', textAlign: 'center', color: '#9ca3af', fontSize: '14px' }}>
      Cargando…
    </div>
  );
}

type Page = AppPage;
type AdminPage = AdminPageType;

// Vistas que ve el socio dentro del mismo AdminLayout, filtrado por rol.
type PortalPage = Extract<AdminPageType, 'overview' | 'my-payments' | 'settings' | 'jersey'>;

function AppContent() {
  const { isAuthenticated, currentUser } = useAuth();
  const [currentPage,      setCurrentPage]      = useState<Page>('home');
  const [currentAdminPage, setCurrentAdminPage] = useState<AdminPage>('overview');
  const [currentPortalPage, setCurrentPortalPage] = useState<PortalPage>('overview');
  const [systemTab,        setSystemTab]        = useState<SystemTab>('club-data');

  const handleNavigate = (page: Page) => {
    setCurrentPage(page);
    // Sin router no hay reinicio de scroll: al pasar de la landing al registro
    // se conservaría la posición y el formulario se abriría por el footer.
    window.scrollTo(0, 0);
  };

  const handleAdminNavigate = (pageOrTab: string) => {
    // Los antiguos módulos "Datos del Club" y "Usuarios" ahora son pestañas
    // dentro de Configuración del Sistema; se conservan sus alias de navegación.
    const systemAliases: Record<string, SystemTab> = {
      'club-data': 'club-data',
      data:        'club-data',
      users:       'users',
      landing:     'landing',
    };

    if (pageOrTab in systemAliases) {
      setSystemTab(systemAliases[pageOrTab]);
      setCurrentAdminPage('system');
      return;
    }

    const validPages: AdminPage[] = [
      'overview', 'transactions', 'members', 'reports', 'categories',
      'system', 'monthly-payments', 'cartera', 'jersey',
      'compras', 'inventario', 'asistencia', 'facturas',
    ];

    if (validPages.includes(pageOrTab as AdminPage)) {
      setCurrentAdminPage(pageOrTab as AdminPage);
      return;
    }

    const tabToPage: Record<string, AdminPage> = {
      overview:          'overview',
      transactions:      'transactions',
      members:           'members',
      reports:           'reports',
      categories:        'categories',
      'monthly-payments':'monthly-payments',
      cartera:           'cartera',
      jersey:            'jersey',
      compras:           'compras',
      inventario:        'inventario',
      asistencia:        'asistencia',
    };

    const page = tabToPage[pageOrTab];
    if (page) setCurrentAdminPage(page);
  };

  // Navegación del portal del socio: sólo acepta sus cuatro vistas.
  const handlePortalNavigate = (pageOrTab: string) => {
    const validPages: PortalPage[] = ['overview', 'my-payments', 'settings', 'jersey'];

    if (validPages.includes(pageOrTab as PortalPage)) {
      setCurrentPortalPage(pageOrTab as PortalPage);
    }
  };

  // ── Autenticado ────────────────────────────────────────────────────────────
  if (isAuthenticated) {
    if (!currentUser) return <Login onNavigate={handleNavigate} />;

    if (currentUser.role === 'admin') {
      const renderAdminContent = () => {
        switch (currentAdminPage) {
          case 'overview': return <AdminOverview onNavigate={handleAdminNavigate} adminName={currentUser.name} />;
          case 'transactions':     return <AdminTransactions    onNavigate={handleAdminNavigate} />;
          case 'members':          return <AdminMembers         onNavigate={handleAdminNavigate} />;
          case 'reports':          return <AdminReports         onNavigate={handleAdminNavigate} />;
          case 'categories':       return <AdminCategories      onNavigate={handleAdminNavigate} />;
          case 'system':           return <AdminSystem          onNavigate={handleAdminNavigate} initialTab={systemTab} key={systemTab} />;
          case 'monthly-payments': return <AdminMonthlyPayments onNavigate={handleAdminNavigate} />;
          case 'cartera':          return <AdminCartera         onNavigate={handleAdminNavigate} />;
          case 'jersey':           return <AdminJersey          onNavigate={handleAdminNavigate} />;
          case 'compras':          return <AdminCompras         onNavigate={handleAdminNavigate} />;
          case 'inventario':       return <AdminInventario      onNavigate={handleAdminNavigate} />;
          case 'asistencia':       return <AdminAsistencia      onNavigate={handleAdminNavigate} />;
          case 'facturas':         return <AdminFacturas        onNavigate={handleAdminNavigate} />;
        }
      };

      return (
        <AdminLayout
          currentPage={currentAdminPage}
          onNavigate={(page: AdminPageType) => handleAdminNavigate(page)}
        >
          {/* La key reinicia el ErrorBoundary al cambiar de página: si un archivo
              no llegó a descargarse, basta con volver a entrar para reintentar. */}
          <ErrorBoundary key={currentAdminPage}>
            <Suspense fallback={<CargandoPagina />}>{renderAdminContent()}</Suspense>
          </ErrorBoundary>
        </AdminLayout>
      );
    }

    // ── Socio (rol 'user') ───────────────────────────────────────────────────
    // Mismo AdminLayout que el administrador; el menú se filtra por rol dentro
    // del propio componente. Esconder elementos es sólo cosmético: la
    // autorización real la aplican requireAuth y el filtro por req.user.id.
    const renderPortalContent = () => {
      switch (currentPortalPage) {
        case 'overview':    return <PortalOverview onNavigate={handlePortalNavigate} />;
        case 'my-payments': return <PortalPayments onNavigate={handlePortalNavigate} />;
        case 'settings':    return <PortalSettings onNavigate={handlePortalNavigate} />;
        case 'jersey':      return <PortalJersey   onNavigate={handlePortalNavigate} />;
      }
    };

    return (
      <AdminLayout
        currentPage={currentPortalPage}
        onNavigate={(page: AdminPageType) => handlePortalNavigate(page)}
      >
        <ErrorBoundary key={currentPortalPage}>
          <Suspense fallback={<CargandoPagina />}>{renderPortalContent()}</Suspense>
        </ErrorBoundary>
      </AdminLayout>
    );
  }

  // ── No autenticado ─────────────────────────────────────────────────────────
  switch (currentPage) {
    case 'forgot-password':
      return <ForgotPassword onNavigate={handleNavigate} />;
    case 'login':
      return <Login onNavigate={handleNavigate} />;
    case 'register':
      return <Register onNavigate={handleNavigate} />;
    case 'home':
    default:
      return <Home onNavigate={handleNavigate} />;
  }
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
      <FeedbackHost />
    </AuthProvider>
  );
}