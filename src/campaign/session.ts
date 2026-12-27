import { create } from 'zustand';
import type { CampaignPackage } from './model';
import type { Scenario } from './scenario';

export interface Book {
  document?: CampaignPackage | Scenario;
  notices?: string[];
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
      try {
        const tx = db.transaction('books', write ? 'readwrite' : 'readonly');
        const op = run(tx.objectStore('books'));
        tx.oncomplete = () => resolve(op.result);
        tx.onabort = () => reject(tx.error);
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}

export const bookmark = (id: string) => 'atlas-page-' + id;
export function pageOf(book: Book) {
  const doc = book.document;
  const start = doc?.schema === 'atlas-scenario-v1'
    ? Math.max(0, book.pack.snapshots.findIndex(s => s.date.slice(0, 10) === doc.startDate)) : 0;
  try {
    const saved = localStorage.getItem(bookmark(book.id));
    const n = Number(saved);
    return saved !== null && Number.isInteger(n) && n >= 0 && n < book.pack.snapshots.length ? n : start;
  } catch {
    return start;
  }
}
