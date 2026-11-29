import { useState, useEffect, useCallback } from "react";
import { Alert } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { API_ROUTES } from "../../../Config/Routes";
import { createEcho } from "../../../core/services/echo";
import {
  authorizedJsonRequest,
  getApiErrorMessage,
} from "../../../core/services/authorizedFetch";
import { HTTP_METHODS } from "../../../core/constants/http";
import { STORAGE_KEYS } from "../../../core/constants/auth";
import {
  DISCONNECT_SOCKET_EVENTS,
  DISCONNECT_TEXTS,
} from "../constants/dashboardConstants";

const PERSISTED_FLAG_TRUE = "true";

/**
 * Gestiona el ciclo de solicitud de desconexión del conductor y su estado
 * en línea. La aprobación se persiste para que reiniciar la app no vuelva
 * a poner al conductor en línea.
 */
export function useDriverDisconnect({ user, isAuthenticated, isConductor, showAlert }) {
  const [isOnline, setIsOnline] = useState(false);
  const [disconnectModalVisible, setDisconnectModalVisible] = useState(false);
  const [isWaitingDisconnect, setIsWaitingDisconnect] = useState(false);

  useEffect(() => {
    if (!isConductor) {
      setIsOnline(false);
      return;
    }
    AsyncStorage.getItem(STORAGE_KEYS.DISCONNECT_APPROVED)
      .then((approvedFlag) => setIsOnline(approvedFlag !== PERSISTED_FLAG_TRUE))
      .catch((storageError) => {
        console.error("No se pudo leer el estado de desconexión guardado:", storageError);
        setIsOnline(true);
      });
  }, [isConductor]);

  useEffect(() => {
    if (!isConductor || !isAuthenticated || !user?.id) return undefined;

    const echoInstance = createEcho();
    const driverChannel = echoInstance.private(`driver.${user.id}`);

    driverChannel.listen(DISCONNECT_SOCKET_EVENTS.APPROVED, () => {
      setIsWaitingDisconnect(false);
      setIsOnline(false);
      AsyncStorage.setItem(STORAGE_KEYS.DISCONNECT_APPROVED, PERSISTED_FLAG_TRUE).catch(
        (storageError) =>
          console.error("No se pudo guardar la desconexión aprobada:", storageError),
      );
      showAlert(
        DISCONNECT_TEXTS.APPROVED_TITLE,
        DISCONNECT_TEXTS.APPROVED_MESSAGE,
        "success",
      );
    });

    driverChannel.listen(DISCONNECT_SOCKET_EVENTS.REJECTED, () => {
      setIsWaitingDisconnect(false);
      // Alerta nativa de respaldo por si el contenedor de alerta personalizada está oculto
      Alert.alert(DISCONNECT_TEXTS.REJECTED_TITLE, DISCONNECT_TEXTS.REJECTED_MESSAGE);
      showAlert(
        DISCONNECT_TEXTS.REJECTED_TITLE,
        DISCONNECT_TEXTS.REJECTED_MESSAGE,
        "error",
      );
    });

    return () => {
      echoInstance.leave(`driver.${user.id}`);
      echoInstance.disconnect();
    };
  }, [isConductor, isAuthenticated, user?.id]);

  /**
   * Envía la solicitud de desconexión del conductor al backend y activa el estado de espera.
   */
  const handleRequestDisconnect = useCallback(
    async (disconnectReason) => {
      setDisconnectModalVisible(false);
      setIsWaitingDisconnect(true);

      try {
        const { ok: isSuccessful, data: responsePayload } =
          await authorizedJsonRequest(API_ROUTES.REQUEST_DISCONNECT, {
            method: HTTP_METHODS.POST,
            body: { reason: disconnectReason },
          });
        if (!isSuccessful) {
          setIsWaitingDisconnect(false);
          showAlert(
            "Error",
            getApiErrorMessage(responsePayload, DISCONNECT_TEXTS.DEFAULT_ERROR),
            "error",
          );
        }
      } catch (requestError) {
        setIsWaitingDisconnect(false);
        console.error("Error de red al solicitar desconexión del conductor:", requestError);
        showAlert("Error", DISCONNECT_TEXTS.CONNECTION_ERROR, "error");
      }
    },
    [showAlert],
  );

  // The backend request stays pending; this only stops the local wait so the driver is not trapped on the waiting screen.
  const handleCancelWaiting = useCallback(() => setIsWaitingDisconnect(false), []);

  return {
    isOnline,
    disconnectModalVisible,
    setDisconnectModalVisible,
    isWaitingDisconnect,
    handleRequestDisconnect,
    handleCancelWaiting,
  };
}
