/** One window for every rate limit: 60 seconds. */
export const RATE_LIMIT_WINDOW_MS = 60_000;

/** Global default: 100 requests per 60 seconds per client. */
export const GLOBAL_RATE_LIMIT = 100;

/** Login route: 5 attempts per 60 seconds. */
export const LOGIN_RATE_LIMIT = 5;

/** Write routes (POST, PATCH, DELETE): 30 requests per 60 seconds. */
export const WRITE_RATE_LIMIT = 30;

/** Poster upload route: 10 requests per 60 seconds. */
export const UPLOAD_RATE_LIMIT = 10;
