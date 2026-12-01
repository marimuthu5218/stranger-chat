import { Response } from 'express';
import { HTTP_STATUS } from '../constants/http-status';

export interface ResponseMeta {
  requestId: string;
  timestamp: string;
}

export function sendSuccess<T>(
  res: Response,
  data: T,
  statusCode: number = HTTP_STATUS.OK
): Response {
  const requestId = (res.locals.requestId as string) || 'unknown';
  return res.status(statusCode).json({
    success: true,
    data,
    meta: {
      requestId,
      timestamp: new Date().toISOString(),
    } satisfies ResponseMeta,
  });
}