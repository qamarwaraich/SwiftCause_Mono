export const normalisePostcode = (value: string): string => {
  if (typeof value !== 'string') return '';
  const stripped = value.replace(/\s+/g, '').toUpperCase();
  if (stripped.length < 5) return stripped;
  return `${stripped.slice(0, -3)} ${stripped.slice(-3)}`;
};
