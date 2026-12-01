import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { LucideAngularModule, Sparkles, Plus, X, ArrowRight } from 'lucide-angular';
import { AuthService } from '../../core/services/auth.service';
import { NavbarComponent } from '../../shared/components/navbar/navbar.component';

const SUGGESTED_INTERESTS = [
  'technology', 'music', 'movies', 'gaming', 'books', 'coding',
  'travel', 'science', 'anime', 'fitness', 'design', 'philosophy',
];

@Component({
  selector: 'app-entry',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, NavbarComponent],
  template: `
    <div class="min-h-screen bg-canvas text-text-primary flex flex-col">
      <sc-navbar />

      <main class="flex-1 flex items-center justify-center px-4 py-12">
        <div class="w-full max-w-xl rounded-2xl bg-surface border border-white/10 p-6 sm:p-8 space-y-6 shadow-2xl">
          <div class="space-y-1">
            <div class="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-accent-secondary">
              <lucide-icon [img]="Sparkles" class="w-4 h-4"></lucide-icon>
              <span>Anonymous Identity Setup</span>
            </div>
            <h1 class="text-2xl font-bold">Customize Your Guest Session</h1>
            <p class="text-sm text-text-muted">
              No email or personal info required. Leave nickname blank to receive a random anonymous alias.
            </p>
          </div>

          <div class="space-y-4">
            <div>
              <label for="nickname" class="block text-xs font-semibold uppercase tracking-wider text-text-muted mb-1.5">Optional Nickname</label>
              <input id="nickname" type="text" maxlength="24" placeholder="e.g. CosmicVoyager (leave empty for random)" [ngModel]="nickname()" (ngModelChange)="nickname.set($event)" class="w-full rounded-xl bg-canvas border border-white/10 px-4 py-3 text-sm text-text-primary placeholder:text-text-muted/60 focus:border-accent-primary focus:outline-none" />
            </div>

            <div>
              <label for="language" class="block text-xs font-semibold uppercase tracking-wider text-text-muted mb-1.5">Preferred Language</label>
              <select id="language" [ngModel]="language()" (ngModelChange)="language.set($event)" class="w-full rounded-xl bg-canvas border border-white/10 px-4 py-3 text-sm text-text-primary focus:border-accent-primary focus:outline-none">
                <option value="en">English</option>
                <option value="es">Spanish</option>
                <option value="fr">French</option>
                <option value="de">German</option>
                <option value="hi">Hindi</option>
                <option value="ta">Tamil</option>
                <option value="ja">Japanese</option>
              </select>
            </div>

            <div class="space-y-3">
              <div class="flex items-center justify-between">
                <label for="custom-interest" class="text-xs font-semibold uppercase tracking-wider text-text-muted">Common Interests (Optional, max 10)</label>
                <span class="text-xs text-text-muted">{{ interests().length }}/10</span>
              </div>

              <div class="flex gap-2">
                <input id="custom-interest" type="text" maxlength="24" placeholder="Add an interest and press Enter..." [ngModel]="customTag()" (ngModelChange)="customTag.set($event)" (keyup.enter)="addCustomTag()" class="flex-1 rounded-xl bg-canvas border border-white/10 px-4 py-2.5 text-sm text-text-primary focus:border-accent-primary focus:outline-none" />
                <button type="button" (click)="addCustomTag()" class="rounded-xl bg-white/10 hover:bg-white/15 px-3.5 text-text-primary transition cursor-pointer">
                  <lucide-icon [img]="Plus" class="w-4 h-4"></lucide-icon>
                </button>
              </div>

              @if (interests().length > 0) {
                <div class="flex flex-wrap gap-2">
                  @for (tag of interests(); track tag) {
                    <span class="inline-flex items-center gap-1.5 rounded-full bg-accent-primary/20 border border-accent-primary/40 px-3 py-1 text-xs font-medium text-violet-200">
                      <span>#{{ tag }}</span>
                      <button type="button" (click)="removeTag(tag)" class="hover:text-white cursor-pointer">
                        <lucide-icon [img]="X" class="w-3.5 h-3.5"></lucide-icon>
                      </button>
                    </span>
                  }
                </div>
              }

              <div class="flex flex-wrap gap-2 pt-1">
                @for (tag of suggested; track tag) {
                  <button
                    type="button"
                    (click)="toggleSuggested(tag)"
                    [class]="interests().includes(tag) ? 'bg-accent-secondary/20 border-accent-secondary/50 text-cyan-200' : 'bg-canvas border-white/10 text-text-muted hover:text-text-primary'"
                    class="rounded-full border px-3 py-1 text-xs transition cursor-pointer"
                  >
                    + {{ tag }}
                  </button>
                }
              </div>
            </div>
          </div>

          @if (errorMessage()) {
            <div class="rounded-xl bg-danger/15 border border-danger/40 px-4 py-3 text-sm text-red-300">{{ errorMessage() }}</div>
          }

          <button type="button" [disabled]="submitting()" (click)="onContinue()" class="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-accent-primary hover:bg-violet-500 disabled:opacity-50 transition py-3.5 font-semibold text-white sc-glow-accent cursor-pointer">
            <span>{{ submitting() ? 'Creating Anonymous Session...' : 'Enter StrangerChat' }}</span>
            <lucide-icon [img]="ArrowRight" class="w-4 h-4"></lucide-icon>
          </button>
        </div>
      </main>
    </div>
  `,
})
export class EntryComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly Sparkles = Sparkles; readonly Plus = Plus; readonly X = X; readonly ArrowRight = ArrowRight;
  readonly suggested = SUGGESTED_INTERESTS;

  readonly nickname = signal('');
  readonly language = signal('en');
  readonly customTag = signal('');
  readonly interests = signal<string[]>([]);
  readonly submitting = signal(false);
  readonly errorMessage = signal<string | null>(null);

  addCustomTag(): void {
    const clean = this.customTag().trim().toLowerCase();
    if (clean.length < 2 || this.interests().length >= 10 || !/^[a-z0-9\s-]+$/.test(clean)) return;
    if (!this.interests().includes(clean)) this.interests.update((list) => [...list, clean]);
    this.customTag.set('');
  }

  toggleSuggested(tag: string): void {
    if (this.interests().includes(tag)) { this.removeTag(tag); return; }
    if (this.interests().length >= 10) return;
    this.interests.update((list) => [...list, tag]);
  }

  removeTag(tag: string): void {
    this.interests.update((list) => list.filter((item) => item !== tag));
  }

  onContinue(): void {
    if (this.auth.isAuthenticated()) { void this.router.navigate(['/match']); return; }
    const token = this.auth.ageAssuranceToken();
    if (!token) { void this.router.navigate(['/age-check']); return; }

    this.submitting.set(true);
    this.errorMessage.set(null);
    const trimmedName = this.nickname().trim();

    this.auth
      .createGuestSession({
        ageAssuranceToken: token,
        nickname: trimmedName.length >= 2 ? trimmedName : undefined,
        interests: this.interests(),
        language: this.language(),
      })
      .subscribe({
        next: () => { this.submitting.set(false); void this.router.navigate(['/match']); },
        error: (err: unknown) => {
          this.submitting.set(false);
          if (err instanceof HttpErrorResponse) {
            this.errorMessage.set(err.error?.error?.message || 'Unable to start guest session.');
            return;
          }
          this.errorMessage.set('Connection error while creating guest session.');
        },
      });
  }
}