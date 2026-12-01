import { sanitizePlainText, sanitizeSingleLine } from '../../src/shared/utils/sanitize.util';

describe('Sanitization Utilities', () => {
  it('escapes HTML script injection payloads safely', () => {
    expect(sanitizePlainText('<script>alert("xss")</script>', 200)).toBe(
      '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;'
    );
  });

  it('collapses newlines for single-line fields and enforces maxLength', () => {
    expect(sanitizeSingleLine('Alice\n\r\tBob', 8)).toBe('Alice Bo');
  });
});