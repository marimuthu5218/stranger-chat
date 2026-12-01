import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { LucideAngularModule, Shield, Ban, Flag, Trash2, ArrowLeft, Send } from 'lucide-angular';
import { ApiService } from '../../core/services/api.service';
import { NavbarComponent } from '../../shared/components/navbar/navbar.component';
import { CommunityGuidelinesCardComponent } from '../../shared/components/community-guidelines-card/community-guidelines-card.component';

interface BlockedEntry { blockedUserId: string; createdAt: string; }
interface ReportHistoryItem { id: string; reason: string; status: string; createdAt: string; reviewedAt: string | null; }

@Component({
  selector: 'app-safety',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, LucideAngularModule, NavbarComponent, CommunityGuidelinesCardComponent],
  template: `
    <div class="min-h-screen bg-canvas text-text-primary flex flex-col">
      <sc-navbar />

      <main class="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div class="flex flex-wrap items-center justify-between gap-4">
          <div class="flex items-center gap-3">
            <div class="h-10 w-10 rounded-xl bg-accent-primary/15 border border-accent-primary/30 flex items-center justify-center">
              <lucide-icon [img]="Shield" class="w-5 h-5 text-accent-primary"></lucide-icon>
            </div>
            <div>
              <h1 class="text-2xl font-bold">Safety Center</h1>
              <p class="text-sm text-text-muted">Manage blocked strangers, track reports, and submit enforcement appeals.</p>
            </div>
          </div>

          <a routerLink="/match" class="inline-flex items-center gap-2 rounded-xl bg-surface hover:bg-surface-elevated border border-white/10 px-4 py-2 text-sm transition">
            <lucide-icon [img]="ArrowLeft" class="w-4 h-4"></lucide-icon>
            <span>Back to Match</span>
          </a>
        </div>

        <div class="grid lg:grid-cols-2 gap-6 items-start">
          <section class="rounded-2xl bg-surface border border-white/10 p-6 space-y-4">
            <div class="flex items-center gap-2">
              <lucide-icon [img]="Ban" class="w-5 h-5 text-red-400"></lucide-icon>
              <h2 class="text-lg font-semibold">Blocked Users ({{ blocked().length }})</h2>
            </div>

            @if (blocked().length === 0) {
              <p class="text-sm text-text-muted">You have not blocked any strangers in this session.</p>
            } @else {
              <ul class="space-y-2.5">
                @for (item of blocked(); track item.blockedUserId) {
                  <li class="flex items-center justify-between rounded-xl bg-canvas border border-white/5 px-4 py-3">
                    <div>
                      <p class="text-xs font-mono text-text-primary">{{ item.blockedUserId }}</p>
                      <p class="text-[11px] text-text-muted">Blocked {{ item.createdAt | date: 'medium' }}</p>
                    </div>
                    <button type="button" (click)="onUnblock(item.blockedUserId)" class="inline-flex items-center gap-1.5 rounded-lg bg-white/5 hover:bg-white/10 px-3 py-1.5 text-xs text-text-muted hover:text-text-primary transition cursor-pointer">
                      <lucide-icon [img]="Trash2" class="w-3.5 h-3.5"></lucide-icon>
                      <span>Unblock</span>
                    </button>
                  </li>
                }
              </ul>
            }
          </section>

          <section class="rounded-2xl bg-surface border border-white/10 p-6 space-y-4">
            <div class="flex items-center gap-2">
              <lucide-icon [img]="Flag" class="w-5 h-5 text-amber-400"></lucide-icon>
              <h2 class="text-lg font-semibold">Your Report History ({{ reports().length }})</h2>
            </div>

            @if (reports().length === 0) {
              <p class="text-sm text-text-muted">No reports submitted during this anonymous session.</p>
            } @else {
              <ul class="space-y-2.5">
                @for (rep of reports(); track rep.id) {
                  <li class="rounded-xl bg-canvas border border-white/5 px-4 py-3 flex items-center justify-between gap-3">
                    <div>
                      <p class="text-sm font-medium capitalize">{{ formatLabel(rep.reason) }}</p>
                      <p class="text-[11px] text-text-muted">{{ rep.createdAt | date: 'medium' }}</p>
                    </div>
                    <span class="rounded-full bg-accent-secondary/15 border border-accent-secondary/35 px-2.5 py-0.5 text-[11px] font-medium text-cyan-200 uppercase">
                      {{ formatLabel(rep.status) }}
                    </span>
                  </li>
                }
              </ul>
            }
          </section>
        </div>

        <div class="grid lg:grid-cols-2 gap-6 items-start">
          <section class="rounded-2xl bg-surface border border-white/10 p-6 space-y-4">
            <h2 class="text-lg font-semibold">Submit a Moderation Appeal</h2>
            <p class="text-xs text-text-muted leading-relaxed">If your session received a temporary suspension or ban in error, enter your reference Ban ID and explanation for human review.</p>

            <input type="text" placeholder="Ban Reference ID (24-char hex)" [ngModel]="appealBanId()" (ngModelChange)="appealBanId.set($event)" class="w-full rounded-xl bg-canvas border border-white/10 px-4 py-2.5 text-sm text-text-primary focus:border-accent-primary focus:outline-none" />
            <textarea rows="3" maxlength="1000" placeholder="Explain why this enforcement action should be reviewed..." [ngModel]="appealMessage()" (ngModelChange)="appealMessage.set($event)" class="w-full rounded-xl bg-canvas border border-white/10 px-4 py-2.5 text-sm text-text-primary focus:border-accent-primary focus:outline-none"></textarea>

            @if (appealFeedback()) { <p class="text-xs text-emerald-300">{{ appealFeedback() }}</p> }
            @if (appealError()) { <p class="text-xs text-red-300">{{ appealError() }}</p> }

            <button type="button" (click)="onSubmitAppeal()" class="inline-flex items-center gap-2 rounded-xl bg-accent-primary hover:bg-violet-500 transition px-5 py-2.5 text-sm font-semibold text-white cursor-pointer">
              <lucide-icon [img]="Send" class="w-4 h-4"></lucide-icon>
              <span>Submit Appeal</span>
            </button>
          </section>

          <sc-community-guidelines-card [showVerificationControls]="false" />
        </div>
      </main>
    </div>
  `,
})
export class SafetyComponent implements OnInit {
  private readonly api = inject(ApiService);
  readonly Shield = Shield; readonly Ban = Ban; readonly Flag = Flag;
  readonly Trash2 = Trash2; readonly ArrowLeft = ArrowLeft; readonly Send = Send;

  readonly blocked = signal<BlockedEntry[]>([]);
  readonly reports = signal<ReportHistoryItem[]>([]);
  readonly appealBanId = signal('');
  readonly appealMessage = signal('');
  readonly appealFeedback = signal<string | null>(null);
  readonly appealError = signal<string | null>(null);

  ngOnInit(): void {
    this.api.get<{ blocked: BlockedEntry[] }>('/users/blocked').subscribe({ next: ({ blocked }) => this.blocked.set(blocked) });
    this.api.get<{ reports: ReportHistoryItem[] }>('/reports/mine').subscribe({ next: ({ reports }) => this.reports.set(reports) });
  }

  formatLabel(value: string): string { return value.replace(/_/g, ' '); }

  onUnblock(userId: string): void {
    this.api.delete(`/blocks/${userId}`).subscribe({
      next: () => this.blocked.update((list) => list.filter((e) => e.blockedUserId !== userId)),
    });
  }

  onSubmitAppeal(): void {
    this.appealFeedback.set(null);
    this.appealError.set(null);
    this.api
      .post('/reports/appeals', { banId: this.appealBanId().trim(), message: this.appealMessage().trim() })
      .subscribe({
        next: () => { this.appealFeedback.set('Appeal logged and queued for human moderation review.'); this.appealBanId.set(''); this.appealMessage.set(''); },
        error: (err: unknown) => {
          if (err instanceof HttpErrorResponse) { this.appealError.set(err.error?.error?.message || 'Unable to submit appeal.'); return; }
          this.appealError.set('Network error while submitting appeal.');
        },
      });
  }
}