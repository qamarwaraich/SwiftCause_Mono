const normaliseCityName = (value) => {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  return trimmed.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
};

module.exports = { normaliseCityName };
