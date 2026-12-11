/** JSON calls to this app's own APIs (same origin). */

export class ApiError extends Error {
    status: number;
    data: any;
    constructor(message: string, status: number, data: any) {
        super(message);
        this.status = status;
        this.data = data;
    }
}

let leaving = false;

/**
 * A 401 from this app's APIs means the session ended (signed out elsewhere, expired, or revoked by
 * an admin): go to the sign-in page, which brings the user back here afterwards. Only once.
 */
export function handleSignedOut(status: number): void {
    if (status !== 401 || leaving || typeof window === 'undefined') return;
    leaving = true;
    const here = window.location.pathname + window.location.search;
    // A full page load on purpose: the chart's SDK and sockets should go, not linger behind a client-side route change
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/login?next=${encodeURIComponent(here)}`);
}

export type Fetcher = typeof fetch;
let fetcher: Fetcher | null = null;

/** Tests swap the transport. */
export function setFetcher(fn: Fetcher | null): void {
    fetcher = fn;
}

async function call(url: string, init: RequestInit): Promise<any> {
    const run = fetcher || ((...args: Parameters<typeof fetch>) => fetch(...args));
    let resp: Response;
    try {
        resp = await run(url, { credentials: 'same-origin', ...init, headers: { Accept: 'application/json', ...(init.headers || {}) } });
    } catch (err: any) {
        throw new ApiError(`Network error: ${err?.message || err}`, 0, null);
    }
    let data: any = null;
    try {
        data = await resp.json();
    } catch {
        data = null;
    }
    handleSignedOut(resp.status);
    if (!resp.ok || (data && data.ok === false && data.success !== true)) {
        const message = (data && (data.error || data.message)) || `Request failed (${resp.status})`;
        throw new ApiError(String(message), resp.status, data);
    }
    return data;
}

export function getJson<T = any>(url: string): Promise<T> {
    return call(url, { method: 'GET' });
}

export function postJson<T = any>(url: string, body: Record<string, unknown> = {}): Promise<T> {
    return call(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });
}

export const enc = encodeURIComponent;
