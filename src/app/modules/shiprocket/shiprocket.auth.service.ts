import axios, { AxiosError, AxiosRequestConfig } from 'axios';
import { SHIPROCKET_CONFIG } from './shiprocket.config';
import logger from '../../utils/logger';

/**
 * TokenCache: Internal structure for caching JWT authentication tokens.
 * Caching avoids making an auth login request on every logistics call,
 * respecting Shiprocket API rate limits.
 */
interface TokenCache {
  token: string;
  expiry: Date;
}

// In-memory token cache singleton
let tokenCache: TokenCache | null = null;

/**
 * ShiprocketRequestClass: Categorization of outbound requests:
 *  - 'read': Idempotent GET operations safe to retry automatically on transient failure.
 *  - 'write': State-mutating POST/PUT/DELETE calls (order booking, cancellation, pickups)
 *            where uncoordinated retries risk duplicate orders or charges.
 *  - 'doc': Document generation requests (shipping labels, manifests).
 */
export type ShiprocketRequestClass = 'read' | 'write' | 'doc';

/**
 * ShiprocketRequestError: Rich error class wrapping outbound API failures.
 * Captures HTTP status, target endpoint, request method, request class,
 * and an `ambiguous` flag (which is true if a network timeout occurred after
 * sending the request, meaning Shiprocket may have received and processed it).
 */
export class ShiprocketRequestError extends Error {
  readonly status?: number;
  readonly endpoint: string;
  readonly method: string;
  readonly requestClass: ShiprocketRequestClass;
  readonly ambiguous: boolean;

  constructor(
    message: string,
    opts: {
      status?: number;
      endpoint: string;
      method: string;
      requestClass: ShiprocketRequestClass;
      ambiguous: boolean;
    }
  ) {
    super(message);
    this.name = 'ShiprocketRequestError';
    this.status = opts.status;
    this.endpoint = opts.endpoint;
    this.method = opts.method;
    this.requestClass = opts.requestClass;
    this.ambiguous = opts.ambiguous;
  }
}

/**
 * ShiprocketAuthError: Specific error class for login and token acquisition failures.
 * Tracks whether the failure is retryable (e.g. network blip) or permanent (invalid credentials).
 */
export class ShiprocketAuthError extends Error {
  readonly status?: number;
  readonly retryable: boolean;

  constructor(message: string, opts: { status?: number; retryable: boolean }) {
    super(message);
    this.name = 'ShiprocketAuthError';
    this.status = opts.status;
    this.retryable = opts.retryable;
  }
}

// Internal delay utility for exponential backoff retries
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Calculates exponential backoff delay for idempotent read operations (400ms, 800ms, 1600ms)
const readRetryBackoffMs = (attempt: number) => 400 * Math.pow(2, attempt - 1);

// Maximum number of retry attempts permitted for read requests
const MAX_READ_RETRIES = 3;

/**
 * getShiprocketAuthToken: Retrieves a valid JWT Bearer token for Shiprocket API requests.
 * Logic:
 *  1. Checks in-memory cache with a 5-minute pre-expiration buffer.
 *  2. If expired or `forceRefresh=true`, purges cached token.
 *  3. Authenticates via POST `/auth/login` using configured email and password.
 *  4. Caches the newly issued token for 24 hours.
 */
export const getShiprocketAuthToken = async (forceRefresh = false): Promise<string> => {
  try {
    logger.info('🔐 Getting Shiprocket auth token...');

    const now = new Date();
    const bufferTime = 5 * 60 * 1000; // 5-minute pre-expiration safety window
    if (!forceRefresh && tokenCache && now < new Date(tokenCache.expiry.getTime() - bufferTime)) {
      logger.info('✅ Using cached token');
      return tokenCache.token;
    }

    if (tokenCache) {
      logger.info(forceRefresh ? '🗑️ Forcing token refresh (401 from API)' : '🗑️ Clearing expired token cache');
      tokenCache = null;
    }

    if (SHIPROCKET_CONFIG.TOKEN && !forceRefresh) {
      logger.info('✅ Using configured token');
      tokenCache = {
        token: SHIPROCKET_CONFIG.TOKEN,
        expiry: new Date(Date.now() + 24 * 60 * 60 * 1000)
      };
      return tokenCache.token;
    }

    if (!SHIPROCKET_CONFIG.EMAIL || !SHIPROCKET_CONFIG.PASSWORD) {
      logger.error('❌ Shiprocket credentials not configured');
      throw new ShiprocketAuthError('Shiprocket email or password not configured', { retryable: false });
    }

    logger.info('🔑 Authenticating with Shiprocket using email:', SHIPROCKET_CONFIG.EMAIL);

    const response = await axios.post(
      `${SHIPROCKET_CONFIG.BASE_URL}/auth/login`,
      {
        email: SHIPROCKET_CONFIG.EMAIL,
        password: SHIPROCKET_CONFIG.PASSWORD,
      },
      { timeout: SHIPROCKET_CONFIG.TIMEOUT_MS }
    );

    logger.info('✅ Shiprocket authentication response received');

    const token = response.data.token;

    if (!token) {
      logger.error('❌ No token in response:', response.data);
      throw new ShiprocketAuthError('Failed to obtain Shiprocket authentication token', { retryable: false });
    }

    logger.info('✅ Token obtained and cached');

    tokenCache = {
      token,
      expiry: new Date(Date.now() + 24 * 60 * 60 * 1000)
    };

    return token;
  } catch (error: unknown) {
    if (error instanceof ShiprocketAuthError) {
      throw error;
    }

    const axiosError = error as AxiosError;
    const status = axiosError.response?.status;
    logger.error('❌ Shiprocket authentication error:', {
      status,
      data: axiosError.response?.data,
      message: axiosError.message
    });
    const errorMessage = axiosError.response?.data ?
      JSON.stringify(axiosError.response.data) :
      (axiosError.message || 'Unknown error');

    throw new ShiprocketAuthError(`Shiprocket authentication failed: ${errorMessage}`, {
      status,
      retryable: !axiosError.response,
    });
  }
};

/**
 * makeShiprocketRequest: Robust HTTP transport client for Shiprocket API.
 * Features:
 *  - Automatic JWT token injection into `Authorization: Bearer <token>` header.
 *  - Automatic 401 handling: If API returns 401 Unauthorized, forces token refresh and retries once.
 *  - Boolean query parameter formatting: Converts JavaScript booleans to '1'/'0' required by Shiprocket.
 *  - Exponential backoff retry loop for transient failures on idempotent 'read' requests (429, 5xx, or timeouts).
 *  - Strict error wrapping via `ShiprocketRequestError` with `ambiguous` flag on mutation timeouts.
 */
export const makeShiprocketRequest = async (
  endpoint: string,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'GET',
  data?: unknown,
  options?: { requestClass?: ShiprocketRequestClass }
) => {
  const requestClass: ShiprocketRequestClass = options?.requestClass ?? (method === 'GET' ? 'read' : 'write');

  let hasForcedRefresh = false;
  let forceRefreshNext = false;
  let readAttempt = 0;

   
  while (true) {
    try {
      logger.info(`🚀 Making Shiprocket ${method} request to: ${endpoint} (class=${requestClass})`);

      const token = await getShiprocketAuthToken(forceRefreshNext);
      forceRefreshNext = false;

      const config: AxiosRequestConfig = {
        method,
        url: `${SHIPROCKET_CONFIG.BASE_URL}${endpoint}`,
        timeout: SHIPROCKET_CONFIG.TIMEOUT_MS,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        }
      };

      if (method === 'GET' && data) {
        // Shiprocket expects boolean query parameters as '1' or '0' instead of 'true'/'false'
        const processedData: Record<string, unknown> = {};
        const queryData = data as Record<string, unknown>;
        for (const key in queryData) {
          if (typeof queryData[key] === 'boolean') {
            processedData[key] = queryData[key] ? '1' : '0';
          } else {
            processedData[key] = queryData[key];
          }
        }
        config.params = processedData;
        logger.info('🔍 Query params:', processedData);
      }
      // Handle POST/PUT requests with body data
      else if (method !== 'GET' && data) {
        config.data = data;
        logger.info('📝 Request body:', JSON.stringify(data, null, 2));
      }

      logger.info('🔗 Request URL:', config.url);

      const response = await axios(config);

      logger.info(`✅ Shiprocket ${method} request successful:`, {
        status: response.status,
        endpoint,
        responseSize: JSON.stringify(response.data).length
      });

      return response.data;
    } catch (error: unknown) {

      const isAuthError = error instanceof ShiprocketAuthError;
      const axiosError = isAuthError ? undefined : (error as AxiosError);
      const status = isAuthError ? (error as ShiprocketAuthError).status : axiosError?.response?.status;
      const hasResponse = isAuthError ? false : !!axiosError?.response;
      const message = error instanceof Error ? error.message : 'Unknown error';

      logger.error(`❌ Shiprocket ${method} request failed:`, {
        endpoint,
        requestClass,
        status,
        isAuthError,
        statusText: axiosError?.response?.statusText,
        data: axiosError?.response?.data,
        message,
      });

      // If token expired, clear cache and force fresh login on next loop iteration
      if (status === 401 && !hasForcedRefresh) {
        hasForcedRefresh = true;
        forceRefreshNext = true;
        continue;
      }

      const isRetryableFailure = isAuthError
        ? (error as ShiprocketAuthError).retryable
        : status === 429 || (status !== undefined && status >= 500) || !hasResponse;

      // Automatically retry idempotent read operations using exponential backoff
      if (requestClass === 'read' && isRetryableFailure && readAttempt < MAX_READ_RETRIES) {
        readAttempt++;
        const delay = readRetryBackoffMs(readAttempt);
        logger.warn(`⏳ Retrying Shiprocket GET ${endpoint} (attempt ${readAttempt}/${MAX_READ_RETRIES}) after ${delay}ms`);
        await sleep(delay);
        continue;
      }

      const errorMessage = isAuthError
        ? message
        : axiosError?.response?.data
        ? JSON.stringify(axiosError.response.data)
        : (axiosError?.message || 'Unknown error');

      if (requestClass !== 'read') {
        // Flag ambiguous write failures where Shiprocket may have received the order before timing out
        const ambiguous = !isAuthError && (status === undefined || status >= 500);
        throw new ShiprocketRequestError(`Shiprocket API error: ${errorMessage}`, {
          status,
          endpoint,
          method,
          requestClass,
          ambiguous,
        });
      }

      throw new Error(`Shiprocket API error: ${errorMessage}`);
    }
  }
};