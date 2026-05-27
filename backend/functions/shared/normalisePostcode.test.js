const { normalisePostcode } = require('./normalisePostcode');

describe('normalisePostcode', () => {
  it('returns empty string for null', () => {
    expect(normalisePostcode(null)).toBe('');
  });

  it('returns empty string for undefined', () => {
    expect(normalisePostcode(undefined)).toBe('');
  });

  it('returns empty string for empty string', () => {
    expect(normalisePostcode('')).toBe('');
  });

  it('inserts space into postcode submitted without one', () => {
    expect(normalisePostcode('SW1A2AA')).toBe('SW1A 2AA');
  });

  it('leaves already-spaced postcode unchanged', () => {
    expect(normalisePostcode('SW1A 2AA')).toBe('SW1A 2AA');
  });

  it('uppercases lowercase input', () => {
    expect(normalisePostcode('sw1a2aa')).toBe('SW1A 2AA');
  });

  it('normalises postcode with mixed case and no space', () => {
    expect(normalisePostcode('sw1a 2aa')).toBe('SW1A 2AA');
  });

  it('handles short outward code format (AN NAA)', () => {
    expect(normalisePostcode('W1A0AX')).toBe('W1A 0AX');
  });

  it('handles standard outward code format (ANN NAA)', () => {
    expect(normalisePostcode('LS11AA')).toBe('LS1 1AA');
  });

  it('handles longer outward code format (AANN NAA)', () => {
    expect(normalisePostcode('EC1A1BB')).toBe('EC1A 1BB');
  });

  it('collapses multiple internal spaces before normalising', () => {
    expect(normalisePostcode('SW1A  2AA')).toBe('SW1A 2AA');
  });
});
