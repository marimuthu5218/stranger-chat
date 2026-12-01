import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { SocketService } from './socket.service';

export type MatchMode = 'text' | 'video';
export type MatchState = 'idle' | 'searching' | 'matched' | 'timeout';

export interface ActiveMatch {
  conversationId: string;
  mode: MatchMode;
  peer: { guestId: string; nickname: string; avatarSeed: string };
  sharedInterests: string[];
  isInitiator: boolean;
}

@Injectable({ providedIn: 'root' })
export class MatchmakingService {
  private readonly socket = inject(SocketService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly state = signal<MatchState>('idle');
  readonly activeMode = signal<MatchMode>('text');
  readonly currentMatch = signal<ActiveMatch | null>(null);
  readonly errorMessage = signal<string | null>(null);
  private listenersBound = false;

  ensureListeners(): void {
    if (this.listenersBound) return;
    this.listenersBound = true;

    this.socket.on<{ mode: MatchMode }>('match:waiting').pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ mode }) => { this.activeMode.set(mode); this.state.set('searching'); });

    this.socket.on<ActiveMatch>('match:found').pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((match) => {
        this.currentMatch.set(match);
        this.state.set('matched');
        this.errorMessage.set(null);
        const targetRoute = match.mode === 'video' ? '/video' : '/chat';
        setTimeout(() => void this.router.navigate([targetRoute, match.conversationId]), 700);
      });

    this.socket.on<{ reason: string }>('match:ended').pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ reason }) => { if (reason === 'timeout' && this.state() === 'searching') this.state.set('timeout'); });

    this.socket.on<{ code: string; message: string }>('error').pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((err) => { this.errorMessage.set(err.message); if (this.state() === 'searching') this.state.set('idle'); });
  }

  startSearch(mode: MatchMode, interests?: string[]): void {
    this.ensureListeners();
    this.errorMessage.set(null);
    this.activeMode.set(mode);
    this.state.set('searching');
    this.socket.emit('match:find', { mode, interests });
  }

  cancelSearch(): void { this.socket.emit('match:cancel', {}); this.state.set('idle'); }
  clearMatch(): void { this.currentMatch.set(null); this.state.set('idle'); }
}