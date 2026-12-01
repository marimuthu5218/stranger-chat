import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { LucideAngularModule, Settings, Shield, LogOut, Radio, ShieldCheck } from 'lucide-angular';
import { AuthService } from '../../../core/services/auth.service';
import { SocketService } from '../../../core/services/socket.service';
import { AvatarComponent } from '../avatar/avatar.component';

@Component({
  selector: 'sc-navbar',
  standalone: true,
  imports: [CommonModule, RouterLink, LucideAngularModule, AvatarComponent],
  template: `
    <header class="sticky top-0 z-40 border-b border-white/10 bg-canvas/85 backdrop-blur-xl">
      <div class="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <a routerLink="/" class="flex items-center gap-3">
          <div class="h-9 w-9 rounded-xl bg-gradient-to-br from-accent-primary to-accent-secondary flex items-center justify-center font-bold text-sm text-white shadow-lg">SC</div>
          <span class="text-lg font-semibold tracking-tight text-text-primary">StrangerChat</span>
          <span class="hidden sm:inline-flex rounded-full bg-danger/15 border border-danger/40 px-2.5 py-0.5 text-[11px] font-bold text-red-400">18+ ONLY</span>
        </a>

        <div class="flex items-center gap-2.5">
          @if (auth.currentUser(); as user) {
            <div class="hidden md:flex items-center gap-2 rounded-full bg-surface border border-white/10 px-3 py-1 text-xs text-text-muted">
              <lucide-icon [img]="Radio" class="w-3.5 h-3.5" [class.text-emerald-400]="socket.connectionState() === 'connected'" [class.text-amber-400]="socket.connectionState() === 'connecting'" [class.text-red-400]="socket.connectionState() === 'disconnected'"></lucide-icon>
              <span class="capitalize">{{ socket.connectionState() }}</span>
            </div>

            @if (user.role === 'admin' || user.role === 'moderator') {
              <a routerLink="/admin" class="p-2 rounded-xl bg-accent-primary/20 border border-accent-primary/40 text-violet-200 hover:bg-accent-primary/30 transition" title="Admin Console">
                <lucide-icon [img]="ShieldCheck" class="w-4 h-4"></lucide-icon>
              </a>
            }

            <a routerLink="/settings" class="inline-flex items-center gap-2 rounded-xl bg-surface hover:bg-surface-elevated border border-white/10 px-3 py-1.5 transition" title="Settings">
              <sc-avatar [seed]="user.avatarSeed" [nickname]="user.nickname" size="sm" />
              <span class="hidden sm:inline text-sm font-medium text-text-primary max-w-28 truncate">{{ user.nickname }}</span>
              <lucide-icon [img]="Settings" class="w-4 h-4 text-text-muted"></lucide-icon>
            </a>

            <a routerLink="/safety" class="p-2 rounded-xl bg-surface hover:bg-surface-elevated border border-white/10 text-text-muted hover:text-text-primary transition" title="Safety Center">
              <lucide-icon [img]="Shield" class="w-4 h-4"></lucide-icon>
            </a>

            <button type="button" (click)="onLogout()" class="p-2 rounded-xl bg-surface hover:bg-danger/20 border border-white/10 hover:border-danger/40 text-text-muted hover:text-red-300 transition cursor-pointer" title="Logout">
              <lucide-icon [img]="LogOut" class="w-4 h-4"></lucide-icon>
            </button>
          } @else {
            <a routerLink="/age-check" class="rounded-xl bg-accent-primary hover:bg-violet-500 transition px-4 py-2 text-sm font-semibold text-white">Start Chatting</a>
          }
        </div>
      </div>
    </header>
  `,
})
export class NavbarComponent {
  readonly auth = inject(AuthService);
  readonly socket = inject(SocketService);
  private readonly router = inject(Router);
  readonly Settings = Settings;
  readonly Shield = Shield;
  readonly ShieldCheck = ShieldCheck;
  readonly LogOut = LogOut;
  readonly Radio = Radio;

  onLogout(): void {
    this.auth.logout().subscribe(() => void this.router.navigate(['/']));
  }
}