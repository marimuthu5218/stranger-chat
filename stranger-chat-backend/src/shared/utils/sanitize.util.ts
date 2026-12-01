const HTML_ESCAPE_MAP: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function sanitizePlainText(input: string, maxLength: number): string {
  const withoutControls = input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
  const escaped = withoutControls.replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch] || ch);
  return escaped.slice(0, maxLength);
}

export function sanitizeSingleLine(input: string, maxLength: number): string {
  return sanitizePlainText(input.replace(/[\r\n\t]+/g, ' '), maxLength);
}