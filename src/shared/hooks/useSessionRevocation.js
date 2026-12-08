import { useEffect, useRef } from "react";
import { createEcho } from "../../core/services/echo";
import {
  SESSION_REVOKED_CHANNEL_PREFIX,
  SESSION_REVOKED_EVENT,
} from "../../core/constants/auth";

/**
 * Single per-session socket that listens for the backend telling this very
 * user their access was revoked, so the logout does not wait for the next
 * HTTP call. Lives at the session owner (not a screen) and covers every role.
 */
export const useSessionRevocation = (userId, isAuthenticated, onRevoked) => {
  const onRevokedRef = useRef(onRevoked);
  onRevokedRef.current = onRevoked;

  useEffect(() => {
    if (!isAuthenticated || !userId) return undefined;

    const echoClient = createEcho();
    echoClient
      .private(`${SESSION_REVOKED_CHANNEL_PREFIX}${userId}`)
      .listen(SESSION_REVOKED_EVENT, (eventPayload) =>
        onRevokedRef.current(eventPayload.message),
      );

    return () => echoClient.disconnect();
  }, [userId, isAuthenticated]);
};
