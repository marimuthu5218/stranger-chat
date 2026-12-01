import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const ageGateGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.isAgeVerified() ? true : inject(Router).createUrlTree(['/age-check']);
};