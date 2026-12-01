import { Component, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { LucideAngularModule, MessageSquare, Video, XCircle, Sparkles, CheckCircle2, ShieldAlert } from 'lucide-angular';
import { AuthService } from '../../core/services/auth.service';
import { MatchmakingService, MatchMode } from '../../core/services/matchmaking.service';
import { NavbarComponent } from '../../shared/components/navbar/navbar.component';

@Component({
  selector: 'app-matchmaking',
  standalone: true,
  imports: [CommonModule, RouterLink, LucideAngularModule, NavbarComponent],
  template: `
    <div class="min-h-screen bg-canvas text-text-primary flex flex-col">
      <sc-navbar />

      <main class="flex-1 flex items-center justify-center px-4 py-12">
        <div class="w-full max-w-xl rounded-2xl bg-surface border border-white/10 p-6 sm:p-10 text-center space-y-8 shadow-2xl">
          @if (matchmaking.state() === 'searching') {
            <div class="space-y-6">
              <div class="relative mx-auto h-28 w-28 flex items-center justify-center">
                <span class="absolute inset-0 rounded-full bg-accent-primary/25 animate-ping"></span>
                <span class="absolute inset-3 rounded-full bg-accent-secondary/20 animate-pulse"></span>
                <div class="relative h-16 w-16 rounded-full bg-gradient-to-br from-accent-primary to-accent-secondary flex items-center justify-center">
                  <lucide-icon [img]="Sparkles" class="w-8 h-8 text-white"></lucide-icon>
                </div>
              </div>
              <div class="space-y-2">
                <h1 class="text-2xl font-bold">Searching for a Stranger...</h1>
                <p class="text-sm text-text-muted">
                  Matching by shared interests first, then connecting you with the next available adult in
                  <strong class="text-text-primary uppercase">{{ matchmaking.activeMode() }}</strong> mode.
                </p>
              </div>
              <button type="button" (click)="matchmaking.cancelSearch()" class="inline-flex items-center gap-2 rounded-xl bg-canvas hover:bg-white/5 border border-white/15 px-6 py-3 text-sm font-semibold text-text-muted hover:text-text-primary transition cursor-pointer">
                <lucide-icon [img]="XCircle" class="w-4 h-4"></lucide-icon>
                <span>Cancel Search</span>
              </button>
            </div>
          } @else if (matchmaking.state() === 'matched') {
            <div class="space-y-5 py-4">
              <div class="mx-auto h-20 w-20 rounded-full bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center">
                <lucide-icon [img]="CheckCircle2" class="w-10 h-10 text-emerald-400"></lucide-icon>
              </div>
              <h1 class="text-2xl font-bold text-emerald-300">Match Found!</h1>
              @if (matchmaking.currentMatch(); as match) {
                <p class="text-sm text-text-muted">Connecting you with <strong class="text-text-primary">{{ match.peer.nickname }}</strong>...</p>
                @if (match.sharedInterests.length > 0) {
                  <div class="flex flex-wrap justify-center gap-2">
                    @for (tag of match.sharedInterests; track tag) {
                      <span class="rounded-full bg-accent-secondary/20 border border-accent-secondary/40 px-3 py-1 text-xs text-cyan-200">Shared: #{{ tag }}</span>
                    }
                  </div>
                }
              }
            </div>
          } @else {
            <div class="space-y-6">
              <div class="space-y-2">
                <h1 class="text-3xl font-bold">Ready to Meet Someone?</h1>
                <p class="text-sm text-text-muted">Choose text or live peer-to-peer video. You can skip to the next stranger at any time.</p>
              </div>

              @if (auth.currentUser(); as user) {
                <div class="rounded-xl bg-canvas/80 border border-white/10 p-4 text-left space-y-2">
                  <div class="flex items-center justify-between text-xs text-text-muted">
                    <span>Active Interests</span>
                    <a routerLink="/settings" class="text-accent-secondary hover:underline">Edit</a>
                  </div>
                  @if (user.interests.length > 0) {
                    <div class="flex flex-wrap gap-1.5">
                      @for (tag of user.interests; track tag) {
                        <span class="rounded-full bg-accent-primary/20 border border-accent-primary/40 px-2.5 py-0.5 text-xs text-violet-200">#{{ tag }}</span>
                      }
                    </div>
                  } @else {
                    <p class="text-xs text-text-muted">None selected — matching randomly with any adult online.</p>
                  }
                </div>
              }

              <div class="grid sm:grid-cols-2 gap-4">
                <button type="button" (click)="selectMode('text')" [class]="selectedMode() === 'text' ? 'border-accent-primary bg-accent-primary/15' : 'border-white/10 bg-canvas/60 hover:border-white/25'" class="rounded-2xl border p-5 text-left space-y-2 transition cursor-pointer">
                  <lucide-icon [img]="MessageSquare" class="w-6 h-6 text-accent-primary"></lucide-icon>
                  <div class="font-semibold">Text Chat</div>
                  <p class="text-xs text-text-muted">Instant real-time messaging with typing indicators.</p>
                </button>

                <button type="button" (click)="selectMode('video')" [class]="selectedMode() === 'video' ? 'border-accent-secondary bg-accent-secondary/15' : 'border-white/10 bg-canvas/60 hover:border-white/25'" class="rounded-2xl border p-5 text-left space-y-2 transition cursor-pointer">
                  <lucide-icon [img]="Video" class="w-6 h-6 text-accent-secondary"></lucide-icon>
                  <div class="font-semibold">Video &amp; Audio</div>
                  <p class="text-xs text-text-muted">Live P2P WebRTC stream. Camera must show you live.</p>
                </button>
              </div>

              @if (matchmaking.state() === 'timeout') {
                <div class="rounded-xl bg-amber-500/15 border border-amber-500/40 px-4 py-3 text-sm text-amber-200">
                  No stranger matched before timeout. Try again or broaden your interests.
                </div>
              }
              @if (matchmaking.errorMessage()) {
                <div class="rounded-xl bg-danger/15 border border-danger/40 px-4 py-3 text-sm text-red-300">{{ matchmaking.errorMessage() }}</div>
              }

              <button type="button" (click)="onFindStranger()" class="w-full rounded-xl bg-accent-primary hover:bg-violet-500 transition py-4 text-base font-semibold text-white sc-glow-accent cursor-pointer">
                Find Stranger
              </button>

              <div class="flex items-center justify-center gap-2 text-xs text-text-muted">
                <lucide-icon [img]="ShieldAlert" class="w-4 h-4 text-red-400"></lucide-icon>
                <span>18+ only &middot; No nudity or harassment &middot; Do not ask for gender</span>
              </div>
            </div>
          }
        </div>
      </main>
    </div>
  `,
})
export class MatchmakingComponent implements OnInit, OnDestroy {
  readonly auth = inject(AuthService);
  readonly matchmaking = inject(MatchmakingService);
  readonly MessageSquare = MessageSquare; readonly Video = Video; readonly XCircle = XCircle;
  readonly Sparkles = Sparkles; readonly CheckCircle2 = CheckCircle2; readonly ShieldAlert = ShieldAlert;
  readonly selectedMode = signal<MatchMode>('text');

  ngOnInit(): void { this.matchmaking.ensureListeners(); }
  ngOnDestroy(): void { if (this.matchmaking.state() === 'searching') this.matchmaking.cancelSearch(); }
  selectMode(mode: MatchMode): void { this.selectedMode.set(mode); }
  onFindStranger(): void { this.matchmaking.startSearch(this.selectedMode(), this.auth.currentUser()?.interests); }
}