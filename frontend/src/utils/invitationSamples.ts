import type { EventDraft } from '../types/models';

export type InvitationSample = Pick<EventDraft, 'title' | 'date' | 'venue' | 'message' | 'dress' | 'agenda' | 'color' | 'age' | 'years' | 'mapUrl'>;

/** Realistic Sri Lankan invitation examples used only while a draft field is still untouched. */
export const INVITATION_SAMPLES: Record<string, InvitationSample> = {
  WEDDING: {
    title: 'Kavya & Karthik', date: '2027-02-20T17:30',
    venue: 'Cinnamon Grand Colombo, 77 Galle Road, Colombo 3', mapUrl: 'https://maps.google.com/?q=Cinnamon+Grand+Colombo',
    message: 'With the blessings of our families, we would be delighted to celebrate our wedding with you.',
    dress: 'Festive formal · traditional attire welcome',
    agenda: 'Guest arrival, Poruwa ceremony, Dinner & dancing', color: '#b8902b', age: '', years: '',
  },
  BIRTHDAY: {
    title: 'Anya’s 30th Birthday', date: '2027-01-16T18:00',
    venue: 'The Garden Terrace, Cinnamon Lakeside, Colombo 2', mapUrl: 'https://maps.google.com/?q=Cinnamon+Lakeside+Colombo',
    message: 'Join us for an evening of good food, familiar faces, and a little birthday sparkle.',
    dress: 'Garden party chic', agenda: 'Welcome drinks, Cake cutting, Dinner & dancing', color: '#a18244', age: '30', years: '',
  },
  ENGAGEMENT: {
    title: 'Nethmi & Ashan', date: '2027-03-06T18:30',
    venue: 'Cinnamon Lakeside Colombo, 115 Sir Chittampalam A. Gardiner Mawatha, Colombo 2', mapUrl: 'https://maps.google.com/?q=Cinnamon+Lakeside+Colombo',
    message: 'Two families, one promise, and an evening we hope to share with you.',
    dress: 'Cocktail attire · jewel tones welcome', agenda: 'Family blessings, Ring exchange, Dinner', color: '#8c7853', age: '', years: '',
  },
  ANNIVERSARY: {
    title: 'Twenty Years Together', date: '2027-04-10T19:00',
    venue: 'The Ocean Pavilion, Mount Lavinia Hotel, Mount Lavinia', mapUrl: 'https://maps.google.com/?q=Mount+Lavinia+Hotel',
    message: 'We would love you to join us as we celebrate twenty years of shared memories.',
    dress: 'Black tie optional', agenda: 'Champagne reception, Dinner, Anniversary toasts', color: '#b99a55', age: '', years: '20',
  },
  CORPORATE: {
    title: 'An Evening of Possibility', date: '2027-05-22T18:00',
    venue: 'Lotus Ballroom, Shangri-La Colombo, 1 Galle Face, Colombo 2', mapUrl: 'https://maps.google.com/?q=Shangri-La+Colombo',
    message: 'Join us for an evening of thoughtful conversation, fresh ideas, and good company.',
    dress: 'Business formal', agenda: 'Guest registration, Opening keynote, Dinner & networking', color: '#725a3d', age: '', years: '',
  },
};

export function getInvitationSample(category?: string): InvitationSample {
  return INVITATION_SAMPLES[String(category || '').toUpperCase()] || INVITATION_SAMPLES.CORPORATE;
}
