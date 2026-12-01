import { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { AppError } from '../shared/errors/app-error';
import { HTTP_STATUS } from '../shared/constants/http-status';
import { logger } from '../shared/utils/logger';
import { env } from '../config/env.config';

export function notFoundMiddleware(req: Request, _res: Response, next: NextFunction): void {
  next(
    new AppError(
      `Route ${req.method} ${req.originalUrl} not found`,
      HTTP_STATUS.NOT_FOUND,
      'ROUTE_NOT_FOUND'
    )
  );
}

export function errorMiddleware(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction
): Response {
  const requestId = (res.locals.requestId as string) || 'unknown';
  let statusCode: number = HTTP_STATUS.INTERNAL_SERVER_ERROR;
  let code = 'INTERNAL_SERVER_ERROR';
  let message = 'An unexpected error occurred';
  let details: Array<{ field?: string; message: string }> = [];

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    code = err.code;
    message = err.message;
    details = err.details;
  } else if (err instanceof mongoose.Error.CastError) {
    statusCode = HTTP_STATUS.BAD_REQUEST;
    code = 'INVALID_IDENTIFIER';
    message = `Invalid identifier format for field "${err.path}"`;
  } else if (err instanceof mongoose.Error.ValidationError) {
    statusCode = HTTP_STATUS.BAD_REQUEST;
    code = 'DATABASE_VALIDATION_ERROR';
    message = 'Data validation failed';
    details = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message,
    }));
  } else if ((err as { code?: number }).code === 11000) {
    statusCode = HTTP_STATUS.CONFLICT;
    code = 'DUPLICATE_RESOURCE';
    message = 'Resource already exists';
  }

  const logPayload = {
    requestId,
    method: req.method,
    path: req.originalUrl,
    statusCode,
    code,
    err: statusCode >= 500 ? err : undefined,
  };

  if (statusCode >= 500) {
    logger.error(logPayload, err.message);
  } else {
    logger.warn(logPayload, message);
  }

  return res.status(statusCode).json({
    success: false,
    error: {
      code,
      message: statusCode >= 500 && env.IS_PROD ? 'Internal server error' : message,
      details,
    },
    meta: {
      requestId,
      timestamp: new Date().toISOString(),
    },
  });
}