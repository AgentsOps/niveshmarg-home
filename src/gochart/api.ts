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
