/**
 * Centralized currency formatting utility for Moneto.
 * Defaults to INR (₹) base currency.
 */
export const formatCurrency = (amount: number | string, currency: string = 'INR'): string => {
  const num = typeof amount === 'string' ? parseFloat(amount) : amount;
  if (isNaN(num)) return '₹0.00';

  const symbol = currency === 'INR' || currency === '₹' || !currency ? '₹' : currency === 'USD' ? '$' : `${currency} `;
  return `${symbol}${num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

/**
 * Short currency symbol helper.
 */
export const getCurrencySymbol = (currency: string = 'INR'): string => {
  if (currency === 'INR' || currency === '₹' || !currency) return '₹';
  if (currency === 'USD') return '$';
  return currency;
};
