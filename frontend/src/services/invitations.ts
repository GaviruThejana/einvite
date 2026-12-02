import { api } from './api';
import type { EventItem } from '../types/models';

export async function getPublicInvitation(slug: string, signal?: AbortSignal) {
  const { data } = await api.get<EventItem>(`/events/public/${slug}`, { signal });
  return data;
}
