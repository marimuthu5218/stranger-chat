import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  LucideAngularModule,
  ShieldAlert,
  ArrowRight,
  Users,
  Sparkles,
  Lock,
  Video,
  MessageSquare,
} from 'lucide-angular';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { SocketService } from '../../core/services/socket.service';
import { NavbarComponent } from '../../shared/components/navbar/navbar.component';
import { CommunityGuidelinesCardComponent } from '../../shared/components/community-guidelines-card/community-guidelines-card.component';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, LucideAngularModule, NavbarComponent, CommunityGuidelinesCardComponent],
  templateUrl: './home.component.html',
  styleUrl: './home.component.scss',
})
export class HomeComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly socket = inject(SocketService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly ShieldAlert = ShieldAlert;
  readonly ArrowRight = ArrowRight;
  readonly Users = Users;
  readonly Sparkles = Sparkles;
  readonly Lock = Lock;
  readonly Video = Video;
  readonly MessageSquare = MessageSquare;

  readonly onlineCount = signal<number | null>(null);

  ngOnInit(): void {
    this.api.get<{ onlineCount: number }>('/stats/online').subscribe({
      next: (data) => this.onlineCount.set(data.onlineCount),
      error: () => this.onlineCount.set(null),
    });

    this.socket
      .on<{ onlineCount: number }>('user:online')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((e) => this.onlineCount.set(e.onlineCount));

    this.socket
      .on<{ onlineCount: number }>('user:offline')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((e) => this.onlineCount.set(e.onlineCount));
  }

  onStartChatting(): void {
    void this.router.navigate([this.auth.isAuthenticated() ? '/match' : '/age-check']);
  }
}