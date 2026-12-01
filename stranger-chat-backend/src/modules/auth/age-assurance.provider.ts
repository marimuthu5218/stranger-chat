import { env } from '../../config/env.config';
import { AgeAssuranceEvaluation, AgeAssuranceProvider, AgeVerificationInput } from './auth.types';

export function calculateAgeInYears(
  birthYear: number,
  birthMonth: number,
  birthDay: number,
  now: Date = new Date()
): number {
  const currentYear = now.getUTCFullYear();
  const currentMonth = now.getUTCMonth() + 1;
  const currentDay = now.getUTCDate();
  let age = currentYear - birthYear;
  const hasHadBirthday =
    currentMonth > birthMonth || (currentMonth === birthMonth && currentDay >= birthDay);
  if (!hasHadBirthday) age -= 1;
  return age;
}

export function isValidCalendarDate(year: number, month: number, day: number): boolean {
  const candidate = new Date(Date.UTC(year, month - 1, day));
  return (
    candidate.getUTCFullYear() === year &&
    candidate.getUTCMonth() === month - 1 &&
    candidate.getUTCDate() === day
  );
}

export class DobAndGuidelinesAssuranceProvider implements AgeAssuranceProvider {
  async evaluate(
    input: AgeVerificationInput,
    referenceDate: Date = new Date()
  ): Promise<AgeAssuranceEvaluation> {
    if (!input.guidelinesAccepted || input.guidelinesVersion !== env.COMMUNITY_GUIDELINES_VERSION) {
      return {
        isAdult: false,
        method: 'dob_attestation',
        providerName: 'strangerchat-dob-gate',
        reason: 'Current Community Guidelines must be explicitly accepted',
      };
    }

    if (!isValidCalendarDate(input.birthYear, input.birthMonth, input.birthDay)) {
      return {
        isAdult: false,
        method: 'dob_attestation',
        providerName: 'strangerchat-dob-gate',
        reason: 'Invalid date of birth provided',
      };
    }

    const age = calculateAgeInYears(input.birthYear, input.birthMonth, input.birthDay, referenceDate);
    if (age < 18 || age > 120) {
      return {
        isAdult: false,
        method: 'dob_attestation',
        providerName: 'strangerchat-dob-gate',
        reason: 'StrangerChat is strictly restricted to adults aged 18 or older',
      };
    }

    return { isAdult: true, method: 'dob_attestation', providerName: 'strangerchat-dob-gate' };
  }
}

export const defaultAgeAssuranceProvider: AgeAssuranceProvider =
  new DobAndGuidelinesAssuranceProvider();