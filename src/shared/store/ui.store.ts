import { create } from 'zustand';

export type ToastKind = 'success' | 'error' | 'info';

interface ToastState {
  toast: { id: number; kind: ToastKind; message: string } | null;
  showToast: (kind: ToastKind, message: string) => void;
  hideToast: () => void;
}

export const useUiStore = create<ToastState>((set) => ({
  toast: null,
  showToast: (kind, message) => set({ toast: { id: Date.now(), kind, message } }),
  hideToast: () => set({ toast: null }),
}));

/** Imperative helper for non-component code (repositories, mutation onError). */
export const toast = {
  success: (message: string) => useUiStore.getState().showToast('success', message),
  error: (message: string) => useUiStore.getState().showToast('error', message),
  info: (message: string) => useUiStore.getState().showToast('info', message),
};
