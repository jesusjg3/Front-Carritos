import { useState, useRef, useEffect } from "react";
import * as Location from "expo-location";
import { isUserDriver } from "../../core/utils/normalization";
import { useAppContext } from "../contexts/AppContext";

const MAX_ACCEPTED_ACCURACY_METERS = 15;
const WATCH_TIME_INTERVAL_MS = 5000;
const WATCH_DISTANCE_INTERVAL_METERS = 8;
const PERMISSION_DENIED_TITLE = "Ubicación desactivada";
const PERMISSION_DENIED_MESSAGE =
  "Necesitamos acceso a tu ubicación para mostrar el mapa y solicitar viajes. Actívalo en los ajustes del dispositivo.";

const readInitialLocation = async () => {
  try {
    // Usar la última ubicación conocida evita timeouts de Expo en internet o móviles lentos
    const lastKnownLocation = await Location.getLastKnownPositionAsync();
    if (lastKnownLocation) return lastKnownLocation;
  } catch (lastKnownError) {
    console.warn("Error al obtener última ubicación conocida:", lastKnownError);
  }

  try {
    return await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced, // Balanced evita timeouts en GPS lento
    });
  } catch (currentPositionError) {
    console.error("Error en fallback de getCurrentPositionAsync:", currentPositionError);
    return null;
  }
};

export const useLocationLogic = (user, isPasajero) => {
  const { showAlert } = useAppContext();
  const [ubicacion, setUbicacion] = useState(null);
  const [permisoUbicacion, setPermisoUbicacion] = useState(false);
  const watchSubscription = useRef(null);
  // Each start/stop bumps the generation so an await that resolves after
  // cleanup can tell it is stale and release what it just created.
  const watchGenerationRef = useRef(0);

  useEffect(() => {
    const isConductor = isUserDriver(user);
    if (user && (isPasajero || isConductor)) {
      startWatchingLocation();
    }
    return stopWatchingLocation;
  }, [user?.role, isPasajero]);

  const removeCurrentSubscription = () => {
    if (!watchSubscription.current) return;
    try {
      watchSubscription.current.remove?.();
    } catch (removeError) {
      console.warn("No se pudo detener el seguimiento de ubicación:", removeError);
    }
    watchSubscription.current = null;
  };

  const applyLocationUpdate = (location) => {
    if (!location?.coords) return;
    const { latitude, longitude } = location.coords;
    setUbicacion({ latitude, longitude });
  };

  const requestLocationPermission = async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    const isGranted = status === "granted";
    setPermisoUbicacion(isGranted);
    if (!isGranted) {
      console.warn("Permiso de ubicación denegado");
      showAlert(PERMISSION_DENIED_TITLE, PERMISSION_DENIED_MESSAGE, "warning");
    }
    return isGranted;
  };

  const startWatchingLocation = async () => {
    const generation = ++watchGenerationRef.current;
    const isStale = () => generation !== watchGenerationRef.current;

    try {
      if (!(await requestLocationPermission()) || isStale()) return;

      const initialLocation = await readInitialLocation();
      if (isStale()) return;
      if (initialLocation) applyLocationUpdate(initialLocation);

      removeCurrentSubscription();
      const subscription = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          timeInterval: WATCH_TIME_INTERVAL_MS,
          distanceInterval: WATCH_DISTANCE_INTERVAL_METERS,
        },
        (newLocation) => {
          // Filtrar lecturas de baja precisión para evitar "teletransportes"
          const { accuracy } = newLocation.coords;
          if (accuracy && accuracy > MAX_ACCEPTED_ACCURACY_METERS) return;
          applyLocationUpdate(newLocation);
        },
      );

      if (isStale()) {
        subscription.remove();
        return;
      }
      watchSubscription.current = subscription;
    } catch (locationError) {
      console.error("Error al obtener ubicación:", locationError);
    }
  };

  function stopWatchingLocation() {
    watchGenerationRef.current += 1;
    removeCurrentSubscription();
  }

  // Exponer función manual de refresco (compatible con usos anteriores)
  const obtenerUbicacion = () => startWatchingLocation();

  return {
    ubicacion,
    permisoUbicacion,
    obtenerUbicacion,
  };
};
