import { api } from './api';
import type { Guest } from '../types/models';

export async function listEventRsvps(eventId: string) {
  const { data } = await api.get<{ rows: Guest[] }>(`/rsvp/event/${eventId}`);
  return data.rows;
}

export async function submitRsvp(slug: string, payload: Record<string, string | number>) {
  return api.post(`/rsvp/${slug}`, payload);
}

export async function downloadEventRsvpsCsv(eventId: string) {
  const { data } = await api.get<Blob>(`/rsvp/event/${eventId}/csv`, { responseType: 'blob' });
  return data;
}
