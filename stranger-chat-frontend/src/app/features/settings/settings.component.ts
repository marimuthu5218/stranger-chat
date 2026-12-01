import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LucideAngularModule, Save, RefreshCw, ArrowLeft } from 'lucide-angular';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { GuestUser } from '../../core/models/auth.model';
import { NavbarComponent } from '../../shared/components/navbar/navbar.component';
import { AvatarComponent } from '../../shared/components/avatar/avatar.component';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, LucideAngularModule, NavbarComponent, AvatarComponent],
  template: `
    <div class="min-h-screen bg-canvas text-text-primary flex flex-col">
      <sc-navbar />

      <main class="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div class="flex items-center justify-between">
          <div>
            <h1 class="text-2xl font-bold">Profile &amp; Privacy Settings</h1>
            <p class="text-sm text-text-muted">Adjust your anonymous identity, interests, and call privacy.</p>
          </div>
          <a routerLink="/match" class="inline-flex items-center gap-2 rounded-xl bg-surface hover:bg-surface-elevated border border-white/10 px-4 py-2 text-sm text-text-primary transition">
            <lucide-icon [img]="ArrowLeft" class="w-4 h-4"></lucide-icon>
            <span>Back to Match</span>
          </a>
        </div>

        <section class="rounded-2xl bg-surface border border-white/10 p-6 space-y-6">
          <div class="flex items-center gap-4">
            <sc-avatar [seed]="avatarSeed()" [nickname]="nickname()" size="lg" />
            <div class="space-y-1">
              <p class="text-sm font-semibold">{{ nickname() || 'Guest' }}</p>
              <button type="button" (click)="randomizeAvatar()" class="inline-flex items-center gap-1.5 text-xs text-accent-secondary hover:underline cursor-pointer">
                <lucide-icon [img]="RefreshCw" class="w-3.5 h-3.5"></lucide-icon>
                <span>Regenerate Avatar Theme</span>
              </button>
            </div>
          </div>

          <div class="grid sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-text-muted mb-1.5">Nickname</label>
              <input type="text" maxlength="24" [ngModel]="nickname()" (ngModelChange)="nickname.set($event)" class="w-full rounded-xl bg-canvas border border-white/10 px-4 py-2.5 text-sm text-text-primary focus:border-accent-primary focus:outline-none" />
            </div>
            <div>
              <label class="block text-xs font-semibold uppercase tracking-wider text-text-muted mb-1.5">Language</label>
              <select [ngModel]="language()" (ngModelChange)="language.set($event)" class="w-full rounded-xl bg-canvas border border-white/10 px-4 py-2.5 text-sm text-text-primary focus:border-accent-primary focus:outline-none">
                <option value="en">English</option>
                <option value="es">Spanish</option>
                <option value="fr">French</option>
                <option value="de">German</option>
                <option value="hi">Hindi</option>
                <option value="ta">Tamil</option>
                <option value="ja">Japanese</option>
              </select>
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold uppercase tracking-wider text-text-muted mb-1.5">Interests (comma-separated, max 10)</label>
            <input type="text" [ngModel]="interestsInput()" (ngModelChange)="interestsInput.set($event)" placeholder="technology, music, gaming" class="w-full rounded-xl bg-canvas border border-white/10 px-4 py-2.5 text-sm text-text-primary focus:border-accent-primary focus:outline-none" />
          </div>

          <div class="space-y-3 pt-2 border-t border-white/10">
            <h2 class="text-sm font-semibold">Privacy &amp; Notification Controls</h2>
            <label class="flex items-center justify-between rounded-xl bg-canvas/70 border border-white/5 px-4 py-3 cursor-pointer">
              <span class="text-sm">Allow WebRTC video matchmaking</span>
              <input type="checkbox" [ngModel]="allowVideoCalls()" (ngModelChange)="allowVideoCalls.set($event)" class="h-4 w-4 accent-violet-500" />
            </label>
            <label class="flex items-center justify-between rounded-xl bg-canvas/70 border border-white/5 px-4 py-3 cursor-pointer">
              <span class="text-sm">Share live typing indicator with partner</span>
              <input type="checkbox" [ngModel]="showTypingIndicator()" (ngModelChange)="showTypingIndicator.set($event)" class="h-4 w-4 accent-violet-500" />
            </label>
            <label class="flex items-center justify-between rounded-xl bg-canvas/70 border border-white/5 px-4 py-3 cursor-pointer">
              <span class="text-sm">Enable sound notifications on match found</span>
              <input type="checkbox" [ngModel]="soundNotifications()" (ngModelChange)="soundNotifications.set($event)" class="h-4 w-4 accent-violet-500" />
            </label>
          </div>

          @if (feedback()) {
            <div class="rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-4 py-2.5 text-sm text-emerald-300">{{ feedback() }}</div>
          }

          <button type="button" [disabled]="saving()" (click)="onSave()" class="inline-flex items-center gap-2 rounded-xl bg-accent-primary hover:bg-violet-500 disabled:opacity-50 transition px-6 py-3 text-sm font-semibold text-white cursor-pointer">
            <lucide-icon [img]="Save" class="w-4 h-4"></lucide-icon>
            <span>{{ saving() ? 'Saving...' : 'Save Settings' }}</span>
          </button>
        </section>
      </main>
    </div>
  `,
})
export class SettingsComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);

  readonly Save = Save; readonly RefreshCw = RefreshCw; readonly ArrowLeft = ArrowLeft;
  readonly nickname = signal(''); readonly avatarSeed = signal('default'); readonly language = signal('en');
  readonly interestsInput = signal(''); readonly allowVideoCalls = signal(true);
  readonly showTypingIndicator = signal(true); readonly soundNotifications = signal(true);
  readonly saving = signal(false); readonly feedback = signal<string | null>(null);

  ngOnInit(): void {
    this.api.get<{ user: GuestUser }>('/users/me').subscribe({
      next: ({ user }) => { this.auth.updateLocalUser(user); this.hydrate(user); },
    });
  }

  randomizeAvatar(): void { this.avatarSeed.set(Math.random().toString(36).slice(2, 12)); }

  onSave(): void {
    this.saving.set(true);
    this.feedback.set(null);
    const parsedInterests = this.interestsInput().split(',').map((s) => s.trim().toLowerCase()).filter((s) => s.length >= 2).slice(0, 10);

    this.api
      .patch<{ user: GuestUser }>('/users/me', {
        nickname: this.nickname().trim(),
        avatarSeed: this.avatarSeed(),
        language: this.language(),
        interests: parsedInterests,
        privacySettings: {
          allowVideoCalls: this.allowVideoCalls(),
          showTypingIndicator: this.showTypingIndicator(),
          soundNotifications: this.soundNotifications(),
        },
      })
      .subscribe({
        next: ({ user }) => { this.auth.updateLocalUser(user); this.hydrate(user); this.saving.set(false); this.feedback.set('Profile and privacy settings saved.'); },
        error: () => this.saving.set(false),
      });
  }

  private hydrate(user: GuestUser): void {
    this.nickname.set(user.nickname); this.avatarSeed.set(user.avatarSeed); this.language.set(user.language);
    this.interestsInput.set(user.interests.join(', '));
    this.allowVideoCalls.set(user.privacySettings.allowVideoCalls);
    this.showTypingIndicator.set(user.privacySettings.showTypingIndicator);
    this.soundNotifications.set(user.privacySettings.soundNotifications);
  }
}