import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { v4 as uuid } from 'uuid';
import { completeSuggestion } from '../utils/suggestionDetails';
import { STORAGE_KEYS, safeRemoveItem } from '../utils/storage';
import { combine, content, migrate, snapshot, activity, settingsFor } from '../utils/profile';
import { makeCard } from '../utils/srs';
import { loadProfile, readProfile, writeProfile, legacyProfile } from '../utils/database';

const DEFAULT_SMART_FOLDERS = [
  {
    id: 'folder_smart_life',
    name: 'Đời sống & Giao tiếp',
    isDefault: false,
    wordIds: [],
    tags: ['Đời sống & giao tiếp'],
  },
  {
    id: 'folder_smart_work',
    name: 'Công việc & Kinh doanh',
    isDefault: false,
    wordIds: [],
    tags: ['Công việc & kinh doanh'],
  },
  {
    id: 'folder_smart_study',
    name: 'Học tập & Học thuật',
    isDefault: false,
    wordIds: [],
    tags: ['Học tập & học thuật'],
  },
  {
    id: 'folder_smart_tech',
    name: 'Công nghệ & Truyền thông',
    isDefault: false,
    wordIds: [],
    tags: ['Công nghệ & truyền thông'],
  },
];

const initialFolders = [
  { id: 'default', name: 'Tất cả', isDefault: true, wordIds: [], tags: [] },
  ...DEFAULT_SMART_FOLDERS,
];
const empty = migrate({ words: [], folders: initialFolders });

const translateOne = async (text) => {
  const res = await fetch(
    `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=vi&dt=t&q=${encodeURIComponent(text)}`,
  );
  const data = await res.json();
  return data?.[0]?.[0]?.[0] || '';
};

/** Background fill missing Vietnamese meanings without blocking UI */
const fillMissingViMeanings = async (words, onBatch, concurrency = 4) => {
  const missing = words.filter((w) => w.id && w.word && !w.viMeaning);
  if (missing.length === 0) return;

  let cursor = 0;
  const results = new Map(); // id -> viMeaning

  const worker = async () => {
    while (cursor < missing.length) {
      const i = cursor++;
      const w = missing[i];
      try {
        const vi = await translateOne(w.word);
        if (vi) results.set(w.id, vi);
      } catch (e) {
        console.error('Background translate error', e);
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, missing.length) }, () => worker()));

  if (results.size > 0) {
    onBatch((prev) => {
      let changed = false;
      const next = prev.map((w) => {
        const vi = results.get(w.id);
        if (vi && !w.viMeaning) {
          changed = true;
          return { ...w, viMeaning: vi };
        }
        return w;
      });
      return changed ? next : prev;
    });
  }
};

const getUsedTags = (wordList) => {
  const set = new Set();
  (wordList || []).forEach((w) => {
    if (Array.isArray(w.tags)) {
      w.tags.forEach((t) => {
        if (t && typeof t === 'string' && t.trim()) {
          set.add(t.trim());
        }
      });
    }
  });
  return Array.from(set).sort();
};

export const useVocab = () => {
  const [profile, setProfile] = useState(empty);
  const [isLoading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [fatal, setFatal] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const current = useRef(empty);
  const revision = useRef(0);
  const pending = useRef(Promise.resolve());
  const [extraTags, setExtraTags] = useState([]);
  const change = useCallback((fn) => {
    const next = fn(current.current);
    if (next === current.current) return;
    current.current = next;
    setProfile(next);
    // Stop the chain on a conflicting write. Subsequent edits stay available for export.
    pending.current = pending.current.then(async () => {
      await writeProfile(next, 'current', revision.current);
      revision.current++;
    });
    pending.current.catch((err) => {
      setError('Không lưu được thay đổi. Hãy xuất JSON trước khi tải lại. ' + err.message);
    });
  }, []);
  const setWords = useCallback(
    (fn) =>
      change((p) => {
        const next = typeof fn === 'function' ? fn(p.words) : fn;
        if (next === p.words) return p;
        const ids = new Set(next.map((w) => w.id));
        const prior = new Set(p.words.map((w) => w.id));
        const added = next.filter((w) => !prior.has(w.id));
        const removed = p.words.some((w) => !ids.has(w.id));
        const cards = [...added.map((w) => makeCard(w)), ...p.cards.filter((c) => ids.has(c.wordId))];
        let session = p.session;
        if (removed && session) {
          const keys = new Set(cards.map((c) => c.cardId));
          const queue = session.queue.filter((i) => keys.has(i.cardId));
          const done = session.done.filter((k) => keys.has(k));
          const weak = session.weak.filter((k) => keys.has(k));
          session = cards.length
            ? {
                ...session,
                queue,
                done,
                weak,
                total: queue.length + done.length + weak.length,
                feedback: ids.has(session.feedback?.wordId) ? session.feedback : null,
                sentences: session.sentences.filter((i) => ids.has(i.wordId)),
                undo: null,
              }
            : null;
        }
        return {
          ...p,
          words: next.map(content),
          cards,
          events: removed ? p.events.filter((e) => ids.has(e.wordId)) : p.events,
          session,
        };
      }),
    [change],
  );
  useEffect(() => {
    let active = true;
    loadProfile(initialFolders)
      .then((result) => {
        if (!active) return;
        current.current = result.profile;
        revision.current = result.revision;
        setProfile(result.profile);
        setError(result.warning);
        setLoading(false);
        fillMissingViMeanings(result.profile.words, setWords).catch(() => {});
      })
      .catch((err) => {
        if (active) {
          setFatal(true);
          setError('Không mở được dữ liệu. ' + err.message);
          setLoading(false);
        }
      });
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, 30000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [setWords]);
  const { words, settings } = profile;
  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
  }, [settings.theme]);
  const topics = useMemo(() => [...new Set([...getUsedTags(words), ...extraTags])], [words, extraTags]);
  const addWord = useCallback((w) => setWords((all) => [w, ...all]), [setWords]);
  const addSuggestion = useCallback(
    (suggestion, preview) => {
      const word = {
        ...suggestion,
        id: uuid(),
        collocations: [],
        dateAdded: Date.now(),
      };
      addWord(word);
      completeSuggestion(preview)
        .then((details) => {
          setWords((current) =>
            current.map((card) => {
              if (card.id !== word.id || card.word !== word.word) return card;
              // Preserve edits and review progress made while requests were running.
              const updated = { ...card };
              if (!card.contexts?.length && details.contexts?.length) {
                updated.contexts = details.contexts;
                updated.contextSources = details.contextSources;
              }
              if (!card.collocations?.length && details.collocations?.length)
                updated.collocations = details.collocations;
              for (const key of ['meaning', 'viMeaning', 'phonetic', 'example', 'wordType']) {
                if (card[key] === word[key] && details[key]?.length) updated[key] = details[key];
              }
              return updated;
            }),
          );
        })
        .catch((error) => console.warn('Suggestion enrichment failed', error));
    },
    [addWord, setWords],
  );

  const addWords = useCallback(
    (newWords) => {
      if (Array.isArray(newWords) && newWords.length > 0) {
        setWords((prev) => [...newWords, ...prev]);
      }
    },
    [setWords],
  );

  const batchUpdateWords = useCallback(
    (updatedWordsList) => {
      if (!Array.isArray(updatedWordsList) || updatedWordsList.length === 0) return;
      const updateMap = new Map(updatedWordsList.map((w) => [w.id, content(w)]));
      setWords((prev) => prev.map((w) => (updateMap.has(w.id) ? updateMap.get(w.id) : w)));
    },
    [setWords],
  );

  const updateWord = useCallback(
    (updatedWord) => {
      setWords((prev) => prev.map((w) => (w.id === updatedWord.id ? content(updatedWord) : w)));
    },
    [setWords],
  );

  const deleteWord = useCallback(
    (id) => {
      setWords((prev) => prev.filter((w) => w.id !== id));
    },
    [setWords],
  );

  const clearAllWords = useCallback(() => {
    setWords([]);
    safeRemoveItem(STORAGE_KEYS.SUGGESTIONS_HISTORY);
  }, [setWords]);

  function importSnapshot(raw, mode) {
    const old = current.current;
    const next = combine(old, raw, mode);
    change(() => next);
    const total = next.words.length;
    const added = mode === 'merge' ? total - old.words.length : total;
    return { total, added, updated: (raw.words || raw).length - added };
  }
  async function restore(key) {
    const data =
      (await readProfile(key)) ||
      (key === 'original'
        ? legacyProfile(initialFolders)
        : JSON.parse(
            localStorage.getItem(STORAGE_KEYS.FULL_BACKUP) ||
              localStorage.getItem(STORAGE_KEYS.LEGACY_BACKUP) ||
              'null',
          ));
    if (!data || !(data.words || data).length) throw Error('Không có bản sao lưu.');
    if (!window.confirm('Khôi phục ' + (data.words || data).length + ' từ và ghi đè dữ liệu hiện tại?'))
      return;
    if (fatal) {
      const next = migrate(data);
      await writeProfile(next, 'current', (await readProfile('revision')) || 0);
      window.location.reload();
    } else importSnapshot(data, 'replace');
  }
  return {
    ...profile,
    profile,
    change,
    now,
    topics,
    error,
    fatal,
    restore,
    isLoading,
    addWord,
    addSuggestion,
    addWords,
    batchUpdateWords,
    updateWord,
    deleteWord,
    clearAllWords,
    addTopic: (t) => setExtraTags((tags) => [...tags, t]),
    updateSettings: (settings) => change((p) => ({ ...p, settings: settingsFor(settings) })),
    addFolder: (f) => change((p) => ({ ...p, folders: [...p.folders, f] })),
    updateFolder: (f) =>
      change((p) => ({ ...p, folders: p.folders.map((old) => (old.id === f.id ? f : old)) })),
    deleteFolder: (id) => change((p) => ({ ...p, folders: p.folders.filter((f) => f.id !== id) })),
    importData: (raw) => importSnapshot(raw, 'replace'),
    importSnapshot,
    getFullSnapshotForBackup: (selected) => snapshot(current.current, selected),
    streak: activity(profile, now).streak,
  };
};
