import { abuseDetectorService } from '../../src/modules/reports/abuse-detector.service';

describe('Automated Abuse Detector', () => {
  it('blocks underage self-disclosure messages', () => {
    const res = abuseDetectorService.inspectText("Hi I'm 15 years old");
    expect(res.flagged).toBe(true);
    expect(res.blockDelivery).toBe(true);
    expect(res.categories).toContain('underage_disclosure');
  });

  it('flags gender solicitation prompts', () => {
    const res = abuseDetectorService.inspectText('m or f?');
    expect(res.flagged).toBe(true);
    expect(res.categories).toContain('gender_solicitation');
  });

  it('allows normal respectful conversation unflagged', () => {
    const res = abuseDetectorService.inspectText('Hey! Have you watched any good sci-fi movies lately?');
    expect(res.flagged).toBe(false);
    expect(res.strikeIncrement).toBe(0);
  });
});