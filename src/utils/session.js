import {
  algorithm,
  localDay,
  isDue,
  overdue,
  makeCard,
  probability,
  schedule,
  wordStatus,
  calibrate,
} from './srs.js';
import { normalize } from './profile.js';
import { checkAnswer, question, skillFor } from './exercises.js';

export const groups = {
  retry: 'Học lại',
  overdue: 'Quá hạn',
  due: 'Đến hạn',
  extra: 'Bổ trợ',
  new: 'Từ mới',
};
export function matches(w, folder, tag) {
  return (
    (!tag || w.tags.includes(tag)) &&
    (!folder ||
      folder.isDefault ||
      folder.wordIds?.includes(w.id) ||
      [...w.tags, w.wordType].some((t) => folder.tags?.includes(t)))
  );
}
export function budget(p, now) {
  const day = localDay(now),
    s = p.settings;
  const today = p.events.filter((e) => e.mode === 'scheduled' && e.day === day);
  const charged = new Set(today.map((e) => e.cardId));
  const introduced = new Set(today.filter((e) => e.charge === 'new').map((e) => e.wordId));
  const reviewed = new Set(today.filter((e) => e.charge === 'review').map((e) => e.cardId));
  // Legacy data records activity, but has no answer or direction to reconstruct.
  for (const c of p.cards) {
    if (c.legacy && !c.memory && c.last && localDay(c.last) === day) {
      reviewed.add(c.cardId);
      charged.add(c.cardId);
    }
  }
  const single = !s.newLimit && s.reviewLimit === 1;
  const remaining = Math.max(0, s.reviewLimit - reviewed.size - (single ? introduced.size : 0));
  const debt = p.cards.filter((c) => overdue(c, now)).length;
  const paused = s.reduceNew && debt > remaining;
  const borrow = single && !p.cards.some((c) => c.state !== 0 && isDue(c, now));
  const fresh = paused ? 0 : borrow ? remaining : Math.max(0, s.newLimit - introduced.size);
  return { charged, remaining, debt, paused, fresh, introduced, reviewed };
}
function separate(queue) {
  for (let i = 1; i < queue.length; i++) {
    if (queue[i].wordId !== queue[i - 1].wordId) continue;
    const other = queue.findIndex((x, j) => j > i && x.wordId !== queue[i - 1].wordId);
    if (other >= 0) queue.splice(i, 0, queue.splice(other, 1)[0]);
    else {
      queue.splice(i, 1);
      i--;
    }
  }
  return queue;
}
export function plan(
  p,
  now,
  { folder, tag, free, format, wordId, hard, cardId, sentence, explanation } = {},
) {
  const limits = budget(p, now);
  const visible = new Map(
    p.words.filter((w) => (!wordId || w.id === wordId) && matches(w, folder, tag)).map((w) => [w.id, w]),
  );
  const decay = free ? undefined : calibrate(p.events).decay;
  const grouped = Object.fromEntries(Object.keys(groups).map((k) => [k, []]));
  const seen = new Set(),
    usedPhrases = new Set(),
    sentenceWins = new Set();
  const weakSkills = new Map(),
    lastPractice = new Map();
  const savedPhrases = new Set(p.cards.filter((c) => c.phrase).map((c) => c.wordId));
  for (const e of p.events) {
    if (e.mode === 'test') continue;
    if (e.mode === 'free') {
      lastPractice.set(e.wordId, e.time);
      continue;
    }
    if (['type', 'cloze', 'phrase'].includes(e.format)) {
      if (e.independent) weakSkills.delete(e.cardId);
      else weakSkills.set(e.cardId, e);
    }
    if (e.format === 'phrase') usedPhrases.add(e.wordId);
    if (e.independent && ['sentence', 'cloze'].includes(e.format)) sentenceWins.add(e.wordId);
  }
  for (const c of p.cards) {
    const w = visible.get(c.wordId);
    if (!w || (cardId && cardId !== c.cardId) || (hard && !c.hard)) continue;
    const item = {
      cardId: c.cardId,
      wordId: w.id,
      priority: free ? 0 : (probability(c, now, decay) ?? 0),
      due: c.due,
    };
    if (free) {
      if (!cardId && !hard && (seen.has(w.id) || c.direction !== 'en')) continue;
      seen.add(w.id);
      grouped.extra.push({ ...item, format, sentence, explanation, mode: 'free' });
      continue;
    }
    if (!isDue(c, now)) {
      const weak = weakSkills.get(c.cardId);
      if (weak && weak.day !== localDay(now)) {
        grouped.extra.push({ ...item, format: weak.format, mode: 'skill' });
      } else if (
        c.direction === 'en' &&
        sentenceWins.has(w.id) &&
        !usedPhrases.has(w.id) &&
        w.collocations?.some((t) => normalize(t).includes(' ')) &&
        !savedPhrases.has(w.id)
      ) {
        grouped.extra.push({ ...item, format: 'phrase', mode: 'skill' });
      }
      continue;
    }
    const group = c.pending
      ? 'retry'
      : c.state === 0
        ? c.direction === 'en'
          ? 'new'
          : 'extra'
        : overdue(c, now)
          ? 'overdue'
          : 'due';
    grouped[group].push(item);
  }
  let review = limits.remaining,
    fresh = limits.fresh,
    addedReverse = 0;
  const queue = [];
  let waiting = 0;
  for (const [group, list] of Object.entries(grouped)) {
    waiting += list.length;
    if (free) list.sort((a, b) => (lastPractice.get(a.wordId) || 0) - (lastPractice.get(b.wordId) || 0));
    else list.sort((a, b) => a.priority - b.priority || a.due - b.due);
    for (const item of list) {
      if (queue.length >= p.settings.sessionSize) break;
      if (!free && group !== 'retry' && !item.mode && !limits.charged.has(item.cardId)) {
        if (group === 'new') {
          if (!fresh) continue;
          fresh--;
        } else {
          if (!review || (group === 'extra' && addedReverse++ >= 3)) continue;
          review--;
        }
      }
      queue.push({ ...item, group, mode: item.mode || 'scheduled' });
    }
  }
  separate(queue);
  return {
    queue,
    limits,
    waiting: waiting - queue.length,
    counts: Object.keys(groups).map((k) => [groups[k], queue.filter((i) => i.group === k).length]),
  };
}
export function start(queue, id, settings) {
  return {
    id,
    test: queue[0]?.mode === 'test',
    queue,
    total: queue.length,
    done: [],
    weak: [],
    attempts: 0,
    errors: {},
    sentences: [],
    answered: [],
    feedback: null,
    undo: null,
    sentenceLimit: settings.enableSentencePractice
      ? settings.maxSentenceWords || Number.MAX_SAFE_INTEGER
      : -1,
  };
}
export function currentQuestion(p) {
  const item = p.session.queue[0];
  const word = p.words.find((w) => w.id === item.wordId);
  const card = p.cards.find((c) => c.cardId === item.cardId);
  if (item.mode === 'test') return { q: item.question, word, card, item };
  const easier = p.session.errors[item.cardId] >= 2 && !card.phrase && item.mode === 'scheduled';
  const q = question(
    word,
    card,
    p.events,
    easier ? (card.direction === 'vi' ? 'reverse' : 'front') : item.format,
    item.sentence,
    p.materials,
  );
  return { q, word, card, item };
}
// Remember an abandoned new prompt without inventing an answer.
export function closeSession(p) {
  if (!p.session) return p;
  let words = p.words;
  if (!p.session.feedback && p.session.queue.length) {
    const { word, q } = currentQuestion(p);
    if (q.novel)
      words = words.map((w) =>
        w.id === word.id ? { ...w, seenContexts: [...(w.seenContexts || []), q.contextKey] } : w,
      );
  }
  return { ...p, words, session: null };
}

function lastExposure(p, wordId) {
  let last = null;
  for (const item of p.cards)
    if (item.wordId === wordId && item.last != null) last = Math.max(last ?? 0, item.last);
  for (const e of p.events) if (e.wordId === wordId) last = Math.max(last ?? 0, e.time);
  return last;
}

export function answer(p, action, now) {
  const s = p.session;
  if (
    !s ||
    s.feedback ||
    s.id !== action.sessionId ||
    s.attempts !== action.attempt ||
    p.events.some((e) => e.eventId === action.eventId)
  )
    return p;
  if (!action.eventId || !['Again', 'Good', 'Easy'].includes(action.grade) || !skillFor[action.format])
    return p;
  const sentence = action.format === 'sentence';
  if (sentence && s.queue.length) return p;
  const item = sentence ? s.sentences[0] : s.queue[0];
  if (!item || action.cardId !== item.cardId) return p;
  const card = p.cards.find((c) => c.cardId === item.cardId);
  const word = p.words.find((w) => w.id === card.wordId);
  const mode = sentence && item.mode !== 'free' ? 'skill' : item.mode;
  const scheduled = mode === 'scheduled';
  const test = mode === 'test';
  if (test) {
    if (action.hinted || action.revealed || action.format !== 'cloze') return p;
    action = {
      ...action,
      method: 'auto',
      expected: item.question.answer,
      grade: checkAnswer(item.question, word, action.input) ? 'Good' : 'Again',
      contextKey: item.question.contextKey,
      novel: true,
    };
  }
  const grade = action.revealed || action.recognized ? 'Again' : action.grade;
  const last = lastExposure(p, word.id);
  const assisted = !!(action.hinted || s.recall?.hint);
  const day = localDay(now),
    first = !p.events.some((e) => e.cardId === card.cardId && e.mode === 'scheduled' && e.day === day);
  const retry = !!(item.retry || (scheduled && card.pending));
  const decay = scheduled ? calibrate(p.events).decay : undefined;
  const next = scheduled ? schedule(card, grade, now, p.settings, decay) : card;
  const cards = p.cards.map((c) => (c === card ? next : c));
  let created;
  if (
    scheduled &&
    next.state === 2 &&
    card.direction === 'en' &&
    word.viMeaning &&
    !cards.some((c) => c.wordId === word.id && c.direction === 'vi')
  ) {
    created = makeCard(word, 'vi', now);
    cards.push(created);
  }
  const sameWord = (c) => c.wordId === word.id;
  const event = {
    eventId: action.eventId,
    sessionId: s.id,
    cardId: card.cardId,
    wordId: word.id,
    time: now,
    day,
    mode,
    direction:
      mode !== 'scheduled' && ['type', 'cloze', 'reverse'].includes(action.format)
        ? 'vi'
        : card.direction,
    format: action.format,
    skill: skillFor[action.format],
    grade,
    method: action.method,
    correct: grade !== 'Again',
    hinted: assisted || !!action.revealed,
    hintAvailable: action.hintAvailable,
    usedHint: assisted,
    revealed: !!action.revealed,
    independent: grade !== 'Again' && !assisted,
    reason: action.recognized ? 'Chỉ thấy quen' : action.revealed ? 'Đã xem đáp án' : undefined,
    recognized: !!action.recognized,
    confidence: !assisted && !action.revealed ? action.confidence : undefined,
    responseMs: action.responseMs,
    exposureGap: last == null ? null : Math.max(0, now - last),
    ...(action.contextKey && { contextKey: action.contextKey, novel: !!action.novel }),
    ...(test && {
      prompt: item.question.prompt,
      expected: item.question.answer,
      testEnd: s.queue.length === 1,
    }),
    first,
    retry,
    charge: scheduled && first ? (card.direction === 'en' && !card.state ? 'new' : 'review') : null,
    oldDue: card.due,
    newDue: next.due,
    gap: card.last == null ? null : Math.max(0, now - card.last),
    algorithm: scheduled ? algorithm : 'none',
    decay,
    stability: card.memory?.stability,
    mature:
      scheduled &&
      wordStatus(cards.filter(sameWord)) === 'Nhớ lâu' &&
      wordStatus(p.cards.filter(sameWord)) !== 'Nhớ lâu',
    ...(p.settings.saveErrors &&
      grade === 'Again' &&
      action.input && { error: action.input, expected: action.expected }),
  };
  const before = { ...s, undo: null };
  const session = {
    ...before,
    recall: null,
    attempts: s.attempts + 1,
    undo: { eventId: event.eventId, card, created: created?.cardId, before },
  };
  if (test) {
    session.undo = null;
    session.queue = s.queue.slice(1);
    session.done = [...s.done, item.cardId];
  } else if (sentence) {
    session.sentences = s.sentences.slice(1);
    session.answered = [...s.answered, word.id];
  } else {
    const queue = s.queue.slice(1);
    if (event.correct) {
      session.done = [...s.done, item.cardId];
      if (
        s.sentenceLimit >= 0 &&
        (s.sentenceLimit === null || s.sentences.length < s.sentenceLimit) &&
        !s.sentences.some((x) => x.wordId === word.id)
      ) {
        session.sentences = [...s.sentences, item];
      }
    } else {
      const count = (s.errors[item.cardId] || 0) + 1;
      session.errors = { ...s.errors, [item.cardId]: count };
      if (count >= 3) session.weak = [...s.weak, item.cardId];
      else {
        let index = Math.min(3, queue.length);
        while (
          index < queue.length &&
          index < 5 &&
          (queue[index]?.wordId === word.id || queue[index - 1]?.wordId === word.id)
        )
          index++;
        queue.splice(index, 0, { ...item, retry: true });
      }
    }
    session.queue = queue;
    if (!event.correct || action.method === 'auto') {
      session.feedback = {
        wordId: word.id,
        cardId: card.cardId,
        correct: event.correct,
        hinted: event.hinted,
        reason: event.reason,
        explanation: item.explanation,
        expected: action.expected,
        sentence: action.sentence,
        phrase: action.phrase,
        input: event.error,
        format: action.format,
      };
    }
  }
  return { ...p, cards, events: [...p.events, event], session };
}
export function undo(p) {
  const u = p.session?.undo;
  if (!u) return p;
  return {
    ...p,
    session: { ...u.before, undo: null },
    events: p.events.filter((e) => e.eventId !== u.eventId),
    cards: p.cards
      .filter((c) => c.cardId !== u.created)
      .map((c) => (c.cardId === u.card.cardId ? u.card : c)),
  };
}
export function savePhrase(p, word, phrase, meaning, example, now) {
  const key = normalize(phrase);
  if (!key.includes(' ') || p.cards.some((c) => normalize(c.phrase) === key)) return p;
  return { ...p, cards: [...p.cards, { ...makeCard(word, 'phrase', now, key), meaning, example }] };
}
