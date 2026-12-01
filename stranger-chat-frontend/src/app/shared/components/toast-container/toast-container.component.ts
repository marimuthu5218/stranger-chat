import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LucideAngularModule, X, CheckCircle2, AlertTriangle, Info, ShieldAlert } from 'lucide-angular';
import { NotificationService, ToastVariant } from '../../../core/services/notification.service';

@Component({
  selector: 'sc-toast-container',
  standalone: true,
  imports: [CommonModule, LucideAngularModule],
  template: `
    <div class="fixed bottom-4 right-4 z-50 flex flex-col gap-2.5 w-80 max-w-[calc(100vw-2rem)] pointer-events-none" aria-live="polite">
      @for (toast of notifications.toasts(); track toast.id) {
        <div [class]="variantClass(toast.variant)" class="pointer-events-auto sc-glass rounded-2xl border p-4 shadow-2xl flex items-start gap-3" role="status">
          <lucide-icon [img]="variantIcon(toast.variant)" class="w-4 h-4 mt-0.5 shrink-0"></lucide-icon>
          <div class="flex-1 min-w-0">
            <p class="text-xs font-bold text-text-primary">{{ toast.title }}</p>
            <p class="text-xs text-text-muted mt-0.5 leading-relaxed">{{ toast.message }}</p>
          </div>
          <button type="button" (click)="notifications.dismiss(toast.id)" class="text-text-muted hover:text-text-primary cursor-pointer" aria-label="Dismiss">
            <lucide-icon [img]="X" class="w-3.5 h-3.5"></lucide-icon>
          </button>
        </div>
      }
    </div>
  `,
})
export class ToastContainerComponent {
  readonly notifications = inject(NotificationService);
  readonly X = X;
  variantIcon(v: ToastVariant) { return v === 'success' ? CheckCircle2 : v === 'warning' ? AlertTriangle : v === 'error' ? ShieldAlert : Info; }
  variantClass(v: ToastVariant): string {
    return v === 'success' ? 'border-emerald-500/40 text-emerald-300'
      : v === 'warning' ? 'border-amber-500/40 text-amber-300'
      : v === 'error' ? 'border-danger/50 text-red-300'
      : 'border-accent-secondary/40 text-cyan-300';
  }
}