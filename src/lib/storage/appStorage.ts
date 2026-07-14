import AsyncStorage from '@react-native-async-storage/async-storage';
import type { StateStorage } from 'zustand/middleware';

/**
 * Key-value storage behind a single adapter so the backing engine can change
 * without touching consumers. Currently AsyncStorage (Expo Go compatible);
 * swaps to MMKV when we move to dev-client builds — only this file changes.
 */
export const appStorage: StateStorage = {
  getItem: (name) => AsyncStorage.getItem(name),
  setItem: (name, value) => AsyncStorage.setItem(name, value),
  removeItem: (name) => AsyncStorage.removeItem(name),
};
