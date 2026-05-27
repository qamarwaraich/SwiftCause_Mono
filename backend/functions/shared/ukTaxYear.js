// UK tax year runs 6 April to 5 April.
// All functions use UTC to avoid timezone drift on boundary dates.

const buildUkTaxYearLabel = (date) => {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return null;
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth(); // 0-indexed: 3 = April
  const day = date.getUTCDate();
  const isAfterTaxStart = month > 3 || (month === 3 && day >= 6);
  const startYear = isAfterTaxStart ? year : year - 1;
  return `${startYear}-${startYear + 1}`;
};

const resolveUkTaxYearRange = (taxYear) => {
  const value = typeof taxYear === 'string' ? taxYear.trim() : '';
  const match = /^(\d{4})-(\d{4})$/.exec(value);
  if (!match) return null;
  const startYear = Number(match[1]);
  const endYear = Number(match[2]);
  if (!Number.isInteger(startYear) || !Number.isInteger(endYear) || endYear !== startYear + 1) {
    return null;
  }
  const start = new Date(Date.UTC(startYear, 3, 6, 0, 0, 0, 0));
  const end = new Date(Date.UTC(endYear, 3, 5, 23, 59, 59, 999));
  return Object.freeze({ start, end, label: value });
};

// Accepts a Date, Firestore Timestamp, ISO string, or epoch number.
// Returns "YYYY-YYYY" label or 'unknown' for unparseable input.
const getTaxYearLabel = (dateValue) => {
  if (dateValue === null || dateValue === undefined) return 'unknown';
  const resolved =
    dateValue && typeof dateValue.toDate === 'function' ? dateValue.toDate() : new Date(dateValue);
  if (!(resolved instanceof Date) || Number.isNaN(resolved.getTime())) return 'unknown';
  return buildUkTaxYearLabel(resolved) ?? 'unknown';
};

module.exports = { buildUkTaxYearLabel, resolveUkTaxYearRange, getTaxYearLabel };
