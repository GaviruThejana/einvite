import { API_CONFIGURATION_ERROR, api } from './api';
import type { EventItem, Template } from '../types/models';

export async function listEvents() {
  const { data } = await api.get<EventItem[]>('/events');
  return data;
}

export async function listTemplates() {
  if (API_CONFIGURATION_ERROR) throw new Error(API_CONFIGURATION_ERROR);
  try {
    const { data } = await api.get<Template[]>('/events/templates');
    return data;
  } catch (error) {
    // Render free instances may be waking from sleep. Retry network and server
    // errors once, but don't retry client errors such as 404 or 401.
    const status = typeof error === 'object' && error !== null && 'response' in error
      ? (error as { response?: { status?: number } }).response?.status
      : undefined;
    if (typeof status === 'number' && status < 500) throw error;
    await new Promise(resolve => setTimeout(resolve, 900));
    const { data } = await api.get<Template[]>('/events/templates');
    return data;
  }
}

export async function listTemplateCategories() {
  const { data } = await api.get<string[]>('/events/categories');
  return data;
}

export async function createTemplate(payload: Record<string, unknown>) { return api.post('/events/templates', payload); }
export async function updateTemplate(id: string, payload: Record<string, unknown>) { return api.patch(`/events/templates/${encodeURIComponent(id)}`, payload); }
export async function deleteTemplate(id: string) { return api.delete(`/events/templates/${encodeURIComponent(id)}`); }

export async function createEvent(payload: Record<string, unknown>) {
  return api.post('/events', payload);
}

export async function updateEvent(id: string, payload: Record<string, unknown>) {
  return api.patch(`/events/${id}`, payload);
}

export async function deleteEvent(id: string) {
  return api.delete(`/events/${encodeURIComponent(id)}`);
}
