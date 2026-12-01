import { Routes } from '@angular/router';
import { ageGateGuard } from './core/guards/age-gate.guard';
import { guestAuthGuard } from './core/guards/guest-auth.guard';
import { adminGuard } from './core/guards/admin.guard';

export const appRoutes: Routes = [
  { path: '', loadComponent: () => import('./features/home/home.component').then((m) => m.HomeComponent) },
  { path: 'age-check', loadComponent: () => import('./features/age-assurance/age-assurance.component').then((m) => m.AgeAssuranceComponent) },
  { path: 'entry', canActivate: [ageGateGuard], loadComponent: () => import('./features/entry/entry.component').then((m) => m.EntryComponent) },
  { path: 'match', canActivate: [guestAuthGuard], loadComponent: () => import('./features/matchmaking/matchmaking.component').then((m) => m.MatchmakingComponent) },
  { path: 'chat/:id', canActivate: [guestAuthGuard], loadComponent: () => import('./features/chat/chat.component').then((m) => m.ChatComponent) },
  { path: 'video/:id', canActivate: [guestAuthGuard], loadComponent: () => import('./features/video-chat/video-chat.component').then((m) => m.VideoChatComponent) },
  { path: 'settings', canActivate: [guestAuthGuard], loadComponent: () => import('./features/settings/settings.component').then((m) => m.SettingsComponent) },
  { path: 'safety', canActivate: [guestAuthGuard], loadComponent: () => import('./features/safety/safety.component').then((m) => m.SafetyComponent) },
  { path: 'admin', canActivate: [adminGuard], loadComponent: () => import('./features/admin/admin-dashboard.component').then((m) => m.AdminDashboardComponent) },
  { path: '**', redirectTo: '' },
];