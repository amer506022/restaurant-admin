import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const useAdminStore = create(
  persist(
    (set) => ({
      theme: 'dark',
      soundEnabled: true,
      activeTab: 'orders',
      setTheme: (theme) => set({ theme }),
      setSoundEnabled: (v) => set({ soundEnabled: v }),
      setActiveTab: (tab) => set({ activeTab: tab }),
    }),
    { name: 'admin-storage' }
  )
);