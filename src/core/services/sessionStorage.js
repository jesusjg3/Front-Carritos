import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { STORAGE_KEYS } from "../constants/auth";

// expo-secure-store has no web implementation (its native module is missing there), so the browser
// build keeps the token in AsyncStorage, which maps to localStorage. The web build is for development only.
const isSecureStoreAvailable = Platform.OS !== "web";

const tokenStore = {
  read: () =>
    isSecureStoreAvailable
      ? SecureStore.getItemAsync(STORAGE_KEYS.AUTH_TOKEN)
      : AsyncStorage.getItem(STORAGE_KEYS.AUTH_TOKEN),
  write: (token) =>
    isSecureStoreAvailable
      ? SecureStore.setItemAsync(STORAGE_KEYS.AUTH_TOKEN, token)
      : AsyncStorage.setItem(STORAGE_KEYS.AUTH_TOKEN, token),
  remove: () =>
    isSecureStoreAvailable
      ? SecureStore.deleteItemAsync(STORAGE_KEYS.AUTH_TOKEN)
      : AsyncStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN),
};

/**
 * On native the token lives in the OS keystore; profile data stays in AsyncStorage without
 * the token so a plain-text backup never contains a usable credential.
 */
export async function saveStoredSession(token, userData) {
  const { token: ignoredToken, ...userWithoutToken } = userData;
  await tokenStore.write(token);
  await AsyncStorage.setItem(
    STORAGE_KEYS.USER_DATA,
    JSON.stringify(userWithoutToken),
  );
}

export async function clearStoredSession() {
  await tokenStore.remove();
  await AsyncStorage.multiRemove([
    STORAGE_KEYS.AUTH_TOKEN,
    STORAGE_KEYS.USER_DATA,
    STORAGE_KEYS.DISCONNECT_APPROVED,
  ]);
}

/**
 * One-time migration: older versions kept the token in AsyncStorage (and
 * duplicated inside userData). Moves it to SecureStore and removes the copies.
 */
async function migrateLegacyToken(parsedUser) {
  const legacyToken =
    (await AsyncStorage.getItem(STORAGE_KEYS.AUTH_TOKEN)) || parsedUser?.token;
  if (!legacyToken) return null;

  // On web the token already lives in AsyncStorage: nothing to move and nothing to delete.
  if (isSecureStoreAvailable) {
    await tokenStore.write(legacyToken);
    await AsyncStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN);
  }
  return legacyToken;
}

export async function loadStoredSession() {
  const savedUserJson = await AsyncStorage.getItem(STORAGE_KEYS.USER_DATA);
  if (!savedUserJson) return null;

  const { token: legacyUserToken, ...parsedUser } = JSON.parse(savedUserJson);
  const secureToken = await tokenStore.read();
  const token =
    secureToken ||
    (await migrateLegacyToken({ token: legacyUserToken }));
  if (!token) return null;

  if (legacyUserToken) {
    await AsyncStorage.setItem(STORAGE_KEYS.USER_DATA, JSON.stringify(parsedUser));
  }
  return { token, user: parsedUser };
}
