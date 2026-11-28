import { getNextBidIncrement } from '@/lib/auction-rules';

/**
 * Utility functions for IPL Bid Wars
 */

export function formatCrores(amount: number): string {
  if (amount === undefined || amount === null) return '₹0.00 Cr';

  const lakhs = Math.round(amount * 100);
  if (lakhs < 100 && lakhs > 0) {
    return `₹${lakhs} L`;
  }

  return `₹${(lakhs / 100).toFixed(2)} Cr`;
}

export function formatCurrencyDetailed(amount: number): string {
  const lakhs = Math.round(amount * 100);
  if (lakhs >= 100) {
    const cr = lakhs / 100;
    return Number.isInteger(cr) ? `₹${cr} Crore` : `₹${cr.toFixed(2)} Crore`;
  }
  return `₹${lakhs} Lakh`;
}

/**
 * Returns the official IPL Bid Wars increment based on the current bid:
 * - Below ₹1 Crore: +₹10 Lakh (0.10 Cr)
 * - ₹1 Crore or above: +₹25 Lakh (0.25 Cr)
 */
export function getStandardIncrement(currentBid: number): number {
  return getNextBidIncrement(currentBid);
}

/**
 * Common class combiner helper
 */
export function cn(...classes: (string | boolean | undefined | null)[]): string {
  return classes.filter(Boolean).join(' ');
}
