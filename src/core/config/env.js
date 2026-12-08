/**
 * Metro only inlines EXPO_PUBLIC_* variables referenced statically, so the
 * caller passes the value in and this helper fails fast with a clear message.
 */
export function requireEnvValue(variableName, variableValue) {
  if (!variableValue) {
    throw new Error(
      `Falta la variable de entorno ${variableName}. Revisa tu archivo .env (ver .env.example).`,
    );
  }
  return variableValue;
}
