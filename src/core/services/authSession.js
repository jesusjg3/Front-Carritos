/**
 * Module-level holder so every network caller (fetch helpers, Echo) reads the
 * latest token without depending on React render timing.
 */
let currentAuthToken = null;
let unauthorizedHandler = null;

export const setAuthToken = (token) => {
  currentAuthToken = token || null;
};

export const getAuthToken = () => currentAuthToken;

export const setUnauthorizedHandler = (handler) => {
  unauthorizedHandler = typeof handler === "function" ? handler : null;
};

export const notifyUnauthorized = (revocationMessage) => {
  unauthorizedHandler?.(revocationMessage);
};
