const {
  buildUkTaxYearLabel,
  resolveUkTaxYearRange,
  getTaxYearLabel,
} = require('../shared/ukTaxYear');

describe('buildUkTaxYearLabel', () => {
  it('keeps 5 April in the previous tax year', () => {
    const date = new Date(Date.UTC(2026, 3, 5, 23, 59, 59, 999));
    expect(buildUkTaxYearLabel(date)).toBe('2025-2026');
  });

  it('moves 6 April into the next tax year', () => {
    const date = new Date(Date.UTC(2026, 3, 6, 0, 0, 0, 0));
    expect(buildUkTaxYearLabel(date)).toBe('2026-2027');
  });

  it('keeps April 1–5 in the previous tax year (regression: was wrongly in new year)', () => {
    const apr1 = new Date(Date.UTC(2026, 3, 1));
    const apr5 = new Date(Date.UTC(2026, 3, 5));
    expect(buildUkTaxYearLabel(apr1)).toBe('2025-2026');
    expect(buildUkTaxYearLabel(apr5)).toBe('2025-2026');
  });

  it('returns null for an invalid date', () => {
    expect(buildUkTaxYearLabel(new Date('invalid'))).toBeNull();
    expect(buildUkTaxYearLabel(null)).toBeNull();
  });
});

describe('resolveUkTaxYearRange', () => {
  it('returns exact UK boundaries for a valid label', () => {
    const range = resolveUkTaxYearRange('2025-2026');
    expect(range).not.toBeNull();
    expect(range.start.toISOString()).toBe('2025-04-06T00:00:00.000Z');
    expect(range.end.toISOString()).toBe('2026-04-05T23:59:59.999Z');
  });

  it('rejects non-contiguous years', () => {
    expect(resolveUkTaxYearRange('2025-2027')).toBeNull();
  });

  it('rejects wrong separator', () => {
    expect(resolveUkTaxYearRange('2025/2026')).toBeNull();
  });
});

describe('getTaxYearLabel', () => {
  it('returns correct label for a mid-year date', () => {
    const date = new Date(Date.UTC(2025, 8, 15)); // 15 Sep 2025
    expect(getTaxYearLabel(date)).toBe('2025-2026');
  });

  it('returns correct label for April 6', () => {
    const date = new Date(Date.UTC(2026, 3, 6));
    expect(getTaxYearLabel(date)).toBe('2026-2027');
  });

  it('keeps April 1–5 in the previous tax year', () => {
    const date = new Date(Date.UTC(2026, 3, 3));
    expect(getTaxYearLabel(date)).toBe('2025-2026');
  });

  it('returns "unknown" for null input', () => {
    expect(getTaxYearLabel(null)).toBe('unknown');
  });

  it('returns "unknown" for an unparseable string', () => {
    expect(getTaxYearLabel('not-a-date')).toBe('unknown');
  });

  it('accepts a Firestore Timestamp duck-type', () => {
    const firestoreTimestamp = {
      toDate: () => new Date(Date.UTC(2025, 8, 15)),
    };
    expect(getTaxYearLabel(firestoreTimestamp)).toBe('2025-2026');
  });
});
