import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { BehaviorSubject, catchError, filter, switchMap, take, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';

let isRefreshing = false;
const refreshedToken$ = new BehaviorSubject<string | null>(null);
const AUTH_SKIP_PATHS = ['/auth/age-verification', '/auth/guest', '/auth/refresh'];

export const authTokenInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const token = auth.accessToken();
  const shouldSkipAttach = AUTH_SKIP_PATHS.some((p) => req.url.includes(p));
  const authReq = token && !shouldSkipAttach ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;

  return next(authReq).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401 || shouldSkipAttach || req.url.includes('/auth/logout')) {
        return throwError(() => error);
      }
      if (!isRefreshing) {
        isRefreshing = true;
        refreshedToken$.next(null);
        return auth.refreshAccessToken().pipe(
          switchMap((session) => {
            isRefreshing = false;
            refreshedToken$.next(session.accessToken);
            return next(req.clone({ setHeaders: { Authorization: `Bearer ${session.accessToken}` } }));
          }),
          catchError((refreshErr) => { isRefreshing = false; auth.clearLocalState(); return throwError(() => refreshErr); })
        );
      }
      return refreshedToken$.pipe(
        filter((newToken): newToken is string => newToken !== null),
        take(1),
        switchMap((newToken) => next(req.clone({ setHeaders: { Authorization: `Bearer ${newToken}` } })))
      );
    })
  );
};