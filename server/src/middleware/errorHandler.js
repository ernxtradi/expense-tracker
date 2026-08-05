// Centralized error + 404 handling. Controllers/services throw; these translate
// into JSON responses. Use `httpError(status, message)` to signal a client error.
import { env } from '../config/env.js';

export function httpError(status, message, details) {
  const err = new Error(message);
  err.status = status;
  if (details) err.details = details;
  return err;
}

export function notFound(req, res, next) {
  next(httpError(404, `Not found: ${req.method} ${req.originalUrl}`));
}

// eslint-disable-next-line no-unused-vars -- Express requires the 4-arg signature.
export function errorHandler(err, req, res, next) {
  const status = err.status || 500;
  // Mongoose validation errors -> 400 with field details.
  if (err.name === 'ValidationError') {
    return res.status(400).json({
      error: 'Validation failed',
      details: Object.fromEntries(
        Object.entries(err.errors).map(([k, v]) => [k, v.message]),
      ),
    });
  }
  if (status >= 500 && !env.isTest) {
    // eslint-disable-next-line no-console
    console.error(err);
  }
  res.status(status).json({
    error: err.message || 'Internal server error',
    ...(err.details ? { details: err.details } : {}),
  });
}
