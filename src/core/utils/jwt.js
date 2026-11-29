const BASE64_URL_REPLACEMENTS = [
  [/-/g, "+"],
  [/_/g, "/"],
];
const JWT_PAYLOAD_SEGMENT_INDEX = 1;

/**
 * Returns the JWT `exp` claim (seconds since epoch) or null when the token is
 * malformed. Decoded without a library because the signature is verified by
 * the backend, never by the client.
 */
export function getJwtExpirationSeconds(jwtToken) {
  try {
    const payloadSegment = jwtToken.split(".")[JWT_PAYLOAD_SEGMENT_INDEX];
    const base64Payload = BASE64_URL_REPLACEMENTS.reduce(
      (text, [pattern, replacement]) => text.replace(pattern, replacement),
      payloadSegment,
    );
    const paddedPayload = base64Payload.padEnd(
      Math.ceil(base64Payload.length / 4) * 4,
      "=",
    );
    return JSON.parse(atob(paddedPayload)).exp ?? null;
  } catch (decodeError) {
    console.error("No se pudo leer la expiración del token:", decodeError);
    return null;
  }
}
