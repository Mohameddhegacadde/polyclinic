/** Errors are normalised by the axios interceptor to `{ message, errors? }`. */
export interface ApiError {
    message?: string;
    errors?: Record<string, string[]>;
    [key: string]: unknown;
}

export const errorMessage = (err: unknown, fallback = "Something went wrong. Please try again.") =>
    (err as ApiError)?.message || fallback;

/** First message per field, for showing under inputs. */
export const fieldErrors = (err: unknown): Record<string, string> =>
    Object.fromEntries(Object.entries((err as ApiError)?.errors ?? {}).map(([k, v]) => [k, Array.isArray(v) ? v[0] : String(v)]));
