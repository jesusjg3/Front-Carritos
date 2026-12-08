import { useCallback, useEffect, useRef } from 'react';
import { API_ROUTES } from '../../Config/Routes';
import { authorizedFetch } from '../../core/services/authorizedFetch';
import { isUserDriver } from '../../core/utils/normalization';
import { HTTP_METHODS, HTTP_STATUS } from '../../core/constants/http';

const LOCATION_SYNC_INTERVAL_MS = 10 * 1000;

/**
 * Sincroniza la ubicación del conductor usando la ubicación que ya obtiene
 * useLocationLogic. Mantener un segundo watcher GPS duplicaba el trabajo en
 * Android y provocaba renders innecesarios en InicioScreen.
 */
export const useDriverLocation = (user, token, isOnline, currentLocation) => {
    const lastSentAt = useRef(0);
    const sendingLocation = useRef(false);
    const wasOnline = useRef(false);
    // Offline notice must still go out after logout clears the shared token.
    const lastToken = useRef(token);
    if (token) lastToken.current = token;

    const postDriverEndpoint = useCallback(async (endpointUrl, body) => {
        const response = await authorizedFetch(endpointUrl, {
            method: HTTP_METHODS.POST,
            authToken: lastToken.current,
            body: JSON.stringify(body),
        });
        if (!response.ok) {
            throw Object.assign(new Error(`HTTP ${response.status} en ${endpointUrl}`), { status: response.status });
        }
    }, []);

    const setDriverOffline = useCallback(async () => {
        if (!lastToken.current) return;
        try {
            await postDriverEndpoint(API_ROUTES.SET_DRIVER_OFFLINE, {});
        } catch (error) {
            // After a revoked session (account deactivated) the server refuses the call, but it already took the
            // driver off the map when it revoked: that is expected, not an error worth the red overlay.
            if (error.status === HTTP_STATUS.FORBIDDEN) {
                console.warn('El servidor rechazó marcar offline (la cuenta ya fue desactivada):', error.message);
                return;
            }
            console.error('Error setting driver offline:', error);
        }
    }, [postDriverEndpoint]);

    const sendLocationToServer = useCallback(async (latitude, longitude) => {
        if (!token || sendingLocation.current) return;

        // La ubicación local puede cambiar cada 5 s, pero el backend solo
        // necesita una sincronización como máximo cada 10 s.
        const now = Date.now();
        if (now - lastSentAt.current < LOCATION_SYNC_INTERVAL_MS) return;
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return;

        sendingLocation.current = true;
        lastSentAt.current = now;

        try {
            await postDriverEndpoint(API_ROUTES.UPDATE_DRIVER_LOCATION, { latitude, longitude });
        } catch (error) {
            console.error('Error al enviar ubicación al servidor:', error);
        } finally {
            sendingLocation.current = false;
        }
    }, [token, postDriverEndpoint]);

    useEffect(() => {
        const isConductor = isUserDriver(user);
        const canSync = isConductor && Boolean(token) && isOnline;

        if (!canSync) {
            lastSentAt.current = 0;
            if (wasOnline.current) {
                wasOnline.current = false;
                setDriverOffline();
            }
            return;
        }

        wasOnline.current = true;
        if (currentLocation) {
            sendLocationToServer(currentLocation.latitude, currentLocation.longitude);
        }
    }, [currentLocation?.latitude, currentLocation?.longitude, isOnline, sendLocationToServer, setDriverOffline, token, user?.role]);

    useEffect(() => () => {
        if (wasOnline.current) {
            wasOnline.current = false;
            setDriverOffline();
        }
    }, [setDriverOffline]);

    return {
        // Se conserva la salida para compatibilidad, pero ya no es estado
        // propio: una actualización GPS no fuerza otro render adicional.
        location: currentLocation,
        locationError: null,
    };
};
