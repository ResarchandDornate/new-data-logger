/** REST base, without trailing slash: https://hopewind-api.unityess.cloud/api */
export const API_BASE = (process.env.NEXT_PUBLIC_API_URL ?? "https://hopewind-api.unityess.cloud/api").replace(/\/+$/, "");

/** WebSocket endpoint; the access token is appended as ?token= */
export const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? "wss://hopewind-api.unityess.cloud/ws/devices/data/";
