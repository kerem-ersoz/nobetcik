const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const DEV_AUTH = process.env.NEXT_PUBLIC_DEV_AUTH === "true";

interface DevAuthState {
  sub: string;
  org_id: string;
  role: string;
  email: string;
}

let _devAuthState: DevAuthState | null = null;

export function setDevAuth(state: DevAuthState) {
  _devAuthState = state;
}

export function getDevAuth(): DevAuthState | null {
  return _devAuthState;
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  if (DEV_AUTH && _devAuthState) {
    return { "X-Dev-Auth": JSON.stringify(_devAuthState) };
  }
  // TODO: MSAL token acquisition
  return {};
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const authHeaders = await getAuthHeaders();
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...authHeaders,
      ...options.headers,
    },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.detail || `API error: ${response.status}`);
  }
  if (response.status === 204) return undefined as T;
  return response.json();
}
