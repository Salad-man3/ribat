/** One guardian, one child — manual share only (no Business API). */
export function whatsappShareUrl(phone: string | undefined, text: string) {
  const digits = (phone ?? '').replace(/\D/g, '');
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function openWhatsappShare(phone: string | undefined, text: string) {
  const url = whatsappShareUrl(phone, text);
  if (!url) return false;
  window.open(url, '_blank', 'noopener,noreferrer');
  return true;
}

export async function shareText(text: string) {
  if (typeof navigator !== 'undefined' && navigator.share) {
    await navigator.share({ text });
    return true;
  }
  return false;
}
