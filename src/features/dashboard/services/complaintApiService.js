import { API_ROUTES } from "../../../Config/Routes";
import { authorizedJsonRequest } from "../../../core/services/authorizedFetch";
import { HTTP_METHODS } from "../../../core/constants/http";

/**
 * Registra una queja; tripId es opcional (las quejas generales no lo llevan).
 */
export const submitComplaint = ({ tripId, subject, description }) =>
  authorizedJsonRequest(API_ROUTES.COMPLAINTS, {
    method: HTTP_METHODS.POST,
    body: { ...(tripId ? { trip_id: tripId } : {}), subject, description },
  });
