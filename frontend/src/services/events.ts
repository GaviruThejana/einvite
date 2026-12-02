import { api } from './api';
import type { EventItem, Template } from '../types/models';

export async function listEvents() {
  const { data } = await api.get<EventItem[]>('/events');
  return data;
}

export async function listTemplates() {
  const { data } = await api.get<Template[]>('/events/templates');
  return data;
}

export async function createEvent(payload: Record<string, unknown>) {
  return api.post('/events', payload);
}

export async function updateEvent(id: string, payload: Record<string, unknown>) {
  return api.patch(`/events/${id}`, payload);
}
