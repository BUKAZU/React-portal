/** Framework-free basket of an order without a stay. */

export interface CartLine {
  id: string;
  code: string;
  quantity: number;
  /** Absent for products. */
  window?: { starts_at: string; ends_at: string };
  /** `2 × Boat` */
  title: string;
  /** When, readable; empty for products. */
  period: string;
  /** The price of the line, without the deposit. */
  amount: number;
  currency: string;
  /** Total deposit of the line. */
  deposit: number;
  /** What of price and deposit is paid with the order, and at the location. */
  dueOnline: number;
  dueOnSite: number;
  terms: string | null;
}

export function sumAmounts(
  lines: CartLine[],
  key: 'amount' | 'deposit' | 'dueOnline' | 'dueOnSite' = 'amount'
): number {
  return lines.reduce((total, line) => total + line[key], 0);
}

/** The lines as the order endpoint takes them. */
export function toOrderLines(
  lines: CartLine[]
): { code: string; quantity: number; starts_at?: string; ends_at?: string }[] {
  return lines.map(({ code, quantity, window }) => ({
    code,
    quantity,
    ...window
  }));
}
