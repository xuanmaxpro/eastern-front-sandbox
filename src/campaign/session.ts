import { create } from 'zustand';
import type { CampaignPackage } from './model';

export interface Book {
  id: string;
  pack: CampaignPackage;
  temporary?: boolean;
}

export const useAtlas = create<{ book: Book | null }>(() => ({ book: null }));

// Only imported packs are stored here. Progress is separate so a tick never rewrites a whole pack.
export async function shelf<T>(run: (store: IDBObjectStore) => IDBRequest<T>, write = false): Promise<T> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('atlas-library', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('books', { keyPath: 'id' });
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction('books', write ? 'readwrite' : 'readonly');
      const op = run(tx.objectStore('books'));
      tx.oncomplete = () => resolve(op.result);
      tx.onabort = () => reject(tx.error);
      db.close();
    };
  });
}

export const bookmark = (id: string) => 'atlas-page-' + id;
export function pageOf(book: Book) {
  try {
    const n = Number(localStorage.getItem(bookmark(book.id)));
    return Number.isInteger(n) && n >= 0 && n < book.pack.snapshots.length ? n : 0;
  } catch {
    return 0;
  }
}
