import { Component, inject, OnInit } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { NotificationService } from './core/services/notification.service';
import { ToastContainerComponent } from './shared/components/toast-container/toast-container.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, ToastContainerComponent],
  template: `<router-outlet /><sc-toast-container />`,
})
export class AppComponent implements OnInit {
  private readonly notifications = inject(NotificationService);
  ngOnInit(): void { this.notifications.initGlobalListeners(); }
}