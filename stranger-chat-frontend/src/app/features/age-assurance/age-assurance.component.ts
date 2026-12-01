import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../core/services/auth.service';
import {
  AgeGateSubmitEvent,
  CommunityGuidelinesCardComponent,
} from '../../shared/components/community-guidelines-card/community-guidelines-card.component';

@Component({
  selector: 'app-age-assurance',
  standalone: true,
  imports: [CommonModule, CommunityGuidelinesCardComponent],
  template: `
    <div class="min-h-screen bg-canvas text-text-primary flex flex-col items-center justify-center px-4 py-12">
      @if (underageBlocked()) {
        <div class="max-w-md w-full rounded-2xl bg-surface border border-danger/40 p-8 text-center space-y-5">
          <h1 class="text-2xl font-bold text-red-400">Access Restricted (18+ Only)</h1>
          <p class="text-sm text-text-muted leading-relaxed">
            StrangerChat is strictly for adults aged 18 and older. Based on the information provided, access is not permitted.
          </p>
          <button
            type="button"
            (click)="onExit()"
            class="w-full rounded-xl bg-white/10 hover:bg-white/15 transition py-3 text-sm font-semibold text-text-primary cursor-pointer"
          >
            Return to Home
          </button>
        </div>
      } @else {
        <sc-community-guidelines-card
          [submitting]="submitting()"
          [errorMessage]="errorMessage()"
          (confirmed)="onVerify($event)"
          (exit)="onExit()"
        />
      }
    </div>
  `,
})
export class AgeAssuranceComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly submitting = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly underageBlocked = signal(false);

  onVerify(event: AgeGateSubmitEvent): void {
    this.submitting.set(true);
    this.errorMessage.set(null);

    this.auth
      .verifyAgeAndGuidelines({
        birthYear: event.birthYear,
        birthMonth: event.birthMonth,
        birthDay: event.birthDay,
        guidelinesAccepted: true,
        guidelinesVersion: '1.0',
      })
      .subscribe({
        next: () => {
          this.submitting.set(false);
          void this.router.navigate(['/entry']);
        },
        error: (err: unknown) => {
          this.submitting.set(false);
          if (err instanceof HttpErrorResponse) {
            if (err.status === 0) {
              this.errorMessage.set(
                'Cannot reach backend at http://localhost:4000. Ensure npm run dev is running and use http://localhost:4200.'
              );
              return;
            }
            const code = err.error?.error?.code as string | undefined;
            const message = err.error?.error?.message as string | undefined;
            const detail = err.error?.error?.details?.[0]?.message as string | undefined;
            if (code === 'UNDERAGE_ACCESS_DENIED') {
              this.underageBlocked.set(true);
              return;
            }
            this.errorMessage.set(detail || message || `Verification failed (HTTP ${err.status}).`);
            return;
          }
          this.errorMessage.set('Unable to reach verification server.');
        },
      });
  }

  onExit(): void {
    void this.router.navigate(['/']);
  }
}