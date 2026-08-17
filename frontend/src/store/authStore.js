import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { setStoreGetter } from '../api';
import { STANDALONE, GROUPS } from '../config/navigation';

function firstAccessiblePath(role, modules) {
  const hasMod = (mod) => modules.includes(mod);
  const items = [...STANDALONE, ...GROUPS.flatMap((g) => g.children)];
  for (const item of items) {
    if (item.roles?.length && !item.roles.includes(role)) continue;
    if (item.module && !hasMod(item.module)) continue;
    const path = String(item.to || '');
    if (path === '/dashboard' || path.endsWith('/dashboard')) continue;
    return path;
  }
  return '/profile';
}

export const useAuthStore = create(
  persist(
    (set, get) => ({
      user: null,
      tenant: null,
      accessToken: null,
      refreshToken: null,
      isAuthenticated: false,
      isAuthLoading: true,
      hasHydrated: false,

      setSession: (accessToken, refreshToken) =>
        set({
          accessToken,
          refreshToken,
        }),

      setProfile: (user, tenant) =>
        set({
          user,
          tenant,
          isAuthenticated: true,
          isAuthLoading: false,
        }),

      setTokens: (accessToken, refreshToken) =>
        set({
          accessToken,
          refreshToken,
          isAuthenticated: Boolean(accessToken),
        }),

      finishAuthCheck: () =>
        set({
          hasHydrated: true,
          isAuthLoading: false,
          isAuthenticated: Boolean(get().accessToken && get().user),
        }),

      startAuthCheck: () =>
        set({
          hasHydrated: true,
          isAuthLoading: true,
          isAuthenticated: Boolean(get().accessToken),
        }),

      updateUser: (user) => set({ user }),
      updateTenant: (tenant) => set({ tenant }),

      logout: () =>
        set({
          user: null,
          tenant: null,
          accessToken: null,
          refreshToken: null,
          isAuthenticated: false,
          isAuthLoading: false,
        }),

      hasRole: (...roles) => roles.includes(get().user?.role),
      isAdmin: () => ['admin', 'super_admin'].includes(get().user?.role),
      hasModule: (mod) => {
        const sub = get().tenant?.subscription;
        if (!sub) return false;
        // Always honor the saved modules list — including enterprise
        // (admins can turn individual modules off per company).
        return Array.isArray(sub.modules) && sub.modules.includes(mod);
      },

      getDefaultHomePath: () => {
        const role = get().user?.role;
        if (role === 'usta') return '/usta/materials';

        const modules = get().tenant?.subscription?.modules || [];

        // Dashboards are admin-only. Others land on their first allowed page.
        if (['admin', 'super_admin'].includes(role)) {
          if (modules.includes('construction')) return '/dashboard';
          if (modules.includes('sales_department')) return '/sales-department/dashboard';
          if (modules.includes('crm')) return '/apartments';
          if (modules.includes('hrm')) return '/hrm/dashboard';
          if (modules.includes('warehouse')) return '/warehouse';
          if (role === 'super_admin') return '/super-admin';
          return '/profile';
        }

        return firstAccessiblePath(role, modules);
      },

      isTrialExpired: () => {
        const role = get().user?.role;
        if (role === 'super_admin') return false;
        const sub = get().tenant?.subscription;
        if (!sub) return false;
        if (sub.status === 'suspended' || sub.status === 'cancelled') return true;
        if (sub.plan === 'trial') return !!(sub.trialEndsAt && new Date(sub.trialEndsAt) < new Date());
        if (sub.plan !== 'trial' && sub.currentPeriodEnd) return new Date(sub.currentPeriodEnd) < new Date();
        return false;
      },

      trialDaysLeft: () => {
        const sub = get().tenant?.subscription;
        if (!sub?.trialEndsAt || sub.plan !== 'trial') return null;
        const ms = new Date(sub.trialEndsAt) - new Date();
        return Math.max(0, Math.ceil(ms / (1000 * 60 * 60 * 24)));
      },

      subscriptionDaysLeft: () => {
        const role = get().user?.role;
        if (role === 'super_admin') return null;
        const sub = get().tenant?.subscription;
        if (!sub) return null;
        if (sub.plan === 'trial') {
          if (!sub.trialEndsAt) return null;
          const ms = new Date(sub.trialEndsAt) - new Date();
          return Math.max(0, Math.ceil(ms / (1000 * 60 * 60 * 24)));
        }
        if (sub.currentPeriodEnd) {
          const ms = new Date(sub.currentPeriodEnd) - new Date();
          return Math.max(0, Math.ceil(ms / (1000 * 60 * 60 * 24)));
        }
        return null;
      },

      updateTenantSubscription: (subscription) =>
        set((s) => ({ tenant: s.tenant ? { ...s.tenant, subscription } : s.tenant })),
    }),
    {
      name: 'build-erp-auth',
      version: 2,
      partialize: (s) => ({
        accessToken: s.accessToken,
        refreshToken: s.refreshToken,
      }),
      migrate: (persistedState) => ({
        accessToken: persistedState?.accessToken || null,
        refreshToken: persistedState?.refreshToken || null,
      }),
      onRehydrateStorage: () => (state, error) => {
        setStoreGetter(() => useAuthStore);

        try {
          const store = useAuthStore.getState();
          if (error || !state) {
            store.finishAuthCheck();
            return;
          }
          if (store.accessToken) {
            store.startAuthCheck();
            return;
          }
          store.finishAuthCheck();
        } catch {
          useAuthStore.setState({ hasHydrated: true, isAuthLoading: false });
        }
      },
    }
  )
);

setStoreGetter(() => useAuthStore);

if (typeof window !== 'undefined') {
  window.setTimeout(() => {
    if (!useAuthStore.getState().hasHydrated) {
      useAuthStore.getState().finishAuthCheck();
    }
  }, 1500);
}
