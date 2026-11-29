import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PaperDarkTheme, PaperLightTheme } from "../styles/PaperTheme";
import { API_ROUTES } from "../../Config/Routes";
import { authorizedFetch, getApiErrorMessage, parseJsonBody } from "../../core/services/authorizedFetch";
import { getAuthToken, setAuthToken, setUnauthorizedHandler } from "../../core/services/authSession";
import { saveStoredSession, clearStoredSession, loadStoredSession } from "../../core/services/sessionStorage";
import { getJwtExpirationSeconds } from "../../core/utils/jwt";
import { HTTP_METHODS, JSON_CONTENT_TYPE } from "../../core/constants/http";
import { USER_ROLES } from "../../core/constants/roles";
import { STORAGE_KEYS, TOKEN_REFRESH, SESSION_EXPIRED_TITLE, SESSION_EXPIRED_MESSAGE, SESSION_REVOKED_TITLE } from "../../core/constants/auth";
import { useSessionRevocation } from "../hooks/useSessionRevocation";

const AppContext = createContext();

export function AppContextProvider({ children }) {

    const [user, setUser] = useState(null);
    const [token, setTokenState] = useState(null);
    const showAlertRef = useRef(null);
    const isRefreshingRef = useRef(false);

    // The module holder is updated synchronously: child effects run before this
    // provider's effects, so waiting for a render would hand them a stale token.
    const setToken = useCallback((newToken) => {
        setAuthToken(newToken);
        setTokenState(newToken);
    }, []);
    const [isDarkTheme, setIsDarkTheme] = useState(false);
    const [tabsLocked, setTabsLockedState] = useState(false);
    const tabLockCloseHandlerRef = useRef(null);

    const setTabsLocked = useCallback((lockedStatus) => {
        setTabsLockedState(previousLockedStatus => {
            const normalizedStatus = Boolean(lockedStatus);
            return previousLockedStatus === normalizedStatus ? previousLockedStatus : normalizedStatus;
        });
    }, []);

    const setTabsLockCloseHandler = useCallback((closeHandlerCallback) => {
        tabLockCloseHandlerRef.current = typeof closeHandlerCallback === 'function' ? closeHandlerCallback : null;
    }, []);

    const closeLockedModal = useCallback(() => {
        tabLockCloseHandlerRef.current?.();
    }, []);
    const [isLoading, setIsLoading] = useState(true);

    // Global custom alert state
    const [alertConfig, setAlertConfig] = useState({
        visible: false,
        title: "",
        message: "",
        type: "info",
        confirmText: "Aceptar",
        cancelText: "Cancelar",
        onConfirm: null,
        onCancel: null,
    });

    const showAlert = (titleOrMsg, message = "", type = "info", options = {}) => {
        let finalTitle = "";
        let finalMsg = "";
        
        if (message === "" && typeof titleOrMsg === "string") {
            finalMsg = titleOrMsg;
        } else {
            finalTitle = titleOrMsg;
            finalMsg = message;
        }

        setAlertConfig({
            visible: true,
            title: finalTitle,
            message: finalMsg,
            type: type || "info",
            confirmText: options.confirmText || "Aceptar",
            cancelText: options.cancelText || "Cancelar",
            onConfirm: () => {
                if (options.onConfirm) options.onConfirm();
                hideAlert();
            },
            onCancel: options.onCancel ? () => {
                options.onCancel();
                hideAlert();
            } : null,
        });
    };

    const hideAlert = () => {
        setAlertConfig(prev => ({ ...prev, visible: false }));
    };
    showAlertRef.current = showAlert;

    useEffect(() => {
        initializeSession();
    }, []);

    const initializeSession = async () => {
        try {
            const savedTheme = await AsyncStorage.getItem(STORAGE_KEYS.DARK_THEME);
            if (savedTheme !== null) setIsDarkTheme(savedTheme === 'true');

            const storedSession = await loadStoredSession();
            if (storedSession) {
                setToken(storedSession.token);
                setUser(storedSession.user);
                await refreshTokenIfNeeded();
            }
        } catch (error) {
            console.error('Error al inicializar sesión:', error);
        } finally {
            setIsLoading(false);
        }
    };

    const saveSession = async (sessionToken, userData) => {
        try {
            await saveStoredSession(sessionToken, userData);
        } catch (error) {
            console.error('Error guardando sesión:', error);
        }
    };

    const clearSession = async () => {
        try {
            await clearStoredSession();
        } catch (error) {
            console.error('Error limpiando sesión:', error);
        }
    };

    const startSession = async (data) => {
        setToken(data.access_token);
        const userData = { ...data.user, token: data.access_token };
        setUser(userData);
        await saveSession(data.access_token, userData);
        return userData;
    };

    // A 401 from refresh invalidates the session through the global handler in
    // authorizedFetch; any other failure keeps it so a flaky network does not log the user out.
    const refreshTokenIfNeeded = async () => {
        if (isRefreshingRef.current) return false;
        isRefreshingRef.current = true;
        try {
            const response = await authorizedFetch(API_ROUTES.AUTH.REFRESH, { method: HTTP_METHODS.POST });
            if (!response.ok) {
                console.error('No se pudo renovar el token, HTTP', response.status);
                return false;
            }
            await startSession(await parseJsonBody(response));
            return true;
        } catch (error) {
            console.error('Error refrescando token:', error);
            return false;
        } finally {
            isRefreshingRef.current = false;
        }
    };

    const handleUnauthorized = useCallback(async (revocationMessage) => {
        // Parallel requests can all fail with 401; only the first one tears down the session.
        if (!getAuthToken()) return;
        setToken(null);
        setUser(null);
        await clearSession();
        if (revocationMessage) {
            showAlertRef.current?.(SESSION_REVOKED_TITLE, revocationMessage, "warning");
            return;
        }
        showAlertRef.current?.(SESSION_EXPIRED_TITLE, SESSION_EXPIRED_MESSAGE, "warning");
    }, [setToken]);

    useSessionRevocation(user?.id, Boolean(token), handleUnauthorized);

    useEffect(() => {
        setUnauthorizedHandler(handleUnauthorized);
        return () => setUnauthorizedHandler(null);
    }, [handleUnauthorized]);

    const isAuthenticated = Boolean(token);
    useEffect(() => {
        if (!isAuthenticated) return undefined;

        const refreshInterval = setInterval(() => {
            const expirationSeconds = getJwtExpirationSeconds(getAuthToken());
            const secondsRemaining = expirationSeconds - Date.now() / 1000;
            if (secondsRemaining < TOKEN_REFRESH.REFRESH_THRESHOLD_SECONDS) {
                refreshTokenIfNeeded();
            }
        }, TOKEN_REFRESH.CHECK_INTERVAL_MS);

        return () => clearInterval(refreshInterval);
    }, [isAuthenticated]);

    const toggleTheme = () => {
        setIsDarkTheme((current) => {
            const next = !current;
            AsyncStorage.setItem(STORAGE_KEYS.DARK_THEME, String(next)).catch((error) => {
                console.warn('No se pudo guardar la preferencia de tema:', error);
            });
            return next;
        });
    };

    const postCredentials = async (url, payload, fallbackError) => {
        const response = await fetch(url, {
            method: HTTP_METHODS.POST,
            headers: { 'Content-Type': JSON_CONTENT_TYPE, 'Accept': JSON_CONTENT_TYPE },
            body: JSON.stringify(payload),
        });
        const data = await parseJsonBody(response);
        if (!response.ok) throw new Error(getApiErrorMessage(data, fallbackError));
        return data;
    };

    const login = async (email, password) => {
        try {
            const data = await postCredentials(API_ROUTES.AUTH.LOGIN, { email, password }, 'Error de autenticación');
            if (data.user?.role === USER_ROLES.ADMIN) {
                throw new Error('Los administradores deben iniciar sesión en el panel web.');
            }
            const userData = await startSession(data);
            return { success: true, user: userData };
        } catch (error) {
            setUser(null);
            setToken(null);
            return { success: false, error: error.message };
        }
    };

    const register = async (name, email, password) => {
        try {
            const data = await postCredentials(
                API_ROUTES.AUTH.REGISTER,
                { name, email, password, password_confirmation: password },
                'Error en el registro',
            );
            const userData = await startSession(data);
            return { success: true, user: userData };
        } catch (error) {
            return { success: false, error: error.message };
        }
    };

    const logout = async () => {
        // Actualizar la interfaz primero; el borrado persistente no debe
        // mantener visible el diálogo mientras AsyncStorage responde.
        setUser(null);
        setToken(null);
        try {
            await clearSession();
        } catch (error) {
            console.error('Error al hacer logout:', error);
        }
    };

    return (
        <AppContext.Provider
            value={{
                user,
                token,
                login,
                register,
                logout,
                isDarkTheme,
                toggleTheme,
                tabsLocked,
                setTabsLocked,
                setTabsLockCloseHandler,
                closeLockedModal,
                isLoading,
                paperTheme: isDarkTheme ? PaperDarkTheme : PaperLightTheme,
                showAlert,
                hideAlert,
                alertConfig,
            }}
        >
            {children}
        </AppContext.Provider>
    );
}

export const useAppContext = () => useContext(AppContext);
