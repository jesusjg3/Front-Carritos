export const STORAGE_KEYS = Object.freeze({
  AUTH_TOKEN: "authToken",
  USER_DATA: "userData",
  DARK_THEME: "isDarkTheme",
  DISCONNECT_APPROVED: "driverDisconnectApproved",
});

// Backend JWT lives 60 minutes: renew well before expiry because
// /refresh only works while the current token is still valid.
export const TOKEN_REFRESH = Object.freeze({
  CHECK_INTERVAL_MS: 60 * 1000,
  REFRESH_THRESHOLD_SECONDS: 10 * 60,
});

export const SESSION_EXPIRED_TITLE = "Sesión expirada";
export const SESSION_EXPIRED_MESSAGE =
  "Tu sesión ha caducado. Inicia sesión nuevamente.";

// Mirror of the backend access-revocation contract (HTTP 403 body and
// SessionRevoked broadcast payload both carry one of these codes).
export const REVOCATION_CODES = Object.freeze({
  ACCOUNT_INACTIVE: "ACCOUNT_INACTIVE",
  ASSIGNMENT_INACTIVE: "ASSIGNMENT_INACTIVE",
});

export const SESSION_REVOKED_TITLE = "Acceso revocado";

export const SESSION_REVOKED_CHANNEL_PREFIX = "user.";
export const SESSION_REVOKED_EVENT = ".SessionRevoked";
