import { useEffect, useState } from "react";
import {
  STALE_LOCATION_THRESHOLD_MS,
  STALE_LOCATION_REFRESH_MS,
} from "../../core/constants/timing";

const MILLISECONDS_PER_MINUTE = 60 * 1000;

/**
 * Positions only arrive with socket events, so the age is re-evaluated on a
 * timer: otherwise a lost connection would leave the last position looking current.
 */
export const useStaleLocationLabel = (lastUpdate) => {
  const [currentTime, setCurrentTime] = useState(Date.now());

  useEffect(() => {
    const intervalIdentifier = setInterval(() => setCurrentTime(Date.now()), STALE_LOCATION_REFRESH_MS);
    return () => clearInterval(intervalIdentifier);
  }, []);

  if (!lastUpdate) return null;
  const locationAgeMs = currentTime - new Date(lastUpdate).getTime();
  if (Number.isNaN(locationAgeMs) || locationAgeMs <= STALE_LOCATION_THRESHOLD_MS) return null;

  const elapsedMinutes = Math.max(1, Math.floor(locationAgeMs / MILLISECONDS_PER_MINUTE));
  return `Ubicación de hace ${elapsedMinutes} min`;
};
