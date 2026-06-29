import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const useUIStore = create(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      mobileSidebarOpen: false,
      toggleSidebar:       () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      toggleMobileSidebar: () => set((s) => ({ mobileSidebarOpen: !s.mobileSidebarOpen })),
      closeMobileSidebar:  () => set({ mobileSidebarOpen: false }),
    }),
    {
      name: 'build-erp-ui',
      partialize: (s) => ({ sidebarCollapsed: s.sidebarCollapsed }),
    }
  )
);

export const useSalesAptFilterStore = create(
  persist(
    (set) => ({
      selectedCategory: '__all__',
      selectedProject: '',
      setSelectedCategory: (v) => set({ selectedCategory: v, selectedProject: '' }),
      setSelectedProject:  (v) => set({ selectedProject: v }),
    }),
    {
      name: 'sales-apt-filter',
      storage: {
        getItem: (name) => {
          const val = sessionStorage.getItem(name);
          return val ? JSON.parse(val) : null;
        },
        setItem: (name, value) => sessionStorage.setItem(name, JSON.stringify(value)),
        removeItem: (name) => sessionStorage.removeItem(name),
      },
    }
  )
);
