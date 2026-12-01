import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { NotificationService } from '../services/notification.service';

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const notifications = inject(NotificationService);
  return next(req).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse) {
        const code = error.error?.error?.code as string | undefined;
        const message = error.error?.error?.message as string | undefined;
        if (error.status === 429) notifications.show('Rate Limited', message || 'Please pause briefly.', 'warning');
        else if (code === 'SESSION_REVOKED' || code === 'TOKEN_REUSE_DETECTED') notifications.show('Session Expired', 'Please verify 18+ again to continue.', 'warning', 7000);
        else if (error.status >= 500 && !req.url.includes('/health')) notifications.show('Server Error', 'StrangerChat encountered a temporary issue.', 'error');
      }
      return throwError(() => error);
    })
  );
};