export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") || "https://tarka.manalix.com/api/v1";

export const AUTH_TOKEN_KEY = "tarka_auth_token";
export const AUTH_USER_KEY = "tarka_auth_user";
export const UNAUTHORIZED_EVENT = "tarka:unauthorized";

export function getAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(AUTH_TOKEN_KEY);
}

export function setAuthToken(token: string): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(AUTH_TOKEN_KEY, token);
}

export function clearAuthToken(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(AUTH_TOKEN_KEY);
  localStorage.removeItem(AUTH_USER_KEY);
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

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { auth?: boolean } = {}
): Promise<T> {
  const { auth = true, headers, ...rest } = options;
  const token = auth ? getAuthToken() : null;
  const isFormData = typeof FormData !== "undefined" && rest.body instanceof FormData;

  const mergedHeaders: Record<string, string> = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...(headers as Record<string, string> | undefined),
  };

  if (auth && token) {
    mergedHeaders.Authorization = `Bearer ${token}`;
  }

  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const res = await fetch(`${API_BASE_URL}${normalizedPath}`, {
    ...rest,
    headers: mergedHeaders,
  });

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
