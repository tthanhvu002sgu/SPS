import { normalizeWordTags, isStatusTag, isWordType } from './tags.js';
import { makeCard, localDay, plusDays } from './srs.js';

export const normalize = (text) =>
  String(text ?? '')
    .normalize('NFC')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
export const defaults = {
  newLimit: 10,
  reviewLimit: 80,
  sessionSize: 15,
  minutes: 20,
  reduceNew: true,
  retention: 0.9,
  voiceURI: '',
  geminiApiKey: '',
  geminiModel: 'gemini-2.5-flash-lite',
  theme: 'sepia',
  enableSentencePractice: true,
  maxSentenceWords: 5,
  saveErrors: false,
};
export function settingsFor(raw = {}) {
  const settings = { ...defaults };
  for (const key in defaults) {
    if (typeof raw[key] === typeof defaults[key]) settings[key] = raw[key];
  }
  if (raw.dailyLimit && raw.newLimit == null) {
    settings.newLimit = raw.dailyLimit === 1 ? 0 : Math.max(1, Math.round(raw.dailyLimit / 4));
    settings.reviewLimit = raw.dailyLimit - settings.newLimit;
    settings.upgraded = true;
  }
  if (raw.upgraded) settings.upgraded = true;
  for (const key of ['newLimit', 'reviewLimit', 'sessionSize', 'maxSentenceWords', 'minutes']) {
    settings[key] = Math.max(key === 'sessionSize' ? 1 : 0, Math.trunc(settings[key]) || 0);
  }
  if (![0.8, 0.85, 0.9, 0.95].includes(settings.retention)) settings.retention = 0.9;
  if (settings.geminiApiKey === '***') settings.geminiApiKey = '';
  return settings;
}

const scheduleKeys = [
  'repetition',
  'interval',
  'efactor',
  'lastReviewed',
  'isReviewedToday',
  'nextReviewDate',
  'ease',
  'geminiApiKey',
];
export function content(w) {
  const copy = normalizeWordTags(w);
  const labels = Array.isArray(w.tags)
    ? w.tags.filter((t) => typeof t === 'string' && t.trim() && !isStatusTag(t) && !isWordType(t))
    : [];
  if (labels.length) copy.tags = [...new Set(labels.map((t) => t.trim()))];
  for (const k of scheduleKeys) delete copy[k];
  return copy;
}

export function migrate(raw, now = Date.now()) {
  const data = Array.isArray(raw) ? { words: raw } : raw;
  if (!Array.isArray(data?.words) || (data.version && ![1, 2, 3].includes(data.version)))
    throw Error('Phiên bản dữ liệu không hợp lệ');
  const words = data.words.map((w) => {
    if (typeof w?.word !== 'string' || !normalize(w.word)) throw Error('Từ không hợp lệ');
    return { ...w, id: String(w.id ?? 'legacy:' + normalize(w.word)) };
  });
  const modern = data.version === 3;
  const p = {
    version: 3,
    words: words.map(content),
    settings: settingsFor(data.settings),
    folders: (
      data.folders ?? [{ id: 'default', name: 'Tất cả', isDefault: true, tags: [], wordIds: [] }]
    ).map((f) => ({ ...f, wordIds: (f.wordIds || []).map(String) })),
    reviewHistory: data.reviewHistory ?? {},
    cards: modern ? data.cards : words.map((w) => makeCard(w, 'en', now)),
    events: modern ? data.events : [],
    session: modern ? (data.session ?? null) : null,
    materials: modern ? (data.materials ?? []) : [],
  };
  validate(p);
  return p;
}
export function validate(p) {
  const invalid = () => {
    throw Error('Dữ liệu không hợp lệ hoặc có liên kết bị thiếu.');
  };
  const ids = (items, key) => {
    if (!Array.isArray(items)) invalid();
    const set = new Set(items.map((x) => x[key]));
    if (set.size !== items.length || [...set].some((id) => typeof id !== 'string' || !id)) invalid();
    return set;
  };
  const words = ids(p.words, 'id'),
    cards = ids(p.cards, 'cardId');
  const events = ids(p.events, 'eventId');
  ids(p.materials, 'id');
  ids(p.folders, 'id');
  const linked = new Map(p.cards.map((c) => [c.cardId, c.wordId]));
  const stringList = (value) => Array.isArray(value) && value.every((t) => typeof t === 'string');
  for (const word of p.words) {
    for (const k of ['meaning', 'viMeaning', 'phonetic', 'example', 'exampleVi', 'memo', 'wordType']) {
      if (word[k] != null && typeof word[k] !== 'string') invalid();
    }
    if (
      !stringList(word.answers ?? []) ||
      !stringList(word.rejected ?? []) ||
      !stringList(word.contexts ?? [])
    )
      invalid();
    if (!stringList(word.seenContexts ?? [])) invalid();
  }
  for (const folder of p.folders) {
    if (
      typeof folder.name !== 'string' ||
      !stringList(folder.tags ?? []) ||
      !Array.isArray(folder.wordIds ?? [])
    )
      invalid();
  }
  for (const value of Object.values(p.reviewHistory)) {
    if (!value || !Number.isFinite(value.total) || !Array.isArray(value.reviewedWords ?? [])) invalid();
  }
  for (const material of p.materials) {
    if (
      !material.data ||
      !material.result ||
      !['memo', 'family', 'story', 'chat', 'context', 'example', 'errors'].includes(material.tool)
    )
      invalid();
  }
  const roots = new Set();
  for (const c of p.cards) {
    if (
      !words.has(c.wordId) ||
      !Number.isFinite(c.due) ||
      ![0, 1, 2, 3].includes(c.state) ||
      !['en', 'vi', 'phrase'].includes(c.direction) ||
      (c.last != null && !Number.isFinite(c.last))
    )
      invalid();
    if (
      c.memory &&
      (!Number.isFinite(c.memory.last_review) ||
        !Number.isFinite(c.memory.stability) ||
        !Number.isFinite(c.memory.difficulty))
    )
      invalid();
    if (c.direction === 'en') {
      if (roots.has(c.wordId)) invalid();
      roots.add(c.wordId);
    }
    if (c.type !== (c.direction === 'phrase' ? 'phrase' : 'word') || typeof c.phrase !== 'string')
      invalid();
  }
  if (roots.size !== words.size) invalid();
  for (const e of p.events) {
    if (
      !words.has(e.wordId) ||
      linked.get(e.cardId) !== e.wordId ||
      !Number.isFinite(e.time) ||
      !e.sessionId ||
      typeof e.day !== 'string' ||
      !['scheduled', 'skill', 'free', 'test'].includes(e.mode) ||
      (e.mode === 'test' &&
        (typeof e.prompt !== 'string' ||
          typeof e.expected !== 'string' ||
          !e.prompt.includes('___') ||
          !Number.isFinite(e.exposureGap))) ||
      !['Again', 'Good', 'Easy'].includes(e.grade)
    )
      invalid();
  }
  if (p.session) {
    const check = (s) => {
      const validItem = (i) =>
        words.has(i.wordId) &&
        linked.get(i.cardId) === i.wordId &&
        (i.mode !== 'test' ||
          (s.test &&
            i.question?.format === 'cloze' &&
            typeof i.question.prompt === 'string' &&
            i.question.prompt.includes('___') &&
            typeof i.question.answer === 'string' &&
            !!i.question.answer.trim() &&
            typeof i.question.contextKey === 'string'));
      if (
        !s?.id ||
        !Array.isArray(s.queue) ||
        !s.queue.every(validItem) ||
        (s.test &&
          (s.undo || s.feedback || s.sentences?.length || s.queue.some((i) => i.mode !== 'test'))) ||
        new Set(s.queue.map((i) => i.cardId)).size !== s.queue.length ||
        !stringList(s.done) ||
        !stringList(s.weak) ||
        !stringList(s.answered) ||
        !s.errors ||
        !Number.isInteger(s.attempts) ||
        !Array.isArray(s.sentences) ||
        !s.sentences.every(validItem) ||
        (s.feedback && !validItem(s.feedback))
      )
        invalid();
    };
    check(p.session);
    const u = p.session.undo;
    if (u) {
      check(u.before);
      if (!events.has(u.eventId) || !cards.has(u.card?.cardId) || u.before.id !== p.session.id)
        invalid();
    }
  }
  return p;
}

export function snapshot(p, selected) {
  const copy = { ...p, exportedAt: new Date().toISOString(), settings: { ...p.settings } };
  delete copy.settings.geminiApiKey;
  if (selected) {
    const ids = new Set(selected.map((w) => w.id));
    for (const key of ['cards', 'events']) copy[key] = p[key].filter((x) => ids.has(x.wordId));
    copy.words = p.words.filter((w) => ids.has(w.id));
    copy.folders = p.folders.map((f) => ({ ...f, wordIds: f.wordIds?.filter((id) => ids.has(id)) }));
    copy.materials = [];
    copy.reviewHistory = {};
    copy.session = null;
  }
  return copy;
}

const union = (a = [], b = []) => [...new Set([...a, ...b])];
export function combine(current, raw, mode = 'replace', now = Date.now()) {
  const incoming = migrate(raw, now);
  if (mode === 'replace') {
    if (!raw.settings) incoming.settings = current.settings;
    if (!raw.folders) incoming.folders = current.folders;
    incoming.settings = { ...incoming.settings, geminiApiKey: current.settings.geminiApiKey };
    return incoming;
  }
  const words = new Map(current.words.map((w) => [w.id, w]));
  const names = new Map(current.words.map((w) => [normalize(w.word), w.id]));
  const mapping = new Map();
  for (const w of incoming.words) {
    const name = normalize(w.word);
    const id = names.get(name) || w.id;
    const before = words.get(id);
    if (before && normalize(before.word) !== name) throw Error('Trùng ID với từ khác');
    mapping.set(w.id, id);
    names.set(name, id);
    const merged = { ...before, ...w, id };
    if (before) {
      for (const k of ['meaning', 'viMeaning', 'phonetic', 'example', 'wordType', 'collocations']) {
        if (!w[k]?.length && before[k] != null) merged[k] = before[k];
      }
      merged.tags = union(before.tags, w.tags);
      if (before.contexts || w.contexts) merged.contexts = union(before.contexts, w.contexts);
      if (before.seenContexts || w.seenContexts)
        merged.seenContexts = union(before.seenContexts, w.seenContexts);
      if (before.contextSources || w.contextSources)
        merged.contextSources = { ...before.contextSources, ...w.contextSources };
    }
    words.set(id, merged);
  }
  const cards = new Map(current.cards.map((c) => [c.cardId, c]));
  const keys = new Map(
    current.cards.map((c) => [JSON.stringify([c.wordId, c.direction, normalize(c.phrase)]), c.cardId]),
  );
  const links = new Map();
  for (const c of incoming.cards) {
    const wordId = mapping.get(c.wordId);
    const key = JSON.stringify([wordId, c.direction, normalize(c.phrase)]);
    const cardId = keys.get(key) || key;
    links.set(c.cardId, cardId);
    keys.set(key, cardId);
    const old = cards.get(cardId);
    if (!old || (raw.version === 3 && c.last > old.last)) cards.set(cardId, { ...c, wordId, cardId });
  }
  // Replacing a card from a newer snapshot invalidates an older undo checkpoint.
  const checkpoint = current.session?.undo;
  const changedCard =
    checkpoint &&
    cards.get(checkpoint.card.cardId) !== current.cards.find((c) => c.cardId === checkpoint.card.cardId);
  const session = changedCard ? { ...current.session, undo: null } : current.session;
  const events = new Map(current.events.map((e) => [e.eventId, e]));
  for (const e of incoming.events) {
    if (!events.has(e.eventId))
      events.set(e.eventId, { ...e, wordId: mapping.get(e.wordId), cardId: links.get(e.cardId) });
  }
  const folders = new Map(current.folders.map((f) => [f.id, f]));
  for (const f of incoming.folders) {
    const old = folders.get(f.id);
    folders.set(f.id, {
      ...f,
      ...old,
      wordIds: union(
        old?.wordIds,
        f.wordIds?.map((id) => mapping.get(id) || id),
      ),
      tags: union(old?.tags, f.tags),
    });
  }
  const reviewHistory = { ...current.reviewHistory };
  for (const [day, h] of Object.entries(incoming.reviewHistory)) {
    const old = reviewHistory[day];
    const reviewedWords = union(
      old?.reviewedWords,
      h.reviewedWords?.map((id) => mapping.get(id) || id),
    );
    reviewHistory[day] = {
      reviewedWords,
      total: Math.max(h.total || 0, old?.total || 0, reviewedWords.length),
      correct: Math.max(old?.correct || 0, h.correct || 0),
    };
  }
  const materials = [
    ...new Map([...incoming.materials, ...current.materials].map((m) => [m.id, m])).values(),
  ];
  return validate({
    ...current,
    words: [...words.values()],
    cards: [...cards.values()],
    folders: [...folders.values()],
    events: [...events.values()].sort((a, b) => a.time - b.time),
    reviewHistory,
    materials,
    session: current.words.length ? session : incoming.session,
  });
}
export function activity(p, now) {
  const dates = new Set(Object.keys(p.reviewHistory).filter((day) => p.reviewHistory[day].total > 0));
  for (const e of p.events) dates.add(e.day);
  let streak = 0;
  let day = dates.has(localDay(now)) ? now : plusDays(now, -1);
  while (dates.has(localDay(day))) {
    streak++;
    day = plusDays(day, -1);
  }
  return { streak, dates };
}
