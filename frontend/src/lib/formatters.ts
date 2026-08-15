/**
 * Centralized currency utilities for Moneto.
 *
 * A record may explicitly provide its own currency.
 * When no currency is provided, Moneto uses the user's
 * persisted default currency from localStorage.
 */

const DEFAULT_CURRENCY = 'INR';

const getStoredDefaultCurrency = (): string => {
  if (typeof window === 'undefined') {
    return DEFAULT_CURRENCY;
  }

  const stored =
    localStorage.getItem(
      'moneto_currency'
    );

  return stored || DEFAULT_CURRENCY;
};

export const formatCurrency = (
  amount: number | string,
  currency?: string
): string => {
  const num =
    typeof amount === 'string'
      ? Number.parseFloat(amount)
      : amount;

  if (!Number.isFinite(num)) {
    return formatCurrency(
      0,
      currency
    );
  }

  /*
   * Explicit record currency takes precedence.
   *
   * Example:
   * formatCurrency(110.40, 'USD')
   *
   * will remain USD even if the user default is INR.
   *
   * This is intentional because changing the user's preference
   * must not silently alter the real currency of an existing
   * financial record.
   */
  const effectiveCurrency =
    currency || getStoredDefaultCurrency();

  const normalizedCurrency =
    effectiveCurrency === '₹'
      ? 'INR'
      : effectiveCurrency;

  const locale =
    normalizedCurrency === 'INR'
      ? 'en-IN'
      : 'en-US';

  try {
    return new Intl.NumberFormat(
      locale,
      {
        style: 'currency',
        currency:
          normalizedCurrency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }
    ).format(num);
  } catch {
    return `${normalizedCurrency} ${num.toFixed(
      2
    )}`;
  }
};

/**
 * Returns the symbol for a currency code.
 */
export const getCurrencySymbol = (
  currency?: string
): string => {
  const effectiveCurrency =
    currency || getStoredDefaultCurrency();

  switch (
    effectiveCurrency
      .toUpperCase()
  ) {
    case 'INR':
    case '₹':
      return '₹';

    case 'USD':
      return '$';

    case 'EUR':
      return '€';

    case 'GBP':
      return '£';

    case 'CAD':
      return 'CA$';

    case 'AUD':
      return 'A$';

    default:
      return effectiveCurrency;
  }
};

/**
 * Returns the currently persisted user default currency.
 */
export const getDefaultCurrency =
  (): string => {
    return getStoredDefaultCurrency();
  };
