import { requireEnvValue } from "../core/config/env";

const API_BASE_URL = requireEnvValue("EXPO_PUBLIC_API_URL", process.env.EXPO_PUBLIC_API_URL);

export const API_ROUTES = {
	BASE_URL: API_BASE_URL,
	// Auth
	AUTH: {
		LOGIN: `${API_BASE_URL}/login`,
		REGISTER: `${API_BASE_URL}/register`,
		ME: `${API_BASE_URL}/me`,
		LOGOUT: `${API_BASE_URL}/logout`,
		CHECK_EMAIL: `${API_BASE_URL}/check-email`,
		REFRESH: `${API_BASE_URL}/refresh`,
	},

	// Users & Drivers
	USERS: `${API_BASE_URL}/users`,
	DRIVERS: `${API_BASE_URL}/users/drivers`,

	// Trips
	TRIPS: `${API_BASE_URL}/trips`,
	TRIPS_REQUEST: `${API_BASE_URL}/trips/request`,

	// Roles
	ROLES: `${API_BASE_URL}/rols`,

	// States
	STATES: `${API_BASE_URL}/states`,

	// Tabs
	TABS: `${API_BASE_URL}/tabs`,

	// Destinations
	DESTINATIONS: `${API_BASE_URL}/destinations`,

	// Ratings
	RATINGS: `${API_BASE_URL}/ratings`,

	// Driver Location
	UPDATE_DRIVER_LOCATION: `${API_BASE_URL}/driver/location`,
	SET_DRIVER_OFFLINE: `${API_BASE_URL}/driver/offline`,
	NEARBY_DRIVERS: `${API_BASE_URL}/drivers/nearby`,
	REQUEST_DISCONNECT: `${API_BASE_URL}/driver/request-disconnect`,

	// Misc
	COMPLAINTS: `${API_BASE_URL}/complaints`,
	DEVICES: `${API_BASE_URL}/devices`,
};

export default API_ROUTES;
