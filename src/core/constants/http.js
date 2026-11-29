export const HTTP_STATUS = Object.freeze({
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  TOO_MANY_REQUESTS: 429,
});

export const HTTP_METHODS = Object.freeze({
  GET: "GET",
  POST: "POST",
  DELETE: "DELETE",
});

export const JSON_CONTENT_TYPE = "application/json";

export const REQUEST_TIMEOUT_MS = 15 * 1000;

export const REQUEST_TIMEOUT_MESSAGE =
  "El servidor tardó demasiado en responder. Inténtalo de nuevo.";
export const UNKNOWN_ERROR_MESSAGE = "Desconocido";
export const CONNECTION_ERROR_MESSAGE = "Error de conexión con el servidor.";
