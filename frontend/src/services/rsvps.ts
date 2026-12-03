import { api } from './api';
import type { Guest } from '../types/models';

export type PublicBlessing = Pick<Guest, 'guestName' | 'guestCount' | 'status' | 'message' | 'createdAt'>;
export type GuestPage = { page: number; pageSize: number; total: number; totalPages: number; attending: number; maybe: number; declined: number; headcount: number; rows: Guest[] };

export async function listEventRsvps(eventId: string) {
  const { data } = await api.get<{ rows: Guest[] }>(`/rsvp/event/${eventId}`);
  return data.rows;
}

export async function listEventRsvpPage(eventId: string, page = 1, pageSize = 25, signal?: AbortSignal) {
  const { data } = await api.get<GuestPage>(`/rsvp/event/${encodeURIComponent(eventId)}/page`, { params: { page, pageSize }, signal });
  return data;
}

export async function submitRsvp(slug: string, payload: Record<string, string | number>) {
  return api.post(`/rsvp/${slug}`, payload);
}

export async function listPublicBlessings(slug: string, signal?: AbortSignal) {
  const { data } = await api.get<{ rows: PublicBlessing[] }>(`/rsvp/public/${encodeURIComponent(slug)}`, { signal });
  return data.rows;
}

export async function downloadEventRsvpsCsv(eventId: string) {
  const { data } = await api.get<Blob>(`/rsvp/event/${eventId}/csv`, { responseType: 'blob' });
  return data;
}
