export function previewFieldFromTarget(target: EventTarget | null): string {
  if (!(target instanceof HTMLElement)) return '';
  const explicitField = target.closest<HTMLElement>('[data-preview-field]')?.dataset.previewField;
  if (explicitField) return explicitField;
  const label = target.closest('label')?.textContent?.toLowerCase() || '';
  const text = `${label} ${target.getAttribute('name') || ''} ${target.getAttribute('aria-label') || ''} ${target.getAttribute('placeholder') || ''} ${target.textContent || ''}`.toLowerCase();
  if (/guest.?name|full name|attendee name/.test(text)) return 'guestName';
  if (/attendance|response|attending|declined|maybe/.test(text)) return 'rsvp';
  if (/guest.?count|number of guests|party size/.test(text)) return 'rsvp';
  if (/timeline|agenda|schedule/.test(text)) return 'agenda';
  if (/dress/.test(text)) return 'dress';
  if (/map|directions|meeting link/.test(text)) return 'mapUrl';
  if (/venue|location|address/.test(text)) return 'venue';
  if (/date|time/.test(text)) return 'date';
  if (/gallery/.test(text) || (target instanceof HTMLInputElement && target.multiple && target.type === 'file')) return 'gallery';
  if (/cover|hero photo/.test(text) || (target instanceof HTMLInputElement && target.type === 'file' && target.accept.startsWith('image/'))) return 'image';
  if (/groom/.test(text)) return 'groomName';
  if (/bride/.test(text)) return 'brideName';
  if (/message|note|wish|dietary/.test(text)) return 'message';
  if (/event name|event title|names or event title/.test(text)) return 'eventName';
  if (/name|title/.test(text)) return 'title';
  return '';
}

export function previewValue(value: string, wasEdited: boolean, fallback: string): string {
  const clean = value.trim();
  return clean || (wasEdited ? '' : fallback);
}
