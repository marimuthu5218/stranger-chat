import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const adminGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const role = auth.currentUser()?.role;
  return auth.isAuthenticated() && (role === 'admin' || role === 'moderator')
    ? true
    : inject(Router).createUrlTree(['/']);
};