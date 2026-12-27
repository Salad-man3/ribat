import { describe, expect, it } from 'vitest';
import { reportCardWhatsappUrl } from './report-card-share';

describe('reportCardWhatsappUrl', () => {
  it('encodes message without embedding PII beyond the app URL', () => {
    const url = reportCardWhatsappUrl(
      'https://app.example/r/1',
      'Open: {{url}}',
    );
    expect(url).toContain('wa.me');
    expect(url).toContain(encodeURIComponent('https://app.example/r/1'));
    expect(url).not.toContain('student');
  });

  it('uses https click-to-chat without double encoding', () => {
    const url = reportCardWhatsappUrl(
      'https://app.example/r/1',
      'اطّلع على بطاقة التقرير في رباط: {{url}}',
    );
    expect(url.startsWith('https://wa.me/?text=')).toBe(true);
    expect(url.startsWith('whatsapp:')).toBe(false);
    expect(url).not.toMatch(/%25/i);
    expect(new URL(url).searchParams.get('text')).toBe(
      'اطّلع على بطاقة التقرير في رباط: https://app.example/r/1',
    );
  });
});
