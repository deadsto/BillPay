import AsyncStorage from '@react-native-async-storage/async-storage';

// Expo web uses browser storage. Native bundles resolve storage.native.ts.
export const getItem = (key: string) => AsyncStorage.getItem(key);
export const setItem = (key: string, value: string) => AsyncStorage.setItem(key, value);
export const removeItem = (key: string) => AsyncStorage.removeItem(key);
