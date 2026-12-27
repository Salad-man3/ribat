import { describe, expect, it } from 'vitest';
import { whatsappShareUrl } from './whatsapp-share';

describe('whatsappShareUrl', () => {
  it('builds an https click-to-chat url with a single encoding pass', () => {
    const text = 'مستجدات أحمد من رباط';
    const href = whatsappShareUrl('+963999001050', text);
    expect(href).toBeTruthy();
    expect(href!.startsWith('https://wa.me/963999001050?text=')).toBe(true);
    expect(href!.startsWith('whatsapp:')).toBe(false);
    expect(href).not.toMatch(/%25/i);
    expect(new URL(href!).searchParams.get('text')).toBe(text);
  });
});
