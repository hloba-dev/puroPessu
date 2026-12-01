export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://puropesu.fi').replace(
  /\/$/,
  ''
);

export const BRAND = 'Puro';

export function waLink(whatsapp: string, text?: string) {
  const digits = whatsapp.replace(/\D/g, '');
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

export function telLink(phone: string) {
  return `tel:${phone.replace(/[^\d+]/g, '')}`;
}

/** A real Finnish business ID; the all-zero placeholder of a fresh install is not shown anywhere. */
export function realBusinessId(yTunnus: string) {
  return /^\d{7}-\d$/.test(yTunnus) && yTunnus !== '0000000-0' ? yTunnus : null;
}

/** Street address as one line, or null while it is empty or still the "Esimerkkikatu" placeholder. */
export function realAddress(address: {street: string; postalCode: string; city: string}) {
  const street = address.street.trim();
  if (!street || /^esimerkkikatu/i.test(street)) return null;
  return `${street}, ${address.postalCode} ${address.city}`.trim();
}
