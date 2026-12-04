const RAW_CONFIGURED_API_URL = (
  import.meta.env?.VITE_API_BASE_URL ||
  import.meta.env?.VITE_API_URL ||
  ''
)
  .trim()
  .replace(/\/+$/, '');

export function resolveApiBaseUrl(configuredUrl = '', browserHost = '') {
  const normalized = String(configuredUrl || '').trim().replace(/\/+$/, '');
  if (!normalized) {
    return '';
  }

  if (browserHost) {
    const isBrowserLocal =
      browserHost === 'localhost' || browserHost === '127.0.0.1';
    const pointsToLocalBackend =
      normalized.includes('localhost') || normalized.includes('127.0.0.1');

    // In hosted HTTPS previews without a public backend URL, route /api through same-origin proxy
    // rather than trying to call the user's own machine localhost from the browser.
    if (!isBrowserLocal && pointsToLocalBackend) {
      return '';
    }
  }

  return normalized;
}

export function getApiBaseUrl() {
  const browserHost =
    typeof window !== 'undefined' ? window.location.hostname : '';
  return resolveApiBaseUrl(RAW_CONFIGURED_API_URL, browserHost);
}

export class ApiError extends Error {
  constructor(message, {status = 500, code = 'API_ERROR', data = null} = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

export async function apiRequest(
  path,
  {method = 'GET', body, headers = {}} = {}
) {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}${path}`;

  const fetchOptions = {
    method,
    headers: {
      'X-Requested-With': 'XMLHttpRequest',
      ...(body !== undefined ? {'Content-Type': 'application/json'} : {}),
      ...headers,
    },
    ...(body !== undefined ? {body: JSON.stringify(body)} : {}),
  };

  let response;
  try {
    response = await fetch(url, fetchOptions);
  } catch {
    throw new ApiError(
      'Unable to reach the SidBoard server. Please check that the backend is running.',
      {status: 0, code: 'NETWORK_ERROR'}
    );
  }

  let data = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await response.json().catch(() => null);
  }

  if (!response.ok) {
    throw new ApiError(
      data?.message || `Request failed (${response.status})`,
      {
        status: response.status,
        code: data?.code || 'REQUEST_FAILED',
        data,
      }
    );
  }

  return data;
}
