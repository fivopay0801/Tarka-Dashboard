export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") || "https://tarka.manalix.com/api/v1";

  
export const AUTH_TOKEN_KEY = "tarka_auth_token";
export const AUTH_USER_KEY = "tarka_auth_user";
export const UNAUTHORIZED_EVENT = "tarka:unauthorized";

const GET_CACHE_STALE_MS = 5_000;
const GET_CACHE_TTL_MS = 120_000;

interface CachedGetEntry {
  data: unknown;
  timestamp: number;
}

const getCache = new Map<string, CachedGetEntry>();
const inFlightGets = new Map<string, Promise<unknown>>();

export function clearApiCache(): void {
  getCache.clear();
  inFlightGets.clear();
}

export function getAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(AUTH_TOKEN_KEY);
}

export function setAuthToken(token: string): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(AUTH_TOKEN_KEY, token);
  clearApiCache();
}

export function clearAuthToken(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(AUTH_TOKEN_KEY);
  localStorage.removeItem(AUTH_USER_KEY);
  clearApiCache();
}

function handleUnauthorized(): void {
  clearAuthToken();
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
  const currentPath = window.location.pathname;
  if (currentPath !== "/login" && !currentPath.startsWith("/login/")) {
    window.location.assign("/login");
  }
}

export function hasBackendSession(): boolean {
  return Boolean(getAuthToken());
}

export class ApiClientError extends Error {
  status: number;
  details?: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.details = details;
  }
}

interface ApiEnvelope<T> {
  statusCode?: number;
  data: T;
  message?: string;
  success?: boolean;
  errors?: unknown;
}

async function executeFetch<T>(
  normalizedPath: string,
  auth: boolean,
  token: string | null,
  headers: HeadersInit | undefined,
  rest: RequestInit
): Promise<T> {
  const isFormData = typeof FormData !== "undefined" && rest.body instanceof FormData;

  const mergedHeaders: Record<string, string> = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...(headers as Record<string, string> | undefined),
  };

  if (auth && token) {
    mergedHeaders.Authorization = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timeoutMs = 15000;
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const externalSignal = rest.signal;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timeoutId);
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${normalizedPath}`, {
      ...rest,
      headers: mergedHeaders,
      signal: controller.signal,
    });
  } catch (err) {
    if (timedOut) {
      throw new ApiClientError("Request timed out. Please check your connection and try again.", 408);
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }

  let payload: ApiEnvelope<T> | null = null;
  try {
    payload = (await res.json()) as ApiEnvelope<T>;
  } catch {
    payload = null;
  }

  if (!res.ok) {
    if (res.status === 401 && auth) {
      handleUnauthorized();
    }
    const message = payload?.message || `Request failed with status ${res.status}`;
    throw new ApiClientError(message, res.status, payload?.errors);
  }

  if (payload && "data" in payload) {
    return payload.data;
  }

  return payload as unknown as T;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { auth?: boolean } = {}
): Promise<T> {
  const { auth = true, headers, ...rest } = options;
  const token = auth ? getAuthToken() : null;
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const method = (rest.method || "GET").toUpperCase();

  // Invalidate cached GET responses whenever a mutation is performed
  if (method !== "GET") {
    clearApiCache();
    return executeFetch<T>(normalizedPath, auth, token, headers, rest);
  }

  const cacheKey = `${auth && token ? token.slice(-12) : "anon"}:${normalizedPath}`;
  const cached = getCache.get(cacheKey);
  const now = Date.now();

  if (cached && now - cached.timestamp < GET_CACHE_TTL_MS) {
    // Serve cached data immediately; silently revalidate in background if stale
    if (now - cached.timestamp > GET_CACHE_STALE_MS && !inFlightGets.has(cacheKey)) {
      const bgPromise = executeFetch<T>(normalizedPath, auth, token, headers, rest)
        .then((fresh) => {
          getCache.set(cacheKey, { data: fresh, timestamp: Date.now() });
          return fresh;
        })
        .catch(() => cached.data as T)
        .finally(() => {
          inFlightGets.delete(cacheKey);
        });
      inFlightGets.set(cacheKey, bgPromise);
    }
    return cached.data as T;
  }

  const existingInFlight = inFlightGets.get(cacheKey);
  if (existingInFlight) {
    return existingInFlight as Promise<T>;
  }

  const promise = executeFetch<T>(normalizedPath, auth, token, headers, rest)
    .then((data) => {
      getCache.set(cacheKey, { data, timestamp: Date.now() });
      return data;
    })
    .finally(() => {
      inFlightGets.delete(cacheKey);
    });

  inFlightGets.set(cacheKey, promise);
  return promise;
}
