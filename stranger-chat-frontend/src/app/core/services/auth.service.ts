import { computed, inject, Injectable, signal } from '@angular/core';
import { catchError, finalize, Observable, of, tap } from 'rxjs';
import { ApiService } from './api.service';
import { SocketService } from './socket.service';
import {
  AgeVerificationRequest,
  AgeVerificationResponse,
  AuthSessionResponse,
  CreateGuestRequest,
  GuestUser,
} from '../models/auth.model';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ApiService);
  private readonly socket = inject(SocketService);

  private readonly _accessToken = signal<string | null>(null);
  private readonly _ageAssuranceToken = signal<string | null>(null);
  private readonly _currentUser = signal<GuestUser | null>(null);
  private readonly _initialized = signal<boolean>(false);

  readonly accessToken = this._accessToken.asReadonly();
  readonly ageAssuranceToken = this._ageAssuranceToken.asReadonly();
  readonly currentUser = this._currentUser.asReadonly();
  readonly initialized = this._initialized.asReadonly();

  readonly isAuthenticated = computed(() => !!this._accessToken() && !!this._currentUser());
  readonly isAgeVerified = computed(() => !!this._ageAssuranceToken() || this.isAuthenticated());

  restoreSession(): Observable<AuthSessionResponse | null> {
    return this.api.post<AuthSessionResponse>('/auth/refresh', {}).pipe(
      tap((session) => this.applySession(session)),
      catchError(() => { this.clearLocalState(); return of(null); }),
      finalize(() => this._initialized.set(true))
    );
  }

  verifyAgeAndGuidelines(payload: AgeVerificationRequest): Observable<AgeVerificationResponse> {
    return this.api
      .post<AgeVerificationResponse, AgeVerificationRequest>('/auth/age-verification', payload)
      .pipe(tap((res) => this._ageAssuranceToken.set(res.ageAssuranceToken)));
  }

  createGuestSession(payload: CreateGuestRequest): Observable<AuthSessionResponse> {
    return this.api.post<AuthSessionResponse, CreateGuestRequest>('/auth/guest', payload).pipe(
      tap((session) => { this._ageAssuranceToken.set(null); this.applySession(session); })
    );
  }

  refreshAccessToken(): Observable<AuthSessionResponse> {
    return this.api.post<AuthSessionResponse>('/auth/refresh', {}).pipe(tap((s) => this.applySession(s)));
  }

  updateLocalUser(user: GuestUser): void { this._currentUser.set(user); }

  logout(): Observable<{ loggedOut: boolean }> {
    return this.api.post<{ loggedOut: boolean }>('/auth/logout', {}).pipe(
      catchError(() => of({ loggedOut: true })),
      tap(() => this.clearLocalState())
    );
  }

  clearLocalState(): void {
    this.socket.disconnect();
    this._accessToken.set(null);
    this._currentUser.set(null);
  }

  private applySession(session: AuthSessionResponse): void {
    this._accessToken.set(session.accessToken);
    this._currentUser.set(session.user);
    this.socket.connect(session.accessToken);
  }
}