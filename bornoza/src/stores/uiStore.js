"use client";

import { create } from "zustand";

export const useUiStore = create((set) => ({
  drawerOpen: false,
  logoutConfirmOpen: false,
  wotdOpen: false,
  activeBannerDismissed: false,
  setDrawerOpen: (open) => set({ drawerOpen: Boolean(open) }),
  toggleDrawer: () => set((state) => ({ drawerOpen: !state.drawerOpen })),
  setLogoutConfirmOpen: (open) => set({ logoutConfirmOpen: Boolean(open) }),
  setWotdOpen: (open) => set({ wotdOpen: Boolean(open) }),
  dismissBanner: () => set({ activeBannerDismissed: true }),
}));
