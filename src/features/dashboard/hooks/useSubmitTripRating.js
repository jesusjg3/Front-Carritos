import { useState } from "react";
import { API_ROUTES } from "../../../Config/Routes";
import { useAppContext } from "../../../shared/contexts/AppContext";
import {
  authorizedJsonRequest,
  getApiErrorMessage,
} from "../../../core/services/authorizedFetch";
import { HTTP_METHODS } from "../../../core/constants/http";

/**
 * Envío de calificación compartido por los modales de conductor y pasajero.
 * El modal siempre se cierra al terminar, con éxito o error.
 */
export function useSubmitTripRating({ onDismiss, onRateSuccess, logContext }) {
  const { showAlert } = useAppContext();
  const [loading, setLoading] = useState(false);

  const submitRating = async (trip, score, comment) => {
    setLoading(true);
    try {
      const { ok: isSuccessful, data } = await authorizedJsonRequest(
        `${API_ROUTES.TRIPS}/${trip.id}/rate`,
        { method: HTTP_METHODS.POST, body: { score, comment } },
      );

      if (isSuccessful) {
        showAlert("Calificación Enviada", "¡Gracias por tus comentarios!", "success");
        onRateSuccess?.();
      } else {
        showAlert(
          "Error",
          `Error al enviar calificación: ${getApiErrorMessage(data)}`,
          "error",
        );
      }
    } catch (requestError) {
      console.error(logContext, requestError);
      showAlert(
        "Error de Conexión",
        "No se pudo enviar la calificación por problemas de conexión.",
        "error",
      );
    } finally {
      setLoading(false);
      onDismiss?.();
    }
  };

  return { loading, submitRating };
}
