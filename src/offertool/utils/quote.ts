import { QuoteData } from '../types';

/** Eenmalig bedrag excl. btw, na korting. De korting geldt niet voor maand- en jaarbedragen. */
export function oneOffTotal(quote: QuoteData): number {
  const subtotal = (quote.items || [])
    .filter((item) => item.selected && item.billingType === 'one_off')
    .reduce((sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity) || 1), 0);
  const value = Number(quote.overallDiscountValue) || 0;
  const discount = quote.overallDiscountType === 'percentage' ? (subtotal * value) / 100 : value;
  return Math.round(Math.max(0, subtotal - discount) * 100) / 100;
}

/** Volgende vrije nummer van dit jaar. Tellen hoeveel offertes er zijn geeft dubbels zodra er één verwijderd is. */
export function nextQuoteNumber(numbers: (string | null | undefined)[], year = new Date().getFullYear()): string {
  const used = numbers.map((n) => Number(new RegExp(`^SG-${year}-(\\d+)`).exec(n || '')?.[1]) || 0);
  return `SG-${year}-${String(Math.max(0, ...used) + 1).padStart(3, '0')}`;
}

/** Oude offertes kregen "Beste klant" of een invultekst als naam; dat werd "Beste Beste klant" in de mail. */
export function withoutPlaceholderContact<T extends QuoteData>(quote: T): T {
  const name = quote?.client?.contactPerson?.trim() || '';
  if (!/^(beste klant|contactpersoon( \(tbd\))?)$/i.test(name)) return quote;
  return { ...quote, client: { ...quote.client, contactPerson: '' } };
}

/** "Straat 1, 2200 Herentals" uit de klantfiche opsplitsen. Lukt dat niet, dan blijft alles in de straat staan. */
export function splitAddress(value: string | null | undefined) {
  const match = /^(.*?),?\s*(?:B-)?(\d{4})\s+([^,\d]+?)(?:,\s*(.+))?$/.exec((value || '').trim());
  if (!match) return { address: (value || '').trim(), postalCode: '', city: '', country: 'België' };
  return { address: match[1].trim(), postalCode: match[2], city: match[3].trim(), country: match[4]?.trim() || 'België' };
}
