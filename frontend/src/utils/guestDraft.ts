import type { EventDraft } from '../types/models';

const DATABASE = 'einvite-guest-drafts';
const STORE = 'drafts';
const DRAFT_KEY = 'pending-invitation';

export type GuestInvitationDraft = {
  form: Omit<EventDraft, 'customerId'>;
  cover?: File;
  galleryFiles: File[];
  musicFile?: File;
  savedAt: number;
};

function openDraftDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not open local draft storage.'));
  });
}

export async function saveGuestInvitationDraft(draft: GuestInvitationDraft) {
  const db = await openDraftDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE, 'readwrite');
      transaction.objectStore(STORE).put(draft, DRAFT_KEY);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error || new Error('Could not save your invitation draft.'));
      transaction.onabort = () => reject(transaction.error || new Error('Saving your invitation draft was interrupted.'));
    });
  } finally { db.close(); }
}

export async function loadGuestInvitationDraft(): Promise<GuestInvitationDraft | null> {
  const db = await openDraftDb();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction(STORE, 'readonly').objectStore(STORE).get(DRAFT_KEY);
      request.onsuccess = () => resolve((request.result as GuestInvitationDraft | undefined) || null);
      request.onerror = () => reject(request.error || new Error('Could not read your saved invitation draft.'));
    });
  } finally { db.close(); }
}

export async function clearGuestInvitationDraft() {
  const db = await openDraftDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE, 'readwrite');
      transaction.objectStore(STORE).delete(DRAFT_KEY);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error || new Error('Could not clear the saved invitation draft.'));
    });
  } finally { db.close(); }
}
