import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LucideAngularModule, Activity, Users, MessageSquare, Flag, Ban, RefreshCw, CheckCircle2, XCircle, ShieldCheck } from 'lucide-angular';
import { ApiService } from '../../core/services/api.service';
import { NavbarComponent } from '../../shared/components/navbar/navbar.component';

interface AdminDashboardData {
  metrics: {
    onlineUsers: number; waitingInQueue: number; totalUsers: number; activeConversations: number;
    openReports: number; reportsLast24h: number; activeBans: number; pendingAppeals: number;
  };
  systemHealth: { status: string; mongodb: string; redis: string; uptimeSeconds: number };
}
interface AdminReport {
  id: string; reportedUserId: string; reportedUserNickname: string; reportedUserStrikes: number;
  reason: string; details: string; status: string;
  evidenceSnapshot: Array<{ senderId: string; content: string; createdAt: string }>;
  createdAt: string;
}
interface AdminBan {
  id: string; targetGuestId: string; type: string; reason: string; active: boolean;
  expiresAt: string | null; appeal: { status: string; message: string | null }; createdAt: string;
}
interface AuditLogEntry { id: string; actorType: string; actorId: string; targetGuestId: string; action: string; createdAt: string; }

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [CommonModule, LucideAngularModule, NavbarComponent],
  template: `
    <div class="min-h-screen bg-canvas text-text-primary flex flex-col">
      <sc-navbar />

      <main class="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 space-y-8">
        <div class="flex flex-wrap items-center justify-between gap-4">
          <div class="flex items-center gap-3">
            <div class="h-10 w-10 rounded-xl bg-accent-primary/20 border border-accent-primary/40 flex items-center justify-center">
              <lucide-icon [img]="ShieldCheck" class="w-5 h-5 text-accent-primary"></lucide-icon>
            </div>
            <div>
              <h1 class="text-2xl font-bold">Moderation &amp; Operations Console</h1>
              <p class="text-xs text-text-muted">Live platform telemetry, evidence-backed report review, bans, and audit trails.</p>
            </div>
          </div>

          <button type="button" (click)="refreshAll()" class="inline-flex items-center gap-2 rounded-xl bg-surface hover:bg-surface-elevated border border-white/10 px-4 py-2 text-xs font-semibold transition cursor-pointer">
            <lucide-icon [img]="RefreshCw" class="w-4 h-4"></lucide-icon>
            <span>Refresh Live Metrics</span>
          </button>
        </div>

        @if (dashboard(); as dash) {
          <section class="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div class="rounded-2xl bg-surface border border-white/10 p-4 space-y-1">
              <div class="flex items-center justify-between text-xs text-text-muted"><span>Online Now</span><lucide-icon [img]="Users" class="w-4 h-4 text-emerald-400"></lucide-icon></div>
              <p class="text-2xl font-bold">{{ dash.metrics.onlineUsers }}</p>
              <p class="text-[11px] text-text-muted">{{ dash.metrics.waitingInQueue }} queued</p>
            </div>

            <div class="rounded-2xl bg-surface border border-white/10 p-4 space-y-1">
              <div class="flex items-center justify-between text-xs text-text-muted"><span>Active Chats</span><lucide-icon [img]="MessageSquare" class="w-4 h-4 text-accent-secondary"></lucide-icon></div>
              <p class="text-2xl font-bold">{{ dash.metrics.activeConversations }}</p>
              <p class="text-[11px] text-text-muted">{{ dash.metrics.totalUsers }} total guests</p>
            </div>

            <div class="rounded-2xl bg-surface border border-white/10 p-4 space-y-1">
              <div class="flex items-center justify-between text-xs text-text-muted"><span>Open Reports</span><lucide-icon [img]="Flag" class="w-4 h-4 text-amber-400"></lucide-icon></div>
              <p class="text-2xl font-bold text-amber-300">{{ dash.metrics.openReports }}</p>
              <p class="text-[11px] text-text-muted">{{ dash.metrics.reportsLast24h }} in last 24h</p>
            </div>

            <div class="rounded-2xl bg-surface border border-white/10 p-4 space-y-1">
              <div class="flex items-center justify-between text-xs text-text-muted"><span>Active Bans</span><lucide-icon [img]="Ban" class="w-4 h-4 text-red-400"></lucide-icon></div>
              <p class="text-2xl font-bold text-red-300">{{ dash.metrics.activeBans }}</p>
              <p class="text-[11px] text-text-muted">{{ dash.metrics.pendingAppeals }} appeals pending</p>
            </div>

            <div class="rounded-2xl bg-surface border border-white/10 p-4 space-y-1">
              <div class="flex items-center justify-between text-xs text-text-muted"><span>System Health</span><lucide-icon [img]="Activity" class="w-4 h-4 text-accent-primary"></lucide-icon></div>
              <p class="text-lg font-bold uppercase text-emerald-400">{{ dash.systemHealth.status }}</p>
              <p class="text-[11px] text-text-muted">Mongo {{ dash.systemHealth.mongodb }} &middot; Redis {{ dash.systemHealth.redis }}</p>
            </div>
          </section>
        }

        <div class="flex gap-2 border-b border-white/10 pb-2">
          <button type="button" (click)="activeTab.set('reports')" [class]="activeTab() === 'reports' ? 'bg-accent-primary text-white' : 'bg-surface text-text-muted'" class="rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer">Reports Queue ({{ reports().length }})</button>
          <button type="button" (click)="activeTab.set('bans')" [class]="activeTab() === 'bans' ? 'bg-accent-primary text-white' : 'bg-surface text-text-muted'" class="rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer">Bans &amp; Appeals ({{ bans().length }})</button>
          <button type="button" (click)="activeTab.set('audit')" [class]="activeTab() === 'audit' ? 'bg-accent-primary text-white' : 'bg-surface text-text-muted'" class="rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer">Audit Logs</button>
        </div>

        @if (activeTab() === 'reports') {
          <section class="space-y-4">
            @for (rep of reports(); track rep.id) {
              <article class="rounded-2xl bg-surface border border-white/10 p-5 space-y-4">
                <div class="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div class="flex items-center gap-2">
                      <span class="rounded-full bg-danger/20 border border-danger/40 px-2.5 py-0.5 text-[11px] font-bold uppercase text-red-300">{{ formatLabel(rep.reason) }}</span>
                      <span class="text-sm font-semibold">{{ rep.reportedUserNickname }}</span>
                      <span class="text-xs font-mono text-text-muted">({{ rep.reportedUserId }})</span>
                    </div>
                    <p class="text-xs text-text-muted mt-1">Strikes: {{ rep.reportedUserStrikes }} &middot; Status: {{ formatLabel(rep.status) }} &middot; {{ rep.createdAt | date: 'medium' }}</p>
                    @if (rep.details) { <p class="text-xs text-text-primary mt-2">Reporter note: "{{ rep.details }}"</p> }
                  </div>

                  @if (rep.status === 'open' || rep.status === 'under_review') {
                    <div class="flex flex-wrap gap-2">
                      <button type="button" (click)="resolveReport(rep.id, 'dismissed', 'none')" class="rounded-xl bg-canvas border border-white/15 px-3 py-1.5 text-xs text-text-muted hover:text-white cursor-pointer">Dismiss</button>
                      <button type="button" (click)="resolveReport(rep.id, 'resolved_actioned', 'temporary_ban')" class="rounded-xl bg-amber-500/20 border border-amber-500/40 px-3 py-1.5 text-xs font-semibold text-amber-200 cursor-pointer">24h Suspend</button>
                      <button type="button" (click)="resolveReport(rep.id, 'resolved_actioned', 'permanent_ban')" class="rounded-xl bg-danger hover:bg-red-600 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer">Permanent Ban</button>
                    </div>
                  }
                </div>

                @if (rep.evidenceSnapshot.length > 0) {
                  <div class="rounded-xl bg-canvas border border-white/5 p-3 space-y-1.5 max-h-48 overflow-y-auto">
                    <p class="text-[11px] font-semibold uppercase tracking-wider text-text-muted">Frozen Evidence Snapshot ({{ rep.evidenceSnapshot.length }} msgs)</p>
                    @for (msg of rep.evidenceSnapshot; track $index) {
                      <p class="text-xs"><span class="font-mono text-accent-secondary">{{ msg.senderId.slice(0, 10) }}:</span><span class="text-text-primary ml-1">{{ msg.content }}</span></p>
                    }
                  </div>
                }
              </article>
            } @empty {
              <p class="text-sm text-text-muted">No moderation reports found.</p>
            }
          </section>
        }

        @if (activeTab() === 'bans') {
          <section class="space-y-3">
            @for (ban of bans(); track ban.id) {
              <article class="rounded-2xl bg-surface border border-white/10 p-5 flex flex-wrap items-center justify-between gap-4">
                <div class="space-y-1">
                  <div class="flex items-center gap-2">
                    <span class="font-mono text-xs">{{ ban.targetGuestId }}</span>
                    <span class="rounded-full bg-danger/20 px-2 py-0.5 text-[11px] uppercase font-bold text-red-300">{{ ban.type }}</span>
                    <span class="text-xs text-text-muted">{{ ban.active ? 'Active' : 'Lifted' }}</span>
                  </div>
                  <p class="text-xs text-text-muted">{{ ban.reason }}</p>
                  @if (ban.appeal.status !== 'none') {
                    <p class="text-xs text-accent-secondary">Appeal ({{ ban.appeal.status }}): "{{ ban.appeal.message }}"</p>
                  }
                </div>

                @if (ban.active && ban.appeal.status === 'submitted') {
                  <div class="flex gap-2">
                    <button type="button" (click)="decideAppeal(ban.id, 'approved')" class="inline-flex items-center gap-1 rounded-xl bg-emerald-500/20 border border-emerald-500/40 px-3 py-1.5 text-xs text-emerald-300 cursor-pointer">
                      <lucide-icon [img]="CheckCircle2" class="w-3.5 h-3.5"></lucide-icon><span>Approve &amp; Unban</span>
                    </button>
                    <button type="button" (click)="decideAppeal(ban.id, 'rejected')" class="inline-flex items-center gap-1 rounded-xl bg-danger/20 border border-danger/40 px-3 py-1.5 text-xs text-red-300 cursor-pointer">
                      <lucide-icon [img]="XCircle" class="w-3.5 h-3.5"></lucide-icon><span>Reject Appeal</span>
                    </button>
                  </div>
                }
              </article>
            } @empty {
              <p class="text-sm text-text-muted">No enforcement bans recorded.</p>
            }
          </section>
        }

        @if (activeTab() === 'audit') {
          <section class="rounded-2xl bg-surface border border-white/10 overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead class="border-b border-white/10 text-text-muted uppercase">
                <tr><th class="px-4 py-3">Timestamp</th><th class="px-4 py-3">Action</th><th class="px-4 py-3">Actor</th><th class="px-4 py-3">Target</th></tr>
              </thead>
              <tbody class="divide-y divide-white/5">
                @for (log of auditLogs(); track log.id) {
                  <tr>
                    <td class="px-4 py-3 text-text-muted">{{ log.createdAt | date: 'short' }}</td>
                    <td class="px-4 py-3 font-semibold text-accent-secondary">{{ log.action }}</td>
                    <td class="px-4 py-3 font-mono">{{ log.actorType }}:{{ log.actorId.slice(0, 12) }}</td>
                    <td class="px-4 py-3 font-mono">{{ log.targetGuestId.slice(0, 14) }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </section>
        }
      </main>
    </div>
  `,
})
export class AdminDashboardComponent implements OnInit {
  private readonly api = inject(ApiService);
  readonly Activity = Activity; readonly Users = Users; readonly MessageSquare = MessageSquare;
  readonly Flag = Flag; readonly Ban = Ban; readonly RefreshCw = RefreshCw;
  readonly CheckCircle2 = CheckCircle2; readonly XCircle = XCircle; readonly ShieldCheck = ShieldCheck;

  readonly activeTab = signal<'reports' | 'bans' | 'audit'>('reports');
  readonly dashboard = signal<AdminDashboardData | null>(null);
  readonly reports = signal<AdminReport[]>([]);
  readonly bans = signal<AdminBan[]>([]);
  readonly auditLogs = signal<AuditLogEntry[]>([]);

  ngOnInit(): void { this.refreshAll(); }

  formatLabel(value: string): string { return value.replace(/_/g, ' '); }

  refreshAll(): void {
    this.api.get<AdminDashboardData>('/admin/dashboard').subscribe({ next: (d) => this.dashboard.set(d) });
    this.api.get<{ reports: AdminReport[] }>('/admin/reports').subscribe({ next: ({ reports }) => this.reports.set(reports) });
    this.api.get<{ bans: AdminBan[] }>('/admin/bans').subscribe({ next: ({ bans }) => this.bans.set(bans) });
    this.api.get<{ logs: AuditLogEntry[] }>('/admin/audit-logs').subscribe({ next: ({ logs }) => this.auditLogs.set(logs) });
  }

  resolveReport(reportId: string, status: 'resolved_actioned' | 'dismissed', enforcementAction: 'none' | 'temporary_ban' | 'permanent_ban'): void {
    this.api.patch(`/admin/reports/${reportId}`, {
      status, enforcementAction, resolutionNote: `Reviewed in admin console (${enforcementAction})`, banDurationHours: 24,
    }).subscribe({ next: () => this.refreshAll() });
  }

  decideAppeal(banId: string, decision: 'approved' | 'rejected'): void {
    this.api.patch(`/admin/bans/${banId}/appeal`, {
      decision, reviewerNote: `Appeal ${decision} after moderation review.`,
    }).subscribe({ next: () => this.refreshAll() });
  }
}