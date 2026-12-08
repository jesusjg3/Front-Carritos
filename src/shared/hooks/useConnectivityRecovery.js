import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import NetInfo from "@react-native-community/netinfo";

const ACTIVE_APP_STATE = "active";
const BACKGROUND_APP_STATE = "background";

/**
 * Socket events sent while the phone was offline or in background are lost,
 * so the caller re-reads the stored state when the network or the app comes back.
 */
export const useConnectivityRecovery = (onRecover, isEnabled) => {
  const onRecoverRef = useRef(onRecover);
  onRecoverRef.current = onRecover;

  useEffect(() => {
    if (!isEnabled) return undefined;
    let wasDisconnected = false;
    let previousAppState = AppState.currentState;

    const unsubscribeNetwork = NetInfo.addEventListener((networkState) => {
      if (networkState.isConnected === false) {
        wasDisconnected = true;
        return;
      }
      if (networkState.isConnected && wasDisconnected) {
        wasDisconnected = false;
        onRecoverRef.current();
      }
    });
    // Only a real return from background: inactive->active also fires for permission dialogs and the iOS control center.
    const appStateSubscription = AppState.addEventListener("change", (nextAppState) => {
      const isReturningFromBackground =
        previousAppState === BACKGROUND_APP_STATE && nextAppState === ACTIVE_APP_STATE;
      previousAppState = nextAppState;
      if (isReturningFromBackground) onRecoverRef.current();
    });

    return () => {
      unsubscribeNetwork();
      appStateSubscription.remove();
    };
  }, [isEnabled]);
};
