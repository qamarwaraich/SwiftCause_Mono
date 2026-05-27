const { normaliseCityName } = require('./normaliseCityName');

describe('normaliseCityName', () => {
  it('returns empty string for null', () => {
    expect(normaliseCityName(null)).toBe('');
  });

  it('returns empty string for undefined', () => {
    expect(normaliseCityName(undefined)).toBe('');
  });

  it('returns empty string for empty string', () => {
    expect(normaliseCityName('')).toBe('');
  });

  it('returns empty string for whitespace-only string', () => {
    expect(normaliseCityName('   ')).toBe('');
  });

  it('title cases all-lowercase input', () => {
    expect(normaliseCityName('london')).toBe('London');
  });

  it('lowercases all-uppercase input', () => {
    expect(normaliseCityName('LONDON')).toBe('London');
  });

  it('leaves already-normalised input unchanged', () => {
    expect(normaliseCityName('London')).toBe('London');
  });

  it('title cases each word in a multi-word city', () => {
    expect(normaliseCityName('new york')).toBe('New York');
  });

  it('normalises all-uppercase multi-word city', () => {
    expect(normaliseCityName('MILTON KEYNES')).toBe('Milton Keynes');
  });

  it('trims leading and trailing whitespace', () => {
    expect(normaliseCityName('  leeds  ')).toBe('Leeds');
  });
});
