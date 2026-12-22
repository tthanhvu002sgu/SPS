import { STORAGE_KEYS as K } from './storage.js';
import { migrate, snapshot } from './profile.js';
import { localDay } from './srs.js';

let connection;
function database() {
  if (!connection)
    connection = new Promise((resolve, reject) => {
      const open = indexedDB.open('spacedrep-learning', 1);
      open.onupgradeneeded = () => open.result.createObjectStore('profiles');
      open.onerror = () => reject(open.error);
      open.onsuccess = () => resolve(open.result);
    });
  return connection;
}
export async function readProfile(key) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const get = db.transaction('profiles').objectStore('profiles').get(key);
    get.onsuccess = () => resolve(get.result);
    get.onerror = () => reject(get.error);
  });
}
// Store the session and its event log in one transaction. A stale tab must
// not overwrite reviews committed by another tab.
export async function writeProfile(profile, key = 'current', expected) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('profiles', 'readwrite');
    const store = tx.objectStore('profiles');
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error || Error('Dữ liệu đã thay đổi ở tab khác. Hãy tải lại trang.'));
    if (expected != null) {
      const get = store.get('revision');
      get.onsuccess = () => {
        if ((get.result || 0) !== expected) {
          tx.abort();
          return;
        }
        store.put(expected + 1, 'revision');
        store.put(profile, key);
      };
    } else store.put(profile, key);
  });
}
export function legacyProfile(folders) {
  const read = (key, fallback) => JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback;
  const words = read(K.WORDS, []);
  return {
    version: 2,
    words,
    settings: read(K.SETTINGS, words.length ? { dailyLimit: 20 } : {}),
    folders: read(K.FOLDERS, folders),
    reviewHistory: read(K.HISTORY, {}),
  };
}
let initializing;
export function loadProfile(folders) {
  if (!initializing)
    initializing = initialize(folders).finally(() => {
      initializing = null;
    });
  return initializing;
}
async function initialize(folders) {
  const revision = (await readProfile('revision')) || 0;
  const stored = await readProfile('current');
  const raw = stored || legacyProfile(folders);
  if (!stored && raw.words.length) await writeProfile(raw, 'original');
  const profile = migrate(raw);
  if (!stored) {
    await writeProfile(profile, 'current', revision);
    migrate(await readProfile('current'));
  }
  let warning = '';
  try {
    if (profile.words.length && (await readProfile('daily'))?.date !== localDay(Date.now())) {
      await writeProfile({ ...snapshot(profile), date: localDay(Date.now()) }, 'daily');
    }
    const estimate = await navigator.storage?.estimate?.();
    if (estimate && estimate.usage > estimate.quota * 0.9)
      warning = 'Bộ nhớ gần đầy. Hãy xuất bản sao JSON.';
  } catch {
    warning = 'Không tạo được bản sao lưu hằng ngày. Hãy xuất JSON.';
  }
  return { profile, revision: revision + Number(!stored), warning };
}
