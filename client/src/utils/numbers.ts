/**
 * Format large numbers into compact notation (e.g., 1.2K, 3.5M, 1.2B)
 * @param num - The number to format
 * @param decimals - Number of decimal places (default: 1)
 * @returns Formatted string
 */
export function formatNumber(num: number, decimals: number = 1): string {
  if (num < 1000) {
    return num.toString();
  }

  const units = ['K', 'M', 'B', 'T'];
  const order = Math.floor(Math.log10(num) / 3);
  const unitIndex = order - 1;

  if (unitIndex >= units.length) {
    // If number is too large, just return it in trillions
    return (num / 1e12).toFixed(decimals) + 'T';
  }

  const unitValue = Math.pow(10, order * 3);
  const formattedNum = (num / unitValue).toFixed(decimals);

  // Remove unnecessary trailing zeros and decimal point
  const cleanNum = parseFloat(formattedNum).toString();

  return cleanNum + units[unitIndex];
}

/**
 * Format number with commas (e.g., 1,234,567)
 * @param num - The number to format
 * @returns Formatted string with commas
 */
export function formatWithCommas(num: number): string {
  return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/**
 * Format number based on size - compact for large numbers, full for small
 * @param num - The number to format
 * @param threshold - Threshold to start using compact notation (default: 10000)
 * @returns Formatted string
 */
export function formatSmart(num: number, threshold: number = 10000): string {
  if (num < threshold) {
    return formatWithCommas(num);
  }
  return formatNumber(num);
}

/**
 * Formats a percentage value
 * @param value - The percentage value (0-100)
 * @param decimals - Number of decimal places (default: 0)
 * @returns Formatted percentage string (e.g., 75% or 75.5%)
 */
export function formatPercentage(value: number, decimals: number = 0): string {
  return `${value.toFixed(decimals)}%`;
}

/**
 * Formats a decimal value as a percentage
 * @param value - The decimal value (0-1)
 * @param decimals - Number of decimal places (default: 0)
 * @returns Formatted percentage string (e.g., 75% or 75.5%)
 */
export function formatDecimalAsPercentage(value: number, decimals: number = 0): string {
  return formatPercentage(value * 100, decimals);
}

/**
 * Formats a number with ordinal suffix
 * @param value - The number to format
 * @returns Number with ordinal suffix (e.g., 1st, 2nd, 3rd, 4th)
 */
export function formatOrdinal(value: number): string {
  const suffixes = ['th', 'st', 'nd', 'rd'];
  const v = value % 100;
  return value + (suffixes[(v - 20) % 10] || suffixes[v] || suffixes[0]);
}
