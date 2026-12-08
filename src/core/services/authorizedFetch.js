import { getAuthToken, notifyUnauthorized } from "./authSession";
import { REVOCATION_CODES } from "../constants/auth";
import {
  HTTP_STATUS,
  HTTP_METHODS,
  JSON_CONTENT_TYPE,
  REQUEST_TIMEOUT_MS,
  REQUEST_TIMEOUT_MESSAGE,
  UNKNOWN_ERROR_MESSAGE,
} from "../constants/http";

const ABORT_ERROR_NAME = "AbortError";

// A deactivated account or assignment answers 403 with a revocation code; a
// plain 403 (e.g. wrong role) must not close the session.
async function reactToSessionLoss(response) {
  if (response.status === HTTP_STATUS.UNAUTHORIZED) {
    notifyUnauthorized();
    return;
  }
  if (response.status !== HTTP_STATUS.FORBIDDEN) return;
  const payload = await parseJsonBody(response.clone());
  if (Object.values(REVOCATION_CODES).includes(payload?.code)) {
    notifyUnauthorized(getApiErrorMessage(payload));
  }
}

/**
 * fetch with the current bearer token, JSON headers, a timeout and a global
 * reaction to 401 (session cleanup). Accept: application/json is mandatory so
 * Laravel answers 401 instead of redirecting to /login. `authToken` overrides
 * the current token for cleanup calls that run after logout.
 */
export async function authorizedFetch(url, { authToken, ...options } = {}) {
  const abortController = new AbortController();
  const timeoutIdentifier = setTimeout(
    () => abortController.abort(),
    REQUEST_TIMEOUT_MS,
  );

  try {
    const response = await fetch(url, {
      ...options,
      signal: abortController.signal,
      headers: {
        Accept: JSON_CONTENT_TYPE,
        ...(options.body ? { "Content-Type": JSON_CONTENT_TYPE } : {}),
        ...options.headers,
        Authorization: `Bearer ${authToken ?? getAuthToken()}`,
      },
    });
    await reactToSessionLoss(response);
    return response;
  } catch (requestError) {
    if (requestError.name === ABORT_ERROR_NAME) {
      throw new Error(REQUEST_TIMEOUT_MESSAGE);
    }
    throw requestError;
  } finally {
    clearTimeout(timeoutIdentifier);
  }
}

/**
 * Reads the body defensively: error responses may be HTML or empty, and a
 * parse failure must not hide the HTTP status from the caller.
 */
export async function parseJsonBody(response) {
  const rawBody = await response.text();
  if (!rawBody) return null;
  try {
    return JSON.parse(rawBody);
  } catch (parseError) {
    console.error(
      `Respuesta no JSON (HTTP ${response.status}) de ${response.url}:`,
      parseError,
    );
    return null;
  }
}

/**
 * Returns { ok, status, data } so call sites can branch on status without
 * repeating the fetch + parse boilerplate.
 */
export async function authorizedJsonRequest(
  url,
  { method = HTTP_METHODS.GET, body } = {},
) {
  const response = await authorizedFetch(url, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await parseJsonBody(response);
  return { ok: response.ok, status: response.status, data };
}

/**
 * Single reader for the backend error shapes: { error }, { message } or
 * Laravel validation { errors: { field: [..] } }.
 */
export function getApiErrorMessage(payload, fallbackMessage = UNKNOWN_ERROR_MESSAGE) {
  if (!payload) return fallbackMessage;
  if (typeof payload.error === "string") return payload.error;
  // Laravel's "message" only carries the first validation error plus "(and N more errors)".
  const validationMessages = payload.errors
    ? [...new Set(Object.values(payload.errors).flat().filter((message) => typeof message === "string"))]
    : [];
  if (validationMessages.length > 0) return validationMessages.join("\n");
  if (typeof payload.message === "string") return payload.message;
  return fallbackMessage;
}
