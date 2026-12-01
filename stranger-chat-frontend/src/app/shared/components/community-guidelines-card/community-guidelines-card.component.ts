import { Component, EventEmitter, Input, Output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule, ShieldAlert, Ban, Video, UserX, AlertTriangle, LogOut, CheckCircle2 } from 'lucide-angular';

export interface AgeGateSubmitEvent { birthYear: number; birthMonth: number; birthDay: number; }

@Component({
  selector: 'sc-community-guidelines-card',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  template: `
    <section class="w-full max-w-xl rounded-2xl bg-surface border border-danger/35 shadow-2xl overflow-hidden" aria-labelledby="guidelines-heading">
      <div class="bg-danger/15 border-b border-danger/30 px-6 py-4 flex items-center gap-3">
        <div class="h-10 w-10 rounded-xl bg-danger/20 border border-danger/40 flex items-center justify-center shrink-0">
          <lucide-icon [img]="ShieldAlert" class="w-5 h-5 text-red-400"></lucide-icon>
        </div>
        <div>
          <span class="text-xs font-bold uppercase tracking-wider text-red-400">Adults-Only Platform</span>
          <h2 id="guidelines-heading" class="text-lg font-bold text-text-primary">18+ Community Guidelines &amp; Safety Rules</h2>
        </div>
      </div>

      <div class="p-6 space-y-6">
        <ul class="space-y-3 text-sm text-text-primary">
          <li class="flex items-start gap-3 rounded-xl bg-canvas/70 border border-white/5 p-3">
            <lucide-icon [img]="AlertTriangle" class="w-5 h-5 text-red-400 shrink-0 mt-0.5"></lucide-icon>
            <span><strong class="text-red-400">18+</strong> You must be 18 or older.</span>
          </li>
          <li class="flex items-start gap-3 rounded-xl bg-canvas/70 border border-white/5 p-3">
            <lucide-icon [img]="Ban" class="w-5 h-5 text-red-400 shrink-0 mt-0.5"></lucide-icon>
            <span>No nudity, hate speech, or harassment.</span>
          </li>
          <li class="flex items-start gap-3 rounded-xl bg-canvas/70 border border-white/5 p-3">
            <lucide-icon [img]="Video" class="w-5 h-5 text-accent-secondary shrink-0 mt-0.5"></lucide-icon>
            <span>Your camera must show you, live.</span>
          </li>
          <li class="flex items-start gap-3 rounded-xl bg-canvas/70 border border-white/5 p-3">
            <lucide-icon [img]="UserX" class="w-5 h-5 text-accent-primary shrink-0 mt-0.5"></lucide-icon>
            <span>Do not ask for gender &mdash; this is not a dating site.</span>
          </li>
          <li class="flex items-start gap-3 rounded-xl bg-danger/10 border border-danger/30 p-3">
            <lucide-icon [img]="ShieldAlert" class="w-5 h-5 text-red-400 shrink-0 mt-0.5"></lucide-icon>
            <span class="font-semibold text-red-300">Violators will be banned.</span>
          </li>
        </ul>

        @if (showVerificationControls) {
          <div class="space-y-3 pt-2 border-t border-white/10">
            <label class="block text-xs font-semibold uppercase tracking-wider text-text-muted">Date of Birth Verification (Not Stored Permanently)</label>
            <div class="grid grid-cols-3 gap-3">
              <div>
                <label class="block text-xs text-text-muted mb-1" for="dob-month">Month</label>
                <select id="dob-month" [ngModel]="birthMonth()" (ngModelChange)="birthMonth.set(+$event)" class="w-full rounded-xl bg-canvas border border-white/10 px-3 py-2.5 text-sm text-text-primary focus:border-accent-primary focus:outline-none">
                  <option [value]="0" disabled>MM</option>
                  @for (m of months; track m) { <option [value]="m">{{ m.toString().padStart(2, '0') }}</option> }
                </select>
              </div>
              <div>
                <label class="block text-xs text-text-muted mb-1" for="dob-day">Day</label>
                <select id="dob-day" [ngModel]="birthDay()" (ngModelChange)="birthDay.set(+$event)" class="w-full rounded-xl bg-canvas border border-white/10 px-3 py-2.5 text-sm text-text-primary focus:border-accent-primary focus:outline-none">
                  <option [value]="0" disabled>DD</option>
                  @for (d of days; track d) { <option [value]="d">{{ d.toString().padStart(2, '0') }}</option> }
                </select>
              </div>
              <div>
                <label class="block text-xs text-text-muted mb-1" for="dob-year">Year</label>
                <input id="dob-year" type="number" min="1900" [max]="currentYear" placeholder="YYYY" [ngModel]="birthYear()" (ngModelChange)="birthYear.set($event ? +$event : null)" class="w-full rounded-xl bg-canvas border border-white/10 px-3 py-2.5 text-sm text-text-primary focus:border-accent-primary focus:outline-none" />
              </div>
            </div>

            @if (errorMessage) {
              <div class="rounded-xl bg-danger/15 border border-danger/40 px-4 py-3 text-sm text-red-300">{{ errorMessage }}</div>
            }

            <div class="flex flex-col sm:flex-row gap-3 pt-2">
              <button type="button" [disabled]="submitting || !isFormComplete()" (click)="onConfirm()" class="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-accent-primary hover:bg-violet-500 disabled:opacity-45 disabled:cursor-not-allowed transition px-5 py-3 text-sm font-bold tracking-wide text-white cursor-pointer">
                <lucide-icon [img]="CheckCircle2" class="w-4 h-4"></lucide-icon>
                <span>{{ submitting ? 'VERIFYING...' : 'I AM 18+ | CONTINUE' }}</span>
              </button>
              <button type="button" (click)="exit.emit()" class="sm:w-36 inline-flex items-center justify-center gap-2 rounded-xl bg-canvas hover:bg-white/5 border border-white/15 transition px-5 py-3 text-sm font-semibold text-text-muted hover:text-text-primary cursor-pointer">
                <lucide-icon [img]="LogOut" class="w-4 h-4"></lucide-icon>
                <span>EXIT</span>
              </button>
            </div>
          </div>
        }
      </div>
    </section>
  `,
})
export class CommunityGuidelinesCardComponent {
  @Input() showVerificationControls = true;
  @Input() submitting = false;
  @Input() errorMessage: string | null = null;
  @Output() confirmed = new EventEmitter<AgeGateSubmitEvent>();
  @Output() exit = new EventEmitter<void>();

  readonly ShieldAlert = ShieldAlert; readonly Ban = Ban; readonly Video = Video;
  readonly UserX = UserX; readonly AlertTriangle = AlertTriangle; readonly LogOut = LogOut; readonly CheckCircle2 = CheckCircle2;
  readonly currentYear = new Date().getUTCFullYear();
  readonly months = Array.from({ length: 12 }, (_, i) => i + 1);
  readonly days = Array.from({ length: 31 }, (_, i) => i + 1);
  readonly birthMonth = signal<number>(0);
  readonly birthDay = signal<number>(0);
  readonly birthYear = signal<number | null>(null);

  isFormComplete(): boolean {
    const year = this.birthYear();
    return this.birthMonth() >= 1 && this.birthDay() >= 1 && year !== null && year >= 1900;
  }

  onConfirm(): void {
    const year = this.birthYear();
    if (!this.isFormComplete() || year === null) return;
    this.confirmed.emit({ birthYear: year, birthMonth: this.birthMonth(), birthDay: this.birthDay() });
  }
}