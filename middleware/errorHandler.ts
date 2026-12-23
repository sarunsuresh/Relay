import type { ErrorRequestHandler, RequestHandler } from "express";

// Only explicitly public messages and fields may cross the HTTP boundary.
export class HttpError extends Error {
  readonly status: number;
  readonly details: Record<string, unknown>;

  constructor(status: number, message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export const notFound: RequestHandler = (_req, _res, next) => {
  next(new HttpError(404, "Route not found"));
};

const errorCodes: Record<number, string> = {
  400: "BAD_REQUEST",
  401: "UNAUTHORIZED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  405: "METHOD_NOT_ALLOWED",
  409: "CONFLICT",
  413: "PAYLOAD_TOO_LARGE",
  415: "UNSUPPORTED_MEDIA_TYPE",
  429: "RATE_LIMIT_EXCEEDED",
  500: "INTERNAL_ERROR",
  502: "DELIVERY_FAILED",
  503: "SERVICE_UNAVAILABLE",
  504: "DESTINATION_TIMEOUT",
};

export function methodNotAllowed(allowed: string): RequestHandler {
  return (req, res) => {
    res.set("Allow", allowed + ", OPTIONS");
    if (req.method === "OPTIONS") return res.sendStatus(204);
    throw new HttpError(405, "Method not allowed");
  };
}

function publicError(error: unknown): HttpError {
  if (error instanceof HttpError) return error;
  if (error instanceof DOMException && error.name === "TimeoutError") {
    return new HttpError(504, "Destination timed out");
  }
  if (error && typeof error === "object" && "code" in error &&
      ["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "57P01", "57P03", "53300", "08006"].includes(String(error.code))) {
    return new HttpError(503, "Service temporarily unavailable");
  }
  if (error && typeof error === "object" && "type" in error && error.type === "entity.parse.failed") {
    return new HttpError(400, "Malformed JSON");
  }
  if (error && typeof error === "object" && "status" in error) {
    switch (error.status) {
      case 400: return new HttpError(400, "Invalid request");
      case 413: return new HttpError(413, "Request body too large");
      case 415: return new HttpError(415, "Unsupported media type");
    }
  }
  return new HttpError(500, "Internal server error");
}

export const handleError: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) return next(err);
  const error = publicError(err);
  const id = res.getHeader("X-Request-ID");
  if (error.status === 500 || error.status === 503) {
    const code = typeof err?.code === "string" && /^[A-Z0-9_]{3,32}$/.test(err.code) ? err.code : "UNEXPECTED";
    console.error(id, code);
  }
  res.status(error.status).json({
    ...error.details,
    error: error.message,
    code: errorCodes[error.status],
    requestId: id,
  });
};
