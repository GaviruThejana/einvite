export type InvitationAgendaItem = { title: string; time?: string; description?: string };

export function normalizeAgenda(value: unknown): InvitationAgendaItem[] {
  const source = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(/[,;\n]+/)
      : [];

  return source.flatMap((entry): InvitationAgendaItem[] => {
    if (typeof entry === 'string') {
      const text = entry.trim();
      if (!text) return [];
      const match = text.match(/^(.{1,24}?)\s*[·|—-]\s*(.+)$/);
      return [{ time: match?.[1].trim(), title: (match?.[2] || text).trim() }];
    }
    if (!entry || typeof entry !== 'object') return [];
    const item = entry as Record<string, unknown>;
    const title = [item.title, item.name, item.label].find(part => typeof part === 'string' && part.trim());
    if (typeof title !== 'string') return [];
    const time = [item.time, item.startTime, item.start_time].find(part => typeof part === 'string' && part.trim());
    const description = [item.description, item.note, item.details].find(part => typeof part === 'string' && part.trim());
    return [{ title: title.trim(), ...(typeof time === 'string' ? { time: time.trim() } : {}), ...(typeof description === 'string' ? { description: description.trim() } : {}) }];
  });
}

export function formatAgenda(value: unknown, separator = ' · '): string {
  return normalizeAgenda(value)
    .map(({ time, title, description }) => [time ? `${time} ${title}` : title, description].filter(Boolean).join(' — '))
    .join(separator);
}
