import React, { createContext, useContext } from "react";
import { useAppContext } from "../../../shared/contexts/AppContext";
import { useDriverDisconnect } from "../hooks/useDriverDisconnect";
import { USER_ROLES } from "../constants/dashboardConstants";

const DriverDisconnectContext = createContext(null);

/**
 * One instance of the disconnect flow shared by the home and profile tabs,
 * so there is a single driver.{id} subscription and a single source of truth.
 */
export function DriverDisconnectProvider({ children }) {
  const { user, token, showAlert } = useAppContext();
  const disconnectState = useDriverDisconnect({
    user,
    isAuthenticated: Boolean(token),
    isConductor: user?.role === USER_ROLES.CONDUCTOR,
    showAlert,
  });

  return (
    <DriverDisconnectContext.Provider value={disconnectState}>
      {children}
    </DriverDisconnectContext.Provider>
  );
}

export const useDriverDisconnectContext = () => useContext(DriverDisconnectContext);
