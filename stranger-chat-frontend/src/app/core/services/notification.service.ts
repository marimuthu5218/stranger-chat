import { DestroyRef, effect, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from './auth.service';
import { SocketService } from './socket.service';

export type ToastVariant = 'info' | 'success' | 'warning' | 'error';
export interface ToastItem { id: string; title: string; message: string; variant: ToastVariant; }

@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly auth = inject(AuthService);
  private readonly socket = inject(SocketService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly _toasts = signal<ToastItem[]>([]);
  readonly toasts = this._toasts.asReadonly();
  private initialized = false;
  private hadConnectedOnce = false;

  initGlobalListeners(): void {
    if (this.initialized) return;
    this.initialized = true;

    effect(() => {
      const state = this.socket.connectionState();
      if (state === 'connected') {
        if (this.hadConnectedOnce) this.show('Reconnected', 'Live connection restored.', 'success');
        this.hadConnectedOnce = true;
      } else if (state === 'disconnected' && this.hadConnectedOnce && this.auth.isAuthenticated()) {
        this.show('Connection Lost', 'Trying to reconnect to StrangerChat...', 'warning');
      }
    });

    this.socket.on<{ peer?: { nickname?: string } }>('match:found').pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((payload) => {
        this.show('Match Found', `Connected with ${payload.peer?.nickname || 'a stranger'}.`, 'success');
        this.playChimeIfEnabled();
      });

    this.socket.on<{ reason?: string; endedBySelf?: boolean }>('match:ended').pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((payload) => {
        if (payload.endedBySelf) return;
        if (payload.reason === 'partner_disconnected') this.show('Stranger Disconnected', 'Your partner lost connection.', 'info');
        else if (payload.reason === 'moderation') this.show('Safety Notice', 'Conversation ended by moderation.', 'warning');
      });

    this.socket.on<{ code?: string; message?: string }>('error').pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((err) => {
        if (err.code === 'PERMANENT_BAN' || err.code === 'TEMPORARY_SUSPENSION') {
          this.show('Session Suspended', err.message || 'Account restricted.', 'error', 9000);
          return;
        }
        if (err.message) this.show('Notice', err.message, 'warning');
      });
  }

  show(title: string, message: string, variant: ToastVariant = 'info', durationMs: number = 4500): void {
    const id = crypto.randomUUID();
    this._toasts.update((list) => [...list.slice(-3), { id, title, message, variant }]);
    setTimeout(() => this.dismiss(id), durationMs);
  }

  dismiss(id: string): void { this._toasts.update((list) => list.filter((i) => i.id !== id)); }

  private playChimeIfEnabled(): void {
    const enabled = this.auth.currentUser()?.privacySettings.soundNotifications ?? true;
    if (!enabled || typeof window === 'undefined' || !('AudioContext' in window)) return;
    try {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    } catch { /* ignore autoplay restriction */ }
  }
}