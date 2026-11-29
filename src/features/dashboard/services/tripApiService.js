import { API_ROUTES } from "../../../Config/Routes";
import { authorizedJsonRequest } from "../../../core/services/authorizedFetch";
import { HTTP_METHODS } from "../../../core/constants/http";

/**
 * Servicio API desacoplado para las operaciones REST del ciclo de vida de viajes.
 * Cada función devuelve { ok, status, data }; el token y los encabezados los
 * gestiona authorizedFetch.
 */

const tripUrl = (tripId, action = "") =>
  `${API_ROUTES.TRIPS}/${tripId}${action ? `/${action}` : ""}`;

const postTripAction = (tripId, action, body) =>
  authorizedJsonRequest(tripUrl(tripId, action), {
    method: HTTP_METHODS.POST,
    body,
  });

/**
 * Recupera el viaje activo del usuario actual (si existe).
 */
export const fetchCurrentActiveTrip = () =>
  authorizedJsonRequest(`${API_ROUTES.TRIPS}/current`);

/**
 * Acepta una solicitud de viaje por parte de un conductor.
 */
export const acceptTripRequest = (tripRequestId) =>
  postTripAction(tripRequestId, "accept");

/**
 * Acepta un pasajero adicional en una ruta carpooling en curso.
 */
export const acceptPassengerRequest = (tripId, passengerId) =>
  postTripAction(tripId, "accept-passenger", { passenger_id: passengerId });

/**
 * Rechaza la solicitud de un pasajero para sumarse a la ruta.
 */
export const rejectPassengerRequest = (tripId, passengerId) =>
  postTripAction(tripId, `reject-passenger/${passengerId}`);

/**
 * Inicia el recorrido de un viaje una vez que el conductor está listo.
 */
export const startTripRoute = (tripId) => postTripAction(tripId, "start");

/**
 * Finaliza el viaje cuando todos los pasajeros han sido transportados.
 */
export const finishTripRoute = (tripId) => postTripAction(tripId, "finish");

/**
 * Marca a un pasajero como abordado en el vehículo.
 */
export const boardPassenger = (tripId, passengerId) =>
  postTripAction(tripId, `board/${passengerId}`);

/**
 * Marca a un pasajero como dejado en su parada de destino.
 */
export const dropOffPassenger = (tripId, passengerId) =>
  postTripAction(tripId, `dropoff/${passengerId}`);

/**
 * Cancela a un pasajero individual dentro del viaje.
 */
export const cancelPassengerTrip = (tripId, passengerId) =>
  postTripAction(tripId, `cancel-passenger/${passengerId}`);

/**
 * Solicita una nueva ruta de viaje para un pasajero.
 */
export const requestNewTrip = (tripPayload) =>
  authorizedJsonRequest(API_ROUTES.TRIPS_REQUEST, {
    method: HTTP_METHODS.POST,
    body: tripPayload,
  });

/**
 * Cancela un viaje completo (por parte del pasajero o del conductor).
 */
export const cancelTrip = (tripId, cancellationReason = null) =>
  authorizedJsonRequest(tripUrl(tripId, "cancel"), {
    method: HTTP_METHODS.DELETE,
    body: cancellationReason ? { reason: cancellationReason } : undefined,
  });
