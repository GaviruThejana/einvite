export type EventData = Record<string, unknown> & {
  groomName?: string;
  brideName?: string;
  hostName?: string;
  eventName?: string;
  color?: string;
  message?: string;
  mapUrl?: string;
  dress?: string;
  agenda?: string | string[];
  imageUrl?: string;
  videoUrl?: string;
  arrivalTime?: string;
  ceremonyTime?: string;
  ceremonyVenue?: string;
  venueNotes?: string;
  accommodation?: string;
  stayDetails?: string;
  rsvpDate?: string;
  musicUrl?: string;
  gallery?: string[];
  age?: string | number;
  years?: string | number;
};

export type EventItem = {
  id: string;
  slug: string;
  title: string;
  date: string;
  venue: string;
  published: boolean;
  customerId: string;
  templateId: string;
  data: EventData;
  template: { id: string; name: string; category: string; renderer: string; previewImage?: string | null; config?: Record<string, unknown> | string | null };
  _count?: { rsvps: number };
};

export type Guest = {
  id: string;
  eventId: string;
  guestName: string;
  email?: string | null;
  phone?: string | null;
  status: 'ATTENDING' | 'MAYBE' | 'DECLINED';
  guestCount: number;
  dietary?: string | null;
  message?: string | null;
  details?: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
};

export type Customer = { id: string; name: string; email: string; active: boolean };
export type Template = { id: string; name: string; category: string; renderer: string; active: boolean; description?: string | null; previewImage?: string | null; config?: Record<string, unknown> | string | null; _count?: { events: number } };

export type EventDraft = {
  customerId: string;
  templateId: string;
  title: string;
  groomName: string;
  brideName: string;
  hostName: string;
  eventName: string;
  date: string;
  venue: string;
  color: string;
  message: string;
  mapUrl: string;
  imageUrl: string;
  videoUrl: string;
  arrivalTime: string;
  ceremonyTime: string;
  ceremonyVenue: string;
  venueNotes: string;
  accommodation: string;
  stayDetails: string;
  rsvpDate: string;
  musicUrl: string;
  gallery: string[];
  age: string;
  years: string;
  dress: string;
  agenda: string;
};

export type WorkspaceView = 'Overview' | 'Events' | 'Customers' | 'Templates' | 'Guest list' | 'Settings';
export type WorkspaceModal = '' | 'event' | 'customer' | 'reset' | 'notifications' | 'help' | 'template';

export const BLANK_EVENT_DRAFT: EventDraft = {
  customerId: '', templateId: '', title: '', groomName: '', brideName: '', hostName: '', eventName: '', date: '', venue: '', color: '#71856a',
  message: '', mapUrl: '', imageUrl: '', videoUrl: '', arrivalTime: '', ceremonyTime: '', ceremonyVenue: '', venueNotes: '', accommodation: '', stayDetails: '', rsvpDate: '', musicUrl: '', gallery: [], age: '', years: '', dress: '', agenda: '',
};
