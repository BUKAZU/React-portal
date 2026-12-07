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
  amount: number;
  currency: string;
  /** Total deposit of the line, in the article's currency. */
  deposit: number;
  depositCurrency: string;
  terms: string | null;
}

export function sumAmounts(lines: CartLine[]): number {
  return lines.reduce((total, line) => total + line.amount, 0);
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
