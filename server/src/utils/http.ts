import type { NextFunction, Request, RequestHandler, Response } from "express";

type AsyncHandler = (request: Request, response: Response, next: NextFunction) => Promise<unknown>;

export function asyncHandler(handler: AsyncHandler): RequestHandler {
  return (request, response, next) => {
    void handler(request, response, next).catch(next);
  };
}

export function success(response: Response, data: unknown, message = "Request successful", status = 200) {
  return response.status(status).json({ success: true, message, data, requestId: response.locals.requestId });
}
