export type EventData = Record<string, unknown> & {
  color?: string;
  message?: string;
  mapUrl?: string;
  dress?: string;
  agenda?: string | string[];
  imageUrl?: string;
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
  template: { id: string; name: string; category: string; renderer: string };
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
  createdAt: string;
};

export type Customer = { id: string; name: string; email: string; active: boolean };
export type Template = { id: string; name: string; category: string; renderer: string };

export type EventDraft = {
  customerId: string;
  templateId: string;
  title: string;
  date: string;
  venue: string;
  color: string;
  message: string;
  mapUrl: string;
  imageUrl: string;
  gallery: string[];
  age: string;
  years: string;
  dress: string;
  agenda: string;
};

export type WorkspaceView = 'Overview' | 'Events' | 'Customers' | 'Templates' | 'Guest list' | 'Settings';
export type WorkspaceModal = '' | 'event' | 'customer' | 'reset' | 'notifications' | 'help';

export const BLANK_EVENT_DRAFT: EventDraft = {
  customerId: '', templateId: '', title: '', date: '', venue: '', color: '#71856a',
  message: '', mapUrl: '', imageUrl: '', gallery: [], age: '', years: '', dress: '', agenda: '',
};
