import { lazy, useEffect, useRef, useState, useTransition, Component } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuthStore } from './store/authStore';
import { Layout } from './components/layout/Layout';
import { PageLoader } from './components/common/Spinner';
import { ErrorState } from './components/common/ErrorState';
import api from './api';
import { useQueryClient } from '@tanstack/react-query';

import Login from './pages/auth/Login';
import Register from './pages/auth/Register';
import Upgrade from './pages/upgrade/Upgrade';

const LandingPage = lazy(() => import('./pages/landing/LandingPage'));
const PricingPage = lazy(() => import('./pages/pricing/PricingPage'));

import Users from './pages/users/Users';
import Settings from './pages/settings/Settings';
import Tenants from './pages/tenants/Tenants';
import SuperAdmin from './pages/super-admin/SuperAdmin';
import Notifications from './pages/notifications/Notifications';
import Profile from './pages/profile/Profile';

const Dashboard = lazy(() => import('./pages/dashboard/Dashboard'));
const Projects = lazy(() => import('./pages/projects/Projects'));
const ProjectDetail = lazy(() => import('./pages/projects/ProjectDetail'));
const SalesProjects = lazy(() => import('./pages/sales-projects/SalesProjects'));
const SalesProjectDetail = lazy(() => import('./pages/sales-projects/SalesProjectDetail'));
const Stages = lazy(() => import('./pages/stages/Stages'));
const Warehouse = lazy(() => import('./pages/warehouse/Warehouse'));
const Materials = lazy(() => import('./pages/materials/Materials'));
const Apartments = lazy(() => import('./pages/apartments/Apartments'));
const SalesApartments = lazy(() => import('./pages/sales-apartments/SalesApartments'));
const Clients = lazy(() => import('./pages/clients/Clients'));
const SalesClients = lazy(() => import('./pages/sales-clients/SalesClients'));
const Sales = lazy(() => import('./pages/sales/Sales'));
const SaleDetail = lazy(() => import('./pages/sales/SaleDetail'));
const DepartmentSales = lazy(() => import('./pages/department-sales/DepartmentSales'));
const DepartmentSaleDetail = lazy(() => import('./pages/department-sales/DepartmentSaleDetail'));
const Workers = lazy(() => import('./pages/workers/Workers'));
const Equipment = lazy(() => import('./pages/equipment/Equipment'));
const Finance = lazy(() => import('./pages/finance/Finance'));
const BuxgalteriyaOverview = lazy(() => import('./pages/buxgalteriya/BuxgalteriyaOverview'));
const BuxgalteriyaPayroll = lazy(() => import('./pages/buxgalteriya/BuxgalteriyaPayroll'));
const BuxgalteriyaCadence = lazy(() => import('./pages/buxgalteriya/BuxgalteriyaCadence'));
const BuxgalteriyaInvoices = lazy(() => import('./pages/buxgalteriya/BuxgalteriyaInvoices'));
const Reports = lazy(() => import('./pages/reports/Reports'));
const Suppliers = lazy(() => import('./pages/suppliers/Suppliers'));
const Purchases = lazy(() => import('./pages/purchases/Purchases'));
const InventoryPage = lazy(() => import('./pages/inventory/Inventory'));
const WarehouseAnalytics = lazy(() => import('./pages/warehouse-analytics/WarehouseAnalytics'));
const PromoCodes = lazy(() => import('./pages/promo-codes/PromoCodes'));
const SalesPromoCodes = lazy(() => import('./pages/sales-promo-codes/SalesPromoCodes'));
const SalesDashboard = lazy(() => import('./pages/sales-dashboard/SalesDashboard'));
const Smeta = lazy(() => import('./pages/smeta/Smeta'));
const FloorSmeta = lazy(() => import('./pages/smeta/FloorSmeta'));
const HRM = lazy(() => import('./pages/hrm/HRM'));
const Cashier = lazy(() => import('./pages/cashier/Cashier'));
const Debts = lazy(() => import('./pages/debts/Debts'));
const Debtledger = lazy(() => import('./pages/debts/Debtledger'));
const ExchangeRates = lazy(() => import('./pages/exchange-rates/ExchangeRates'));
const CrmTasks = lazy(() => import('./pages/crm-tasks/CrmTasks'));
const SalesCrmTasks = lazy(() => import('./pages/sales-crm-tasks/SalesCrmTasks'));
const ContractTemplates = lazy(() => import('./pages/contract-templates/ContractTemplates'));

const UstaMaterials = lazy(() => import('./pages/usta/UstaMaterials'));
const UstaEquipment = lazy(() => import('./pages/usta/UstaEquipment'));
const UstaTransfer  = lazy(() => import('./pages/usta/UstaTransfer'));
const CustodyOperations = lazy(() => import('./pages/warehouse/CustodyOperationsPage'));
const CustodyActions    = lazy(() => import('./pages/warehouse/CustodyActionsPage'));
const CustodyBatch      = lazy(() => import('./pages/warehouse/CustodyBatchPage'));
const OmborEquipment    = lazy(() => import('./pages/warehouse/OmborEquipment'));
const ConstructionUstas    = lazy(() => import('./pages/construction/Ustas'));
const UstaActivity         = lazy(() => import('./pages/construction/UstaActivity'));

const RELOAD_FLAG = 'chunk_reload_v1';

class ChunkErrorBoundary extends Component {
  state = { hasError: false, reloaded: false, isChunk: false };

  static getDerivedStateFromError(error) {
    const isChunkError =
      error?.name === 'ChunkLoadError' ||
      /Loading chunk \d+ failed/i.test(error?.message || '') ||
      /Loading CSS chunk \d+ failed/i.test(error?.message || '');

    if (isChunkError) {
      const alreadyReloaded = sessionStorage.getItem(RELOAD_FLAG) === '1';
      if (!alreadyReloaded) {
        sessionStorage.setItem(RELOAD_FLAG, '1');
        window.location.reload();
        return { hasError: true, reloaded: true, isChunk: true };
      }
      sessionStorage.removeItem(RELOAD_FLAG);
      return { hasError: true, reloaded: false, isChunk: true };
    }
    return { hasError: true, reloaded: false, isChunk: false };
  }

  componentDidCatch(error, info) {
    // Keep a console trail for non-chunk runtime errors (visible in prod logs).
    if (this.state.isChunk) return;
    // eslint-disable-next-line no-console
    console.error('[app] Uncaught render error:', error, info?.componentStack);
  }

  render() {
    if (this.state.hasError && !this.state.reloaded) {
      return (
        <ErrorState
          fullscreen
          title={this.state.isChunk ? 'Янги версия юкланмоқда' : 'Саҳифани юклашда хатолик юз берди'}
          description={
            this.state.isChunk
              ? 'Илова янгиланган. Саҳифани қайта юкланг.'
              : 'Кутилмаган хатолик рўй берди. Саҳифани қайта юкланг ёки бош саҳифага қайтинг.'
          }
          onRetry={() => { sessionStorage.removeItem(RELOAD_FLAG); window.location.reload(); }}
          retryLabel="Қайта юклаш"
          onHome={this.state.isChunk ? undefined : () => { sessionStorage.removeItem(RELOAD_FLAG); window.location.href = '/dashboard'; }}
        />
      );
    }
    return this.props.children;
  }
}

function Private({ children }) {
  const ok = useAuthStore(s => s.isAuthenticated);
  const isAuthLoading = useAuthStore(s => s.isAuthLoading);
  const hasHydrated = useAuthStore(s => s.hasHydrated);
  const location = useLocation();

  if (!hasHydrated || isAuthLoading) return <PageLoader />;
  if (ok) return children;
  // Preserve the requested URL so deep links from a phone camera scan
  // (e.g. /usta/transfer?code=BLK-XXX) survive the login round-trip.
  const redirect = encodeURIComponent(location.pathname + location.search);
  return <Navigate to={`/login?redirect=${redirect}`} replace />;
}

function Public({ children }) {
  const ok = useAuthStore(s => s.isAuthenticated);
  const isAuthLoading = useAuthStore(s => s.isAuthLoading);
  const hasHydrated = useAuthStore(s => s.hasHydrated);
  const home = useAuthStore(s => s.getDefaultHomePath());

  if (!hasHydrated || isAuthLoading) return <PageLoader />;
  return !ok ? children : <Navigate to={home} replace />;
}

function TrialGate({ children }) {
  const isTrialExpired = useAuthStore(s => s.isTrialExpired());
  if (isTrialExpired) return <Navigate to="/upgrade" replace />;
  return children;
}

function RoleGate({ roles, children }) {
  const userRole = useAuthStore(s => s.user?.role);
  if (!roles.includes(userRole)) return <Navigate to="/dashboard" replace />;
  return children;
}

function PageLoadOverlay({ isPending }) {
  const [show, setShow]   = useState(false);
  const [fading, setFading] = useState(false);
  const showRef  = useRef(null);
  const fadeRef  = useRef(null);

  useEffect(() => {
    if (isPending) {
      clearTimeout(fadeRef.current);
      setFading(false);
      showRef.current = setTimeout(() => setShow(true), 80);
    } else {
      clearTimeout(showRef.current);
      if (show) {
        setFading(true);
        fadeRef.current = setTimeout(() => { setShow(false); setFading(false); }, 350);
      }
    }
    return () => { clearTimeout(showRef.current); clearTimeout(fadeRef.current); };
  }, [isPending, show]);

  if (!show) return null;

  return (
    <div
      className="fixed inset-0 z-9998 flex flex-col items-center justify-center bg-white"
      style={{ opacity: fading ? 0 : 1, transition: 'opacity 350ms ease' }}
    >
      <div className="h-8 w-8 animate-spin rounded-full border-[3px] border-blue-500 border-t-transparent" />
      <span className="mt-3 text-sm font-medium text-slate-400">Yuklanmoqda…</span>
    </div>
  );
}

function TransitionRoutes({ children }) {
  const location = useLocation();
  const [displayLocation, setDisplayLocation] = useState(location);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    startTransition(() => setDisplayLocation(location));
  }, [location.key]);

  return (
    <>
      <Routes location={displayLocation}>
        {children}
      </Routes>
      <PageLoadOverlay isPending={isPending} />
    </>
  );
}

export default function App() {
  const queryClient = useQueryClient();
  const location = useLocation();
  const accessToken = useAuthStore(s => s.accessToken);
  const user = useAuthStore(s => s.user);
  const hasHydrated = useAuthStore(s => s.hasHydrated);
  const isAuthLoading = useAuthStore(s => s.isAuthLoading);
  const setProfile = useAuthStore(s => s.setProfile);
  const finishAuthCheck = useAuthStore(s => s.finishAuthCheck);
  const logout = useAuthStore(s => s.logout);
  const previousSessionRef = useRef(null);

  useEffect(() => {
    const currentSession = user?._id || accessToken || null;
    const previousSession = previousSessionRef.current;

    if (previousSession !== null && previousSession !== currentSession) {
      queryClient.clear();
    }

    previousSessionRef.current = currentSession;
  }, [accessToken, queryClient, user?._id]);

  useEffect(() => {
    if (!hasHydrated) return;

    const onPublicAuthPage = location.pathname === '/login' || location.pathname === '/register';
    if (onPublicAuthPage) {
      finishAuthCheck();
      return;
    }

    if (!accessToken) {
      finishAuthCheck();
      return;
    }

    if (user) {
      if (isAuthLoading) finishAuthCheck();
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        const res = await api.get('/users/me');
        if (cancelled) return;
        setProfile(res.data.user, res.data.tenant);
      } catch {
        if (cancelled) return;
        logout();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [accessToken, finishAuthCheck, hasHydrated, isAuthLoading, location.pathname, logout, setProfile, user]);

  return (
    <ChunkErrorBoundary>
    <TransitionRoutes>
      <Route path="/" element={<Public><LandingPage /></Public>} />
      <Route path="/pricing" element={<Public><PricingPage /></Public>} />
      <Route path="/login" element={<Public><Login /></Public>} />
      <Route path="/register" element={<Public><Register /></Public>} />
      <Route path="/upgrade" element={<Private><Upgrade /></Private>} />

      <Route path="/" element={<Private><TrialGate><Layout /></TrialGate></Private>}>
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="projects" element={<Projects />} />
        <Route path="projects/:id" element={<ProjectDetail />} />
        <Route path="sales-department/projects" element={<RoleGate roles={['admin']}><SalesProjects /></RoleGate>} />
        <Route path="sales-department/projects/:id" element={<RoleGate roles={['admin']}><SalesProjectDetail /></RoleGate>} />
        <Route path="stages" element={<Stages />} />
        <Route path="smeta" element={<Smeta />} />
        <Route path="floor-smeta" element={<FloorSmeta />} />
        <Route path="warehouse" element={<Warehouse />} />
        <Route path="materials" element={<Materials />} />
        <Route path="apartments" element={<Apartments />} />
        <Route path="sales-department/apartments" element={<SalesApartments />} />
        <Route path="clients" element={<Clients />} />
        <Route path="sales-department/clients" element={<SalesClients />} />
        <Route path="sales" element={<Sales />} />
        <Route path="sales/:id" element={<SaleDetail />} />
        <Route path="sales-department/sales" element={<DepartmentSales />} />
        <Route path="sales-department/sales/:id" element={<DepartmentSaleDetail />} />
        <Route path="promo-codes" element={<PromoCodes />} />
        <Route path="sales-department/dashboard" element={<SalesDashboard />} />
        <Route path="sales-department/promo-codes" element={<SalesPromoCodes />} />
        <Route path="workers" element={<Workers />} />
        <Route path="equipment" element={<Equipment />} />
        <Route path="finance" element={<Finance />} />
        <Route path="buxgalteriya" element={<BuxgalteriyaOverview />} />
        <Route path="invoices" element={<BuxgalteriyaInvoices />} />
        <Route path="payroll" element={<BuxgalteriyaPayroll />} />
        <Route path="cadence" element={<BuxgalteriyaCadence />} />
        <Route path="cashier" element={<Cashier />} />
        <Route path="debts" element={<Debts />} />
        <Route path="debt-ledger" element={<Debtledger />} />
        <Route path="exchange-rates" element={<ExchangeRates />} />
        <Route path="crm-tasks" element={<CrmTasks />} />
        <Route path="sales-department/crm-tasks" element={<SalesCrmTasks />} />
        <Route
          path="sales-department/contract-templates"
          element={<RoleGate roles={['admin', 'super_admin']}><ContractTemplates /></RoleGate>}
        />
        <Route path="reports" element={<Reports />} />
        <Route path="users" element={<Users />} />

        <Route path="usta/materials" element={<UstaMaterials />} />
        <Route path="usta/equipment" element={<UstaEquipment />} />
        <Route path="usta/transfer" element={<UstaTransfer />} />

        <Route path="ombor" element={<CustodyActions />} />
        <Route path="ombor/equipment" element={<OmborEquipment />} />
        <Route path="custody" element={<CustodyOperations />} />
        <Route path="custody/batch/:code" element={<CustodyBatch />} />

        <Route path="ustas" element={<ConstructionUstas />} />
        <Route path="usta-activity" element={<UstaActivity />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="settings" element={<Settings />} />
        <Route path="tenants" element={<Tenants />} />
        <Route path="super-admin" element={<SuperAdmin />} />
        <Route path="suppliers" element={<Suppliers />} />
        <Route path="purchases" element={<Purchases />} />
        <Route path="inventory" element={<InventoryPage />} />
        <Route path="warehouse-analytics" element={<WarehouseAnalytics />} />
        <Route path="profile" element={<Profile />} />
        <Route path="hrm/*" element={<HRM />} />
      </Route>

      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </TransitionRoutes>
    </ChunkErrorBoundary>
  );
}
