import Echo from 'laravel-echo';
import Pusher from 'pusher-js';
import { API_ROUTES } from '../../Config/Routes';
import { requireEnvValue } from '../config/env';
import { getAuthToken } from './authSession';
import { JSON_CONTENT_TYPE } from '../constants/http';

window.Pusher = Pusher;

const SECURE_SCHEME = 'https';

export const createEcho = () => {
    const reverbKey = requireEnvValue('EXPO_PUBLIC_REVERB_APP_KEY', process.env.EXPO_PUBLIC_REVERB_APP_KEY);
    const reverbPort = parseInt(
        requireEnvValue('EXPO_PUBLIC_REVERB_PORT', process.env.EXPO_PUBLIC_REVERB_PORT),
        10,
    );
    // Parse host from API_BASE_URL (http://192.168.0.176:8000/api -> 192.168.0.176)
    const host = API_ROUTES.BASE_URL.split('://')[1].split(':')[0].split('/')[0];

    return new Echo({
        broadcaster: 'reverb',
        key: reverbKey,
        wsHost: host,
        wsPort: reverbPort,
        wssPort: reverbPort,
        forceTLS: process.env.EXPO_PUBLIC_REVERB_SCHEME === SECURE_SCHEME,
        enabledTransports: ['ws', 'wss'],
        // headersProvider runs on every channel auth, so a refreshed token
        // reaches re-subscriptions without recreating the connection.
        channelAuthorization: {
            endpoint: `${API_ROUTES.BASE_URL}/broadcasting/auth`,
            headersProvider: () => ({
                Authorization: `Bearer ${getAuthToken()}`,
                Accept: JSON_CONTENT_TYPE,
            }),
        },
    });
};
