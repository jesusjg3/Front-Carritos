import * as Location from "expo-location";
import { DRIVER_REQUEST_DISPLAY_MS } from "../../core/constants/timing";

export const CURRENT_LOCATION_LABEL = "Mi Ubicación Actual";
const UNKNOWN_ORIGIN_LABEL = "Ubicación desconocida";
const UNKNOWN_DESTINATION_LABEL = "Destino desconocido";
const UNKNOWN_TRIP_DESTINATION_LABEL = "Destino Desconocido";
const DISTANCE_PENDING_LABEL = "Calculando...";

/**
 * Passenger and trip ids are the identity of a join request: the same
 * passenger may ask for several trips, and the same trip receives several passengers.
 */
const getJoinRequestKey = (requestPayload) =>
  `${requestPayload.trip_id || requestPayload.trip?.id || "trip"}:${requestPayload.passenger?.id || requestPayload.passenger_id || "passenger"}`;

export const appendUniqueJoinRequest = (previousRequests, requestPayload) => {
  const eventKey = getJoinRequestKey(requestPayload);
  const alreadyQueued = previousRequests.some(
    (requestCandidate) => getJoinRequestKey(requestCandidate) === eventKey,
  );
  return alreadyQueued ? previousRequests : [...previousRequests, requestPayload];
};

export const setPassengerStatus = (trip, passengerId, status) => {
  if (!trip) return trip;
  return {
    ...trip,
    passengers: trip.passengers?.map((passengerCandidate) =>
      passengerCandidate.id === passengerId
        ? { ...passengerCandidate, status }
        : passengerCandidate,
    ),
  };
};

export const withoutRequest = (queue, requestId) =>
  queue.filter((requestCandidate) => requestCandidate.id !== requestId);

export const buildQueuedRideRequest = (eventPayload) => ({
  ...eventPayload,
  expiresAt: Date.now() + DRIVER_REQUEST_DISPLAY_MS,
  origin: eventPayload.origin_address || UNKNOWN_ORIGIN_LABEL,
  destination: eventPayload.destination_address || UNKNOWN_DESTINATION_LABEL,
  distance: eventPayload.distance
    ? `${eventPayload.distance} km`
    : DISTANCE_PENDING_LABEL,
  passengers_count:
    eventPayload.passengers_count || eventPayload.passenger_count || 1,
});

/**
 * Normalizes the trip so the UI can read driver coordinates from one place.
 * Priority: explicit extra data, flat coordinates, then the location object.
 */
export const normalizeTripData = (tripRecord, extraDriverData = {}) => {
  if (!tripRecord || !tripRecord.driver) return tripRecord;

  const { driver } = tripRecord;
  const normalizedLatitude = parseFloat(
    extraDriverData.latitude || driver.latitude || driver.location?.latitude || 0,
  );
  const normalizedLongitude = parseFloat(
    extraDriverData.longitude || driver.longitude || driver.location?.longitude || 0,
  );

  return {
    ...tripRecord,
    driver: {
      ...driver,
      ...extraDriverData,
      location: {
        ...(driver.location || {}),
        latitude: normalizedLatitude,
        longitude: normalizedLongitude,
        // REST and trip events carry the cached position time; "now" is only a last resort.
        last_update:
          extraDriverData.timestamp ||
          driver.location?.updated_at ||
          driver.last_update ||
          new Date().toISOString(),
      },
      latitude: normalizedLatitude,
      longitude: normalizedLongitude,
    },
  };
};

const formatGeocodedAddress = (geocodeResult) => {
  const addressParts = [];
  if (geocodeResult.street) {
    addressParts.push(
      `${geocodeResult.street} ${geocodeResult.streetNumber || ""}`.trim(),
    );
  } else if (geocodeResult.name) {
    addressParts.push(geocodeResult.name);
  }
  if (geocodeResult.city) addressParts.push(geocodeResult.city);
  return addressParts.join(", ");
};

export const resolveOriginAddress = async (location, customOriginName) => {
  const originAddress = customOriginName || CURRENT_LOCATION_LABEL;
  if (originAddress !== CURRENT_LOCATION_LABEL) return originAddress;

  try {
    const [geocodeResult] = await Location.reverseGeocodeAsync({
      latitude: location.latitude,
      longitude: location.longitude,
    });
    return (geocodeResult && formatGeocodedAddress(geocodeResult)) || originAddress;
  } catch (geocodeError) {
    console.warn("Error al obtener dirección del pasajero:", geocodeError);
    return originAddress;
  }
};

export const buildTripCreationPayload = ({
  location,
  originAddress,
  destination,
  distance,
  passengersCount,
}) => ({
  origin_lat: location.latitude,
  origin_lng: location.longitude,
  origin_address: originAddress,
  destination_lat: destination.latitude,
  destination_lng: destination.longitude,
  destination_address:
    destination.name ||
    destination.nombre ||
    destination.address ||
    UNKNOWN_TRIP_DESTINATION_LABEL,
  distance,
  passengers_count: passengersCount,
  // Map double-tap destinations carry a "custom-..." id; only saved destinations are checked as active by the server.
  destination_id: Number.isInteger(destination.id) ? destination.id : undefined,
});
