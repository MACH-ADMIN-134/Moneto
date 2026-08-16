/**
 * Centralized Moneto API client.
 *
 * Responsibilities:
 * - Attach the current access token.
 * - Automatically refresh an expired access token.
 * - Rotate and persist refresh tokens.
 * - Retry the original request exactly once after refresh.
 * - Prevent concurrent refresh-token races.
 * - Never log the user out because of HTTP 429.
 * - Redirect to login only when the session is genuinely expired.
 */

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';

export class ApiError extends Error {
  public readonly status: number;
  public readonly data: unknown;

  constructor(
    message: string,
    status: number,
    data: unknown = null
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

interface ApiEnvelope<T = unknown> {
  success?: boolean;
  statusCode?: number;
  message?: string;
  error?: string;
  data?: T;
}

interface RefreshTokenData {
  accessToken: string;
  refreshToken: string;
}

type RefreshResult =
  | {
      status: 'success';
      accessToken: string;
    }
  | {
      status: 'rate_limited';
      error: ApiError;
    }
  | {
      status: 'failed';
    };

/*
 * Ensures that concurrent 401 responses share one refresh request.
 *
 * Without this, Dashboard + Accounts + Notifications could all receive
 * 401 at the same time and each attempt to rotate the same refresh token.
 */
let refreshPromise: Promise<RefreshResult> | null = null;

const isAuthEndpoint = (
  endpoint: string
): boolean => {
  return (
    endpoint.startsWith('/auth/login') ||
    endpoint.startsWith('/auth/register') ||
    endpoint.startsWith('/auth/refresh')
  );
};

const clearLocalSession = (): void => {
  localStorage.removeItem(
    'moneto_access_token'
  );

  localStorage.removeItem(
    'moneto_refresh_token'
  );

  localStorage.removeItem(
    'moneto_user'
  );
};

const redirectToLogin = (): void => {
  if (
    window.location.pathname ===
    '/login'
  ) {
    return;
  }

  /*
   * replace() prevents the expired authenticated page
   * from being returned to through browser history.
   */
  window.location.replace(
    '/login?reason=session-expired'
  );
};

/**
 * Safely parse an API response.
 *
 * The generic parameter belongs here so callers can request:
 *
 *   parseResponse<RefreshTokenData>(response)
 *
 * and receive:
 *
 *   ApiEnvelope<RefreshTokenData>
 */
const parseResponse = async <
  T = unknown
>(
  response: Response
): Promise<ApiEnvelope<T>> => {
  const text = await response.text();

  if (!text) {
    return {};
  }

  try {
    return JSON.parse(
      text
    ) as ApiEnvelope<T>;
  } catch {
    return {
      message: text,
    };
  }
};

/**
 * Perform one refresh-token request.
 */
const performTokenRefresh =
  async (): Promise<RefreshResult> => {
    const refreshToken =
      localStorage.getItem(
        'moneto_refresh_token'
      );

    if (!refreshToken) {
      return {
        status: 'failed',
      };
    }

    try {
      const response =
        await fetch(
          `${API_BASE}/auth/refresh`,
          {
            method: 'POST',
            headers: {
              'Content-Type':
                'application/json',
            },
            body: JSON.stringify({
              refreshToken,
            }),
          }
        );

      const data =
        await parseResponse<RefreshTokenData>(
          response
        );

      /*
       * A 429 is NOT an authentication failure.
       *
       * Do not clear the user's session because the refresh
       * endpoint is temporarily rate limited.
       */
      if (
        response.status === 429
      ) {
        return {
          status: 'rate_limited',
          error: new ApiError(
            data.message ||
              'Too many requests. Please wait a moment and try again.',
            429,
            data
          ),
        };
      }

      /*
       * A failed refresh means the refresh token/session itself
       * is invalid, revoked, or expired.
       */
      if (
        !response.ok ||
        !data.success ||
        !data.data?.accessToken ||
        !data.data?.refreshToken
      ) {
        return {
          status: 'failed',
        };
      }

      const newAccessToken =
        data.data.accessToken;

      const newRefreshToken =
        data.data.refreshToken;

      /*
       * Backend performs refresh-token rotation, so BOTH tokens
       * must be persisted.
       */
      localStorage.setItem(
        'moneto_access_token',
        newAccessToken
      );

      localStorage.setItem(
        'moneto_refresh_token',
        newRefreshToken
      );

      return {
        status: 'success',
        accessToken:
          newAccessToken,
      };
    } catch {
      /*
       * Network failure is not proof that the session has expired.
       * Keep the local session intact.
       */
      return {
        status: 'failed',
      };
    }
  };

/**
 * Single-flight refresh.
 *
 * If five API requests receive 401 simultaneously, only ONE
 * refresh request is sent. The other four await the same promise.
 */
const refreshAccessToken =
  async (): Promise<RefreshResult> => {
    if (!refreshPromise) {
      refreshPromise =
        performTokenRefresh().finally(
          () => {
            refreshPromise = null;
          }
        );
    }

    return refreshPromise;
  };

/**
 * Build request headers.
 */
const buildHeaders = (
  options: RequestInit,
  token: string | null
): Headers => {
  const headers = new Headers(
    options.headers
  );

  /*
   * JSON is the default for normal Moneto API requests.
   *
   * Do not force Content-Type for FormData.
   */
  if (
    !headers.has(
      'Content-Type'
    ) &&
    !(options.body instanceof FormData)
  ) {
    headers.set(
      'Content-Type',
      'application/json'
    );
  }

  if (token) {
    headers.set(
      'Authorization',
      `Bearer ${token}`
    );
  }

  return headers;
};

/**
 * Execute exactly one HTTP request.
 */
const executeRequest = async (
  endpoint: string,
  options: RequestInit,
  token: string | null
): Promise<Response> => {
  return fetch(
    `${API_BASE}${endpoint}`,
    {
      ...options,
      headers:
        buildHeaders(
          options,
          token
        ),
    }
  );
};

/**
 * Central Moneto API request function.
 */
export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  let token =
    localStorage.getItem(
      'moneto_access_token'
    );

  let response =
    await executeRequest(
      endpoint,
      options,
      token
    );

  let data =
    await parseResponse<T>(
      response
    );

  /*
   * Only normal authenticated APIs should trigger
   * silent access-token refresh.
   *
   * Login/register/refresh must never recursively
   * attempt another refresh.
   */
  if (
    response.status === 401 &&
    token &&
    !isAuthEndpoint(endpoint)
  ) {
    const refreshResult =
      await refreshAccessToken();

    /*
     * Rate limiting is NOT session expiration.
     */
    if (
      refreshResult.status ===
      'rate_limited'
    ) {
      throw refreshResult.error;
    }

    /*
     * Refresh succeeded.
     */
    if (
      refreshResult.status ===
      'success'
    ) {
      token =
        refreshResult.accessToken;

      /*
       * Retry original request exactly once.
       */
      response =
        await executeRequest(
          endpoint,
          options,
          token
        );

      data =
        await parseResponse<T>(
          response
        );
    } else {
      /*
       * The refresh token itself is invalid,
       * revoked, or expired.
       */
      clearLocalSession();

      redirectToLogin();

      throw new ApiError(
        'Your session has expired. Please sign in again.',
        401,
        data
      );
    }
  }

  /*
   * All non-success HTTP responses end here.
   *
   * In particular, 429 becomes an ApiError with status=429,
   * NOT a logout.
   */
  if (
    !response.ok ||
    data.success === false
  ) {
    throw new ApiError(
      data.message ||
        data.error ||
        `API request failed with status ${response.status}`,
      response.status,
      data
    );
  }

  return data.data as T;
}
