/**
 * Centralised API base URL — reads from VITE_API_URL in production.
 * In development (local), falls back to '' (same-origin, proxied by Vite).
 * In production, points to the Render.com backend URL.
 */
const API_BASE = (import.meta as any).env?.VITE_API_URL || '';

/**
 * Wrapper around fetch that automatically prepends the backend base URL.
 * Usage: apiFetch('/api/auth/me', { headers: { ... } })
 */
export async function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  return fetch(`${API_BASE}${path}`, init);
}

export default API_BASE;
