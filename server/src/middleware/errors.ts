import { randomUUID } from "node:crypto";
import type { ErrorRequestHandler, RequestHandler } from "express";
import { Prisma } from "../generated/prisma/client.js";
import { AppError } from "../errors/app-error.js";

export const assignRequestId: RequestHandler = (_request, response, next) => {
  response.locals.requestId = randomUUID();
  next();
};

export const notFound: RequestHandler = (_request, _response, next) => {
  next(new AppError(404, "NOT_FOUND", "The requested endpoint was not found."));
};

export const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
  void _next;
  const requestId = response.locals.requestId ?? randomUUID();
  if (error instanceof AppError) {
    response.status(error.status).json({
      success: false,
      message: error.message,
      code: error.code,
      ...(error.details ? { details: error.details } : {}),
      requestId,
    });
    return;
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    response.status(409).json({
      success: false,
      message: "A record with one of these details already exists.",
      code: "DUPLICATE_RECORD",
      requestId,
    });
    return;
  }
  if (error instanceof SyntaxError && "body" in error) {
    response.status(400).json({
      success: false,
      message: "Request body must contain valid JSON.",
      code: "INVALID_JSON",
      requestId,
    });
    return;
  }
  const errorType = error instanceof Error ? error.name : "UnknownError";
  console.error(`[${requestId}] Unhandled API error: ${errorType}`);
  response.status(500).json({
    success: false,
    message: "An unexpected server error occurred.",
    code: "INTERNAL_ERROR",
    requestId,
  });
};
