import { useState, useEffect, useRef, useCallback } from "react";
import { createEcho } from "../../core/services/echo";
import { getApiErrorMessage } from "../../core/services/authorizedFetch";
import { useAppContext } from "../contexts/AppContext";
import { DRIVER_REQUEST_DISPLAY_MS } from "../../core/constants/timing";
import { HTTP_STATUS, CONNECTION_ERROR_MESSAGE } from "../../core/constants/http";
import {
  TRIP_STATE_IDS,
  PASSENGER_STATUS,
  NEW_TRIP_REQUEST_EVENT,
  TRIP_EXPIRED_EVENT,
  TRIP_REQUEST_RETRIED_EVENT,
  TRIP_EXPIRED_ALERT_TITLE,
} from "../../features/dashboard/constants/dashboardConstants";
import {
  fetchCurrentActiveTrip,
  acceptTripRequest,
  acceptPassengerRequest,
  rejectPassengerRequest,
  startTripRoute,
  finishTripRoute,
  boardPassenger,
  dropOffPassenger,
  cancelPassengerTrip,
  requestNewTrip,
  cancelTrip as cancelTripRequest,
} from "../../features/dashboard/services/tripApiService";
import {
  appendUniqueJoinRequest,
  setPassengerStatus,
  withoutRequest,
  buildQueuedRideRequest,
  normalizeTripData,
  resolveOriginAddress,
  buildTripCreationPayload,
} from "./tripLifecycleHelpers";
import { useConnectivityRecovery } from "./useConnectivityRecovery";

export const useTripLifecycle = (user, token, isOnline, isPasajero) => {
  const { showAlert } = useAppContext();
  // Keyed on presence, not value: a refreshed token must not tear down the
  // sockets (Echo reads the current token lazily on every channel auth).
  const isAuthenticated = Boolean(token);
  const [requestQueue, setRequestQueue] = useState([]);
  const [echoInstance, setEchoInstance] = useState(null);
  const [isSearching, setIsSearching] = useState(false);
  const [activeTrip, setActiveTrip] = useState(null);
  const [isActionInFlight, setIsActionInFlight] = useState(false);
  const activeTripIdRef = useRef(null);
  const actionInFlightRef = useRef(false);
  // Bumped on every local trip change; a server read started before a bump is stale and is discarded.
  const tripStateVersionRef = useRef(0);
  const rejectPassengerRef = useRef(null);

  useEffect(() => {
    activeTripIdRef.current = activeTrip?.id;
  }, [activeTrip?.id]);

  const [lastRequestParams, setLastRequestParams] = useState(null);
  const lastRequestParamsRef = useRef(null);

  useEffect(() => {
    lastRequestParamsRef.current = lastRequestParams;
  }, [lastRequestParams]);

  const [requestAttempt, setRequestAttempt] = useState(0);
  const [tripToRate, setTripToRate] = useState(null);
  const [incomingRequests, setIncomingRequests] = useState([]);
  const incomingRequest = incomingRequests[0] || null;
  const requestTimersRef = useRef(new Map());

  const resetTripState = () => {
    setActiveTrip(null);
    setIsSearching(false);
    setRequestAttempt(0);
    setLastRequestParams(null);
  };

  /**
   * Double taps and socket races must not fire the same mutation twice, so
   * only one trip action runs at a time. Skipped calls resolve to false.
   */
  const runExclusive = async (tripAction) => {
    if (actionInFlightRef.current) return false;
    actionInFlightRef.current = true;
    tripStateVersionRef.current += 1;
    setIsActionInFlight(true);
    try {
      return await tripAction();
    } finally {
      actionInFlightRef.current = false;
      setIsActionInFlight(false);
    }
  };

  const reportActionFailure = (title, responsePayload, prefix) =>
    showAlert(title, `${prefix}: ${getApiErrorMessage(responsePayload)}`, "error");

  const reportConnectionFailure = (logContext, connectionError) => {
    console.error(logContext, connectionError);
    showAlert("Error de Conexión", CONNECTION_ERROR_MESSAGE, "error");
  };

  /**
   * Reads the trip stored on the server. On load it restores the screen; on reconnect or foreground the
   * passenger may have missed the accept/start/expiry events, so a missing trip also clears the search.
   */
  const recoverCurrentTrip = async (shouldClearWhenNone) => {
    // A request in flight would be wiped by a "no trip yet" answer and lose its retry data.
    if (!user || !isAuthenticated || actionInFlightRef.current) return;
    const versionBeforeRead = tripStateVersionRef.current;
    try {
      const { ok: isSuccessful, data: currentTripData } = await fetchCurrentActiveTrip();
      // An action or socket event changed the trip while this read was in flight; its state is newer.
      if (!isSuccessful || versionBeforeRead !== tripStateVersionRef.current) return;

      const recoveredTrip = currentTripData?.trip;
      if (!recoveredTrip) {
        if (shouldClearWhenNone) resetTripState();
        return;
      }
      setActiveTrip(normalizeTripData(recoveredTrip));
      setIsSearching(isPasajero && recoveredTrip.state_id === TRIP_STATE_IDS.REQUESTED);
    } catch (recoveryError) {
      console.error("Error recovering current trip:", recoveryError);
    }
  };

  useEffect(() => {
    tripStateVersionRef.current += 1;
  }, [activeTrip, isSearching]);

  useEffect(() => {
    recoverCurrentTrip(false);
  }, [user?.id, isAuthenticated, isPasajero]);

  /**
   * Offers received before a disconnection may already be taken by another driver, so a driver drops them
   * instead of showing an assigned trip as available; the passenger may have missed accept/start/expiry.
   */
  const recoverAfterReconnection = () => {
    if (!isPasajero) {
      clearRequestTimers();
      setRequestQueue([]);
    }
    recoverCurrentTrip(true);
  };

  useConnectivityRecovery(recoverAfterReconnection, Boolean(user?.id && isAuthenticated));

  const handleNewTripRequest = (eventPayload) => {
    const requestId = eventPayload.id;
    setRequestQueue((previousQueue) =>
      requestId && previousQueue.some((candidate) => candidate.id === requestId)
        ? previousQueue
        : [...previousQueue, buildQueuedRideRequest(eventPayload)],
    );

    if (requestId && !requestTimersRef.current.has(requestId)) {
      const timerIdentifier = setTimeout(() => {
        setRequestQueue((previousQueue) => withoutRequest(previousQueue, requestId));
        requestTimersRef.current.delete(requestId);
      }, DRIVER_REQUEST_DISPLAY_MS);
      requestTimersRef.current.set(requestId, timerIdentifier);
    }
  };

  const subscribeDriversBroadcast = (echoClient) => {
    echoClient
      .private("drivers")
      .listen(".TripTaken", (eventPayload) =>
        setRequestQueue((previousQueue) => withoutRequest(previousQueue, eventPayload.id)),
      )
      .listen(".TripCancelled", (eventPayload) => {
        setRequestQueue((previousQueue) => withoutRequest(previousQueue, eventPayload.id));
        // Side effects stay out of state updaters: React forbids updating another component from inside one.
        if (activeTripIdRef.current !== eventPayload.id) return;
        setActiveTrip(null);
        setIsSearching(false);
        showAlert("Viaje Cancelado", "El viaje ha sido cancelado.", "warning");
      });
  };

  const showDestinationReached = (eventPayload) =>
    showAlert("¡Destino alcanzado!", "¡Has llegado a tu destino!", "success", {
      onConfirm: () => setTripToRate(eventPayload.trip),
    });

  // A cancel can arrive while the passenger is still searching (no activeTrip
  // yet), so the id of the pending request is the fallback to match against.
  const isEventForTrackedTrip = (eventPayload) => {
    const trackedTripId =
      activeTripIdRef.current ?? lastRequestParamsRef.current?.tripId;
    if (!trackedTripId) return false;
    const incomingTripId = eventPayload.trip?.id || eventPayload.id;
    return !incomingTripId || trackedTripId === incomingTripId;
  };

  const handleTripUpdate = (eventPayload, statusMessage) => {
    setIsSearching(false);
    setActiveTrip(() => normalizeTripData(eventPayload.trip));
    if (statusMessage === "TripAccepted") {
      showAlert("¡Conductor en camino!", "¡Tu conductor va en camino!", "success");
    }
    if (statusMessage === "TripStarted") {
      showAlert("Viaje Iniciado", "¡Tu viaje está en curso!", "info");
    }
  };

  const handleDriverCancelledOwnTrip = (eventPayload) => {
    if (!isEventForTrackedTrip(eventPayload)) return;
    resetTripState();
    setTripToRate(null);
    const cancelReasonText =
      eventPayload.reason ||
      eventPayload.trip?.cancel_reason ||
      "El viaje ha sido cancelado por el conductor.";
    showAlert("Viaje Cancelado", cancelReasonText, "info");
  };

  const handleTripExpired = (eventPayload) => {
    // A passenger has one live request and retries recreate it under a new id,
    // so the expired id cannot be matched reliably against the tracked one.
    resetTripState();
    showAlert(TRIP_EXPIRED_ALERT_TITLE, eventPayload.message, "info");
  };

  // The server re-sent the unanswered request as a new trip: follow its id and show the real attempt number.
  const handleTripRequestRetried = (eventPayload) => {
    setRequestAttempt(eventPayload.attempt);
    setLastRequestParams((previousParams) =>
      previousParams ? { ...previousParams, tripId: eventPayload.trip_id } : previousParams,
    );
  };

  const handleDriverDroppedRequest = (eventPayload) => {
    setActiveTrip(null);
    setTripToRate(null);

    if (eventPayload.reason === "auto_retry" && lastRequestParamsRef.current) {
      // Auto-retry silencioso. A re-request starts a new server-side chain, so the counter starts again too.
      const { ubicacion, destinoSeleccionado, distance, passengersCount, customOriginName } =
        lastRequestParamsRef.current;
      setRequestAttempt(0);
      requestTrip(ubicacion, destinoSeleccionado, distance, passengersCount, customOriginName);
      return;
    }
    setIsSearching(false);
    setRequestAttempt(0);
    // The passenger was never accepted, so a rejected join request must not be reported as a driver
    // cancellation. This branch is only reached when the screen lost the data needed to re-request.
    if (eventPayload.reason === "auto_retry") {
      showAlert("Sin conductor disponible", "No encontramos un conductor para tu solicitud. Intenta de nuevo.", "info");
      return;
    }
    showAlert("Viaje Cancelado", "El conductor ha cancelado tu solicitud.", "info");
  };

  const subscribePassengerChannel = (echoClient) => {
    echoClient
      .private(`passenger.${user.id}`)
      .listen(".TripAccepted", (eventPayload) => handleTripUpdate(eventPayload, "TripAccepted"))
      .listen(".TripStarted", (eventPayload) => handleTripUpdate(eventPayload, "TripStarted"))
      .listen(".TripLocationUpdated", (eventPayload) =>
        setActiveTrip((previousActiveTrip) => normalizeTripData(previousActiveTrip, eventPayload)),
      )
      .listen(".TripCancelled", handleDriverCancelledOwnTrip)
      .listen(".PassengerCancelledTrip", handleDriverDroppedRequest)
      .listen(TRIP_EXPIRED_EVENT, handleTripExpired)
      .listen(TRIP_REQUEST_RETRIED_EVENT, handleTripRequestRetried)
      .listen(".PassengerBoarded", (eventPayload) =>
        setActiveTrip((previousActiveTrip) =>
          setPassengerStatus(previousActiveTrip, eventPayload.passenger_id, PASSENGER_STATUS.BOARDED),
        ),
      )
      .listen(".PassengerDroppedOff", (eventPayload) => {
        resetTripState();
        showDestinationReached(eventPayload);
      })
      .listen(".TripFinished", (eventPayload) => {
        if (!isEventForTrackedTrip(eventPayload)) return;
        resetTripState();
        showDestinationReached(eventPayload);
      });
  };

  const subscribeDriverChannel = (echoClient) => {
    const updatePassenger = (eventPayload, status) =>
      setActiveTrip((previousActiveTrip) =>
        setPassengerStatus(previousActiveTrip, eventPayload.passenger_id, status),
      );

    echoClient
      .private(`driver.${user.id}`)
      .listen(NEW_TRIP_REQUEST_EVENT, handleNewTripRequest)
      .listen(".PassengerJoinRequested", (eventPayload) =>
        setIncomingRequests((previousRequests) =>
          appendUniqueJoinRequest(previousRequests, eventPayload),
        ),
      )
      .listen(".PassengerCancelledTrip", (eventPayload) =>
        updatePassenger(eventPayload, PASSENGER_STATUS.CANCELLED),
      )
      .listen(".PassengerBoarded", (eventPayload) =>
        updatePassenger(eventPayload, PASSENGER_STATUS.BOARDED),
      )
      .listen(".PassengerDroppedOff", (eventPayload) =>
        updatePassenger(eventPayload, PASSENGER_STATUS.DROPPED_OFF),
      );
  };

  const clearRequestTimers = () => {
    requestTimersRef.current.forEach((timerIdentifier) => clearTimeout(timerIdentifier));
    requestTimersRef.current.clear();
  };

  // 1. Conexión Websocket Global (Echo) - NO DEPENDE DE activeTrip.id
  useEffect(() => {
    // Los conductores reciben solicitudes globales solo cuando están en línea.
    // El pasajero debe mantener Echo conectado aunque isOnline sea falso para
    // poder recibir la aceptación en su canal privado.
    if (!isAuthenticated || !(isPasajero || isOnline)) {
      clearRequestTimers();
      return undefined;
    }

    const echoClient = createEcho();
    setEchoInstance(echoClient);

    if (!isPasajero) subscribeDriversBroadcast(echoClient);
    if (user?.id && isPasajero) subscribePassengerChannel(echoClient);
    if (user?.id && !isPasajero) subscribeDriverChannel(echoClient);

    return () => {
      echoClient.disconnect();
      setEchoInstance(null);
      clearRequestTimers();
      // Pending offers belong to the online session that received them.
      setRequestQueue([]);
    };
  }, [isAuthenticated, isOnline, user?.id, isPasajero]);

  // 2. Suscripciones Dinámicas para un Viaje Activo (Ubicación en Tiempo Real)
  useEffect(() => {
    if (!echoInstance || !activeTrip?.id) return;

    const tripChannelName = `trip.${activeTrip.id}`;
    const dynamicTripChannel = echoInstance.private(tripChannelName);

    const isDriverOfThisTrip =
      activeTrip.driver_id === user?.id ||
      activeTrip.driver?.id === user?.id;

    if (!isDriverOfThisTrip) {
      dynamicTripChannel.listen(".TripLocationUpdated", (eventPayload) => {
        setActiveTrip((previousActiveTrip) =>
          normalizeTripData(previousActiveTrip, eventPayload),
        );
      });
    }

    return () => {
      echoInstance.leave(tripChannelName);
    };
  }, [echoInstance, activeTrip?.id, isPasajero]);

  // --- ACCIONES DE API DESACOPLADAS ---

  const handleAcceptRequest = (currentRequest) =>
    runExclusive(async () => {
      if (!currentRequest) return false;
      try {
        const { ok: isSuccessful, status: httpStatus, data: responsePayload } =
          await acceptTripRequest(currentRequest.id);

        if (isSuccessful) {
          setActiveTrip(responsePayload);
        } else if (httpStatus === HTTP_STATUS.CONFLICT) {
          showAlert("Viaje No Disponible", "Este viaje ya fue tomado por otro conductor.", "error");
        } else {
          reportActionFailure("Error", responsePayload, "Error al aceptar el viaje");
        }
        setRequestQueue((previousQueue) => withoutRequest(previousQueue, currentRequest.id));
        return isSuccessful;
      } catch (connectionError) {
        reportConnectionFailure("Error al aceptar viaje:", connectionError);
        return false;
      }
    });

  const dismissCurrentJoinRequest = () =>
    setIncomingRequests((previousIncoming) => previousIncoming.slice(1));

  const handleAcceptPassenger = () =>
    runExclusive(async () => {
      if (!activeTrip || !incomingRequest) return false;
      const passengerId =
        incomingRequest.passenger?.id || incomingRequest.passenger_id;

      try {
        const { ok: isSuccessful, data: responsePayload } =
          await acceptPassengerRequest(activeTrip.id, passengerId);

        if (isSuccessful) {
          setActiveTrip(responsePayload);
          showAlert("Pasajero Aceptado", "El pasajero ha sido añadido a tu ruta.", "success");
        } else {
          reportActionFailure("Error", responsePayload, "No se pudo aceptar al pasajero");
        }
        dismissCurrentJoinRequest();
        return isSuccessful;
      } catch (connectionError) {
        reportConnectionFailure("Error accepting passenger:", connectionError);
        dismissCurrentJoinRequest();
        return false;
      }
    });

  const handleRejectRequest = (requestToReject) => {
    setRequestQueue((previousQueue) =>
      requestToReject?.id
        ? withoutRequest(previousQueue, requestToReject.id)
        : previousQueue.slice(1),
    );
  };

  const rejectPassenger = async (notify = true) => {
    if (!activeTrip || incomingRequests.length === 0) return;
    const currentIncomingRequest = incomingRequests[0];
    const passengerId =
      currentIncomingRequest.passenger?.id ||
      currentIncomingRequest.passenger_id;

    if (!passengerId) {
      dismissCurrentJoinRequest();
      return;
    }

    try {
      const { ok: isSuccessful, data: responsePayload } =
        await rejectPassengerRequest(activeTrip.id, passengerId);

      if (isSuccessful) {
        // No confirmation alert: the driver just pressed the button, and the passenger's own app re-searches silently.
        setActiveTrip(responsePayload);
      } else if (notify) {
        reportActionFailure("Error", responsePayload, "Error al rechazar");
      }
    } catch (connectionError) {
      console.error("Error rejecting passenger:", connectionError);
      if (notify) showAlert("Error", "Hubo un problema al procesar la solicitud.", "error");
    }
    dismissCurrentJoinRequest();
  };
  rejectPassengerRef.current = rejectPassenger;

  const handleRejectPassenger = () => rejectPassenger(true);
  // Stable identity: IncomingRequestCard restarts its 15 s countdown whenever
  // this callback changes, and this hook re-renders on every GPS update.
  const handleExpirePassenger = useCallback(
    () => rejectPassengerRef.current(false),
    [],
  );

  const handleStartTrip = () =>
    runExclusive(async () => {
      if (!activeTrip) return false;
      try {
        const { ok: isSuccessful, data: responsePayload } =
          await startTripRoute(activeTrip.id);

        // The driver already sees the card switch to "En camino al destino"; the notice is for the passenger.
        if (isSuccessful) {
          setActiveTrip(responsePayload);
        } else {
          reportActionFailure("Error", responsePayload, "Error al iniciar");
        }
        return isSuccessful;
      } catch (connectionError) {
        reportConnectionFailure("Error al iniciar viaje:", connectionError);
        return false;
      }
    });

  const handleFinishTrip = () =>
    runExclusive(async () => {
      if (!activeTrip) return false;
      try {
        const { ok: isSuccessful, data: responsePayload } =
          await finishTripRoute(activeTrip.id);

        if (!isSuccessful) {
          reportActionFailure("Error", responsePayload, "Error al finalizar");
          return false;
        }
        const finishedTripInstance = activeTrip;
        resetTripState();
        showAlert("¡Viaje Completado!", "¡Viaje finalizado con éxito!", "success", {
          onConfirm: () => setTripToRate(finishedTripInstance),
        });
        return true;
      } catch (connectionError) {
        reportConnectionFailure("Error al finalizar viaje:", connectionError);
        return false;
      }
    });

  /**
   * Shared flow for the per-passenger mutations that answer with the
   * updated trip.
   */
  const runPassengerAction = (apiCall, passengerId, messages) =>
    runExclusive(async () => {
      if (!activeTrip) return false;
      try {
        const { ok: isSuccessful, data: responsePayload } =
          await apiCall(activeTrip.id, passengerId);

        if (!isSuccessful) {
          reportActionFailure("Error", responsePayload, messages.failure);
          return false;
        }
        setActiveTrip(responsePayload);
        showAlert(messages.successTitle, messages.successText, "success");
        return true;
      } catch (connectionError) {
        reportConnectionFailure(messages.logContext, connectionError);
        return false;
      }
    });

  const handleBoardPassenger = (passengerId) =>
    runPassengerAction(boardPassenger, passengerId, {
      failure: "Error al subir pasajero",
      successTitle: "Pasajero a bordo",
      successText: "El pasajero ha subido al vehículo.",
      logContext: "Error al abordar pasajero:",
    });

  const handleDropOffPassenger = (passengerId) =>
    runPassengerAction(dropOffPassenger, passengerId, {
      failure: "Error al bajar pasajero",
      successTitle: "Éxito",
      successText: "Pasajero bajado con éxito",
      logContext: "Error bajando pasajero:",
    });

  const handleCancelPassenger = (passengerId) =>
    runPassengerAction(cancelPassengerTrip, passengerId, {
      failure: "Error al cancelar pasajero",
      successTitle: "Éxito",
      successText: "Pasajero cancelado",
      logContext: "Error cancelando pasajero:",
    });

  const requestTrip = (
    ubicacion,
    destinoSeleccionado,
    distance,
    passengersCount = 1,
    customOriginName = null,
  ) =>
    runExclusive(async () => {
      try {
        setRequestAttempt((previousAttempt) => previousAttempt + 1);
        setLastRequestParams({
          ubicacion,
          destinoSeleccionado,
          distance,
          passengersCount,
          customOriginName,
        });

        const originAddress = await resolveOriginAddress(ubicacion, customOriginName);
        const { ok: isSuccessful, status: httpStatus, data: responsePayload } =
          await requestNewTrip(
            buildTripCreationPayload({
              location: ubicacion,
              originAddress,
              destination: destinoSeleccionado,
              distance,
              passengersCount,
            }),
          );

        if (httpStatus === HTTP_STATUS.TOO_MANY_REQUESTS) {
          setIsSearching(false);
          showAlert(
            "Límite de solicitudes",
            "Estás haciendo demasiadas solicitudes muy rápido. Por favor, espera un minuto e inténtalo de nuevo.",
            "error",
          );
          return false;
        }

        if (!isSuccessful) {
          reportActionFailure("Error al solicitar", responsePayload, "Error al solicitar viaje");
          setRequestAttempt(0);
          return false;
        }

        setLastRequestParams((previousParams) => ({
          ...previousParams,
          tripId: responsePayload.id,
        }));
        // Expiry is the server's job: it retries the request a few times and then sends TripExpired.
        // A local timer here would cancel the request first and the retries would never run.
        setIsSearching(true);
        return true;
      } catch (connectionError) {
        console.error("Error en la petición de solicitar viaje:", connectionError);
        showAlert("Error de Conexión", "No se pudo conectar con el servidor.", "error");
        setRequestAttempt(0);
        return false;
      }
    });

  /**
   * Server-side retries recreate the request under a new id, so the id this screen remembers may belong to a
   * trip that was already superseded: cancelling it would "succeed" while the live request stays active and
   * blocks the passenger with "ya tienes un viaje activo".
   */
  const resolveLiveTripId = async (rememberedTripId) => {
    try {
      const { ok: isSuccessful, data: currentTripData } = await fetchCurrentActiveTrip();
      return (isSuccessful && currentTripData?.trip?.id) || rememberedTripId;
    } catch (lookupError) {
      console.error("No se pudo consultar el viaje activo antes de cancelar:", lookupError);
      return rememberedTripId;
    }
  };

  /**
   * Local state is only cleared once the server confirms the cancellation,
   * otherwise the app would show "no trip" while the backend keeps one alive.
   */
  const cancelTrip = (reason = null) =>
    runExclusive(async () => {
      const rememberedTripId = activeTrip?.id || lastRequestParams?.tripId;
      const tripIdToCancel = rememberedTripId ? await resolveLiveTripId(rememberedTripId) : null;

      if (tripIdToCancel) {
        try {
          const { ok: isSuccessful, status: httpStatus, data: responsePayload } =
            await cancelTripRequest(tripIdToCancel, reason);
          // 404 means the trip no longer exists server-side: nothing left to cancel.
          if (!isSuccessful && httpStatus !== HTTP_STATUS.NOT_FOUND) {
            reportActionFailure("Error", responsePayload, "No se pudo cancelar el viaje");
            return false;
          }
        } catch (connectionError) {
          reportConnectionFailure("Error al cancelar:", connectionError);
          return false;
        }
      }

      resetTripState();
      return true;
    });

  return {
    requestQueue,
    activeTrip,
    isSearching,
    isActionInFlight,
    requestAttempt,
    tripToRate,
    setTripToRate,
    setIsSearching,
    setActiveTrip,
    setRequestQueue,
    handleAcceptRequest,
    handleAcceptPassenger,
    handleRejectRequest,
    handleRejectPassenger,
    handleExpirePassenger,
    handleStartTrip,
    handleFinishTrip,
    handleBoardPassenger,
    handleDropOffPassenger,
    handleCancelPassenger,
    requestTrip,
    cancelTrip,
    incomingRequest,
    setIncomingRequests,
  };
};
