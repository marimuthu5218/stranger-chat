import {
  calculateAgeInYears,
  DobAndGuidelinesAssuranceProvider,
  isValidCalendarDate,
} from '../../src/modules/auth/age-assurance.provider';

describe('Age Assurance Provider', () => {
  const provider = new DobAndGuidelinesAssuranceProvider();
  const fixedNow = new Date(Date.UTC(2026, 11, 1));

  it('approves someone who turns 18 today', async () => {
    const result = await provider.evaluate(
      { birthYear: 2008, birthMonth: 12, birthDay: 1, guidelinesAccepted: true, guidelinesVersion: '1.0' },
      fixedNow
    );
    expect(result.isAdult).toBe(true);
  });

  it('rejects someone who turns 18 tomorrow', async () => {
    const result = await provider.evaluate(
      { birthYear: 2008, birthMonth: 12, birthDay: 2, guidelinesAccepted: true, guidelinesVersion: '1.0' },
      fixedNow
    );
    expect(result.isAdult).toBe(false);
  });

  it('rejects invalid calendar dates like Feb 30', async () => {
    expect(isValidCalendarDate(2000, 2, 30)).toBe(false);
    const result = await provider.evaluate(
      { birthYear: 2000, birthMonth: 2, birthDay: 30, guidelinesAccepted: true, guidelinesVersion: '1.0' },
      fixedNow
    );
    expect(result.isAdult).toBe(false);
  });

  it('calculates exact UTC age boundaries accurately', () => {
    expect(calculateAgeInYears(2000, 12, 1, fixedNow)).toBe(26);
    expect(calculateAgeInYears(2000, 12, 2, fixedNow)).toBe(25);
  });
});