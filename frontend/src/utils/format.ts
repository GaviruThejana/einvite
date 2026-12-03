export const categoryName = (category?: string) =>
  (category || 'WEDDING').toLowerCase().replace(/(^|_)([a-z])/g, (_, space, letter) => `${space ? ' ' : ''}${letter.toUpperCase()}`);

export const toLocalDateTimeInput = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

export const getApiMessage = (error: unknown, fallback: string) => {
  if (typeof error === 'object' && error !== null && 'response' in error) {
    const response = (error as { response?: { data?: { message?: unknown } } }).response;
    if (typeof response?.data?.message === 'string') return response.data.message;
  }
  return fallback;
};

export const emailIsValid = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

export const isCoupleInvitationCategory = (category?: string) => /wedding|engagement|anniversary/i.test(category || '');

export const parseCoupleNames = (title: string) => {
  const couplePart = title.split(/\s+[—–-]\s+/)[0];
  const names = couplePart.split(/\s*&\s*/);
  return names.length === 2 ? { groomName: names[0].trim(), brideName: names[1].trim() } : { groomName: '', brideName: '' };
};

export const composeCoupleInvitationTitle = (groomName: string, brideName: string, eventName: string, fallback = '') => {
  const names = [groomName.trim(), brideName.trim()].filter(Boolean).join(' & ');
  const base = names || eventName.trim() || fallback.trim();
  const title = names && eventName.trim() ? `${names} — ${eventName.trim()}` : base;
  return title.slice(0, 120);
};
