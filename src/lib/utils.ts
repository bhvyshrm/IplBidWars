/**
 * Utility functions for IPL Bid Wars
 */

export function formatCrores(amount: number): string {
  if (amount === undefined || amount === null) return '₹0.00 Cr';
  
  if (amount < 1 && amount > 0) {
    const lakhs = Math.round(amount * 100);
    return `₹${lakhs} L`;
  }
  
  return `₹${amount.toFixed(2)} Cr`;
}

export function formatCurrencyDetailed(amount: number): string {
  if (amount >= 1) {
    return `₹${amount.toFixed(2)} Crore`;
  }
  const lakhs = Math.round(amount * 100);
  return `₹${lakhs} Lakh`;
}

/**
 * Returns calculated standard IPL auction increments based on current bid
 */
export function getStandardIncrement(currentBid: number): number {
  if (currentBid < 1.0) {
    return 0.10; // +10 Lakhs
  } else if (currentBid < 2.0) {
    return 0.20; // +20 Lakhs
  } else if (currentBid < 5.0) {
    return 0.25; // +25 Lakhs
  } else if (currentBid < 10.0) {
    return 0.50; // +50 Lakhs
  } else {
    return 1.00; // +1.00 Crore
  }
}

/**
 * Common class combiner helper
 */
export function cn(...classes: (string | boolean | undefined | null)[]): string {
  return classes.filter(Boolean).join(' ');
}
