import test from 'node:test';
import assert from 'node:assert/strict';
import { activity, combine, migrate, snapshot, settingsFor } from '../src/utils/profile.js';
import { answer, budget, currentQuestion, plan, savePhrase, start, undo } from '../src/utils/session.js';
import {
  calibrate,
  DAY,
  isDue,
  localDay,
  makeCard,
  plusDays,
  probability,
  schedule,
  status,
  wordStatus,
} from '../src/utils/srs.js';
import { checkAnswer, cloze, proficiency, question, spellingDiff } from '../src/utils/exercises.js';
import { report, retention, performanceBySkill } from '../src/utils/reports.js';

const now = new Date(2026, 4, 21, 15).getTime();
const word = (id) => ({
  id,
  word: id,
  viMeaning: 'Nghĩa ' + id,
  example: 'I choose ' + id + '.',
  tags: ['academic'],
});
const old = (id, gap, interval) => ({
  ...word(id),
  lastReviewed: now - gap * DAY,
  nextReviewDate: now + (interval - gap) * DAY,
  interval,
  repetition: 4,
  efactor: 2.5,
});
const legacy = {
  version: 2,
  settings: { dailyLimit: 20, geminiApiKey: 'secret' },
  words: [word('new'), old('late', 10, 7), old('forgot', 6, 6), old('mature', 7, 35)],
  reviewHistory: { [localDay(now - DAY)]: { total: 4, correct: 3, reviewedWords: ['late'] } },
};
const library = (names) => migrate(names.split('').map(word), now);
const begin = (p, filters = {}, time = now) => ({
  ...p,
  session: start(plan(p, time, filters).queue, 'session', p.settings),
});
const reply = (p, grade, options = {}, time = now) =>
  answer(
    p,
    {
      grade,
      sessionId: p.session.id,
      cardId: p.session.queue[0].cardId,
      eventId: 'e' + p.events.length,
      attempt: p.session.attempts,
      format: 'front',
      method: 'self',
      ...options,
    },
    time,
  );
const proceed = (p) => ({ ...p, session: { ...p.session, feedback: null } });
function fixture() {
  const p = migrate(legacy, now);
  return proceed(reply(begin(p, { wordId: 'forgot' }), 'Again'));
}

test('legacy round trip keeps due dates, content, limits and activity without invented reviews', () => {
  const p = migrate(legacy, now);
  assert.deepEqual(
    p.cards.map((c) => c.due),
    legacy.words.map((w) => w.nextReviewDate ?? now),
  );
  assert.equal(p.settings.newLimit, 5);
  assert.equal(p.settings.reviewLimit, 15);
  assert.equal(p.events.length, 0);
  assert.equal(activity(p, now).streak, 1);
  const once = library('XYZ');
  const merged = combine(once, legacy, 'merge', now);
  assert.deepEqual(combine(merged, legacy, 'merge', now), merged);
  const data = fixture();
  const exported = JSON.stringify(snapshot(data));
  assert.ok(!exported.includes('secret'));
  const restored = combine(library(''), JSON.parse(exported));
  assert.equal(restored.settings.geminiApiKey, '');
  for (const key of ['cards', 'words', 'events', 'reviewHistory', 'session'])
    assert.deepEqual(restored[key], JSON.parse(exported)[key]);
  assert.deepEqual(combine(restored, JSON.parse(exported), 'merge').events, restored.events);
  assert.throws(() => migrate({ ...data, cards: [] }));
  assert.throws(() => migrate({ ...data, events: [...data.events, ...data.events] }));
});
test('four states, queue priority, preview, forecast, undo and local midnight', () => {
  const p = fixture();
  assert.deepEqual(p.cards.map(status), ['Mới', 'Đang ôn', 'Học lại', 'Nhớ lâu']);
  const { queue, counts } = plan(p, now);
  assert.deepEqual(
    queue.map((i) => i.wordId),
    ['forgot', 'late', 'new'],
  );
  assert.equal(
    queue.length,
    counts.reduce((n, [, v]) => n + v, 0),
  );
  const stats = report(p, now);
  assert.equal(stats.debt, 1);
  assert.equal(stats.forecast[0].due, 1);
  assert.equal(stats.forecast.length, 7);
  assert.equal(activity(p, now).streak, 2);
  assert.equal(budget(p, now).reviewed.size, 1);
  assert.equal(budget(p, plusDays(now, 1)).reviewed.size, 0);
  assert.equal(undo(p).events.length, 0);
  assert.equal(undo(p).cards[2].due, now);
});
test('A B C D A E charges A once and retains only one retry', () => {
  let p = begin(library('ABCDE'));
  const original = p;
  p = reply(p, 'Again');
  assert.deepEqual(
    p.session.queue.map((i) => i.wordId),
    ['B', 'C', 'D', 'A', 'E'],
  );
  assert.equal(reply(p, 'Good'), p);
  p = proceed(p);
  for (let n = 0; n < 4; n++) p = reply(p, 'Good');
  assert.equal(p.session.queue[0].wordId, 'E');
  assert.equal(p.session.done.length, 4);
  assert.equal(p.session.attempts, 5);
  assert.equal(budget(p, now).introduced.size, 4);
  assert.equal(p.session.sentences.length, 4);
  assert.equal(answer(p, { attempt: original.session.attempts, sessionId: 'session', eventId: 'e0' }), p);
  assert.equal(reply(p, 'Good', { eventId: 'e0' }), p);
});
test('one card: wrong, correct, undo, reload and fail twice more', () => {
  let p = proceed(reply(begin(library('A')), 'Again'));
  const restored = migrate(JSON.parse(JSON.stringify(snapshot(undo(reply(p, 'Good'))))));
  assert.equal(restored.cards.length, 1);
  assert.equal(restored.cards[0].pending, true);
  assert.equal(restored.events.length, 1);
  assert.equal(restored.session.queue[0].wordId, 'A');
  p = proceed(reply(proceed(reply(restored, 'Again')), 'Again'));
  assert.equal(p.session.weak.length, 1);
  assert.equal(p.session.queue.length, 0);
  assert.equal(p.session.sentences.length, 0);
  assert.equal(p.cards[0].lapses, 0);
  assert.equal(
    plan({ ...p, settings: { ...p.settings, newLimit: 0, reviewLimit: 0 } }, now).queue.length,
    1,
  );
});
test('budgets are global and pause new cards during backlog, with legacy one-card fallback', () => {
  const p = fixture();
  p.settings.reviewLimit = 1;
  const folder = { wordIds: ['new'] };
  assert.equal(plan(p, now, { folder }).queue.length, 0);
  p.settings.reduceNew = false;
  assert.equal(plan(p, now, { folder, tag: p.words[0].tags[0] }).queue.length, 1);
  assert.equal(plan(p, now, { folder, tag: 'missing' }).queue.length, 0);
  const single = library('AB');
  single.settings = settingsFor({ dailyLimit: 1 });
  assert.equal(plan(single, now).queue.length, 1);
  const done = reply(begin(single), 'Good');
  assert.equal(plan(done, now).queue.length, 0);
  assert.equal(budget(done, now + DAY).remaining, 1);
});
test('FSRS handles old intervals, real dates, retention, short due times and five distinct lapses', () => {
  let c = makeCard(old('test', 98, 30));
  assert.equal(c.legacy.source, 'SM-2');
  assert.ok(
    schedule(c, 'Good', now, { retention: 0.8 }).interval >
      schedule(c, 'Good', now, { retention: 0.95 }).interval,
  );
  let t = now;
  for (let n = 1; n <= 5; n++) {
    c = schedule(c, 'Again', t, {});
    c = schedule(c, 'Again', t + 1, {});
    assert.equal(c.lapses, n);
    assert.equal(isDue(c, t + 1), true);
    assert.equal(isDue({ ...c, pending: false }, t + 1), false);
    c = schedule(c, 'Good', t + 2, {});
    assert.ok(probability(c, c.due) < 1);
    t = c.due;
  }
  assert.equal(c.hard, true);
  for (let i = 0; i < 3; i++) c = schedule(c, 'Good', c.due, {});
  assert.equal(c.hard, false);
  assert.equal(c.lapses, 5);
  c = schedule(c, 'Again', c.due, {});
  assert.equal(c.recentLapses, 1);
  assert.equal(c.hard, false);
  assert.throws(() => schedule(c, 0, now, {}));
});
test('free practice and spelling errors leave recognition untouched, only consented errors are kept', () => {
  let p = begin(library('A'), { free: true, format: 'type' });
  const cards = p.cards;
  p = reply(p, 'Again', { method: 'auto', format: 'type', input: 'wrong' });
  assert.equal(p.events[0].error, undefined);
  assert.deepEqual(p.cards, cards);
  assert.equal(budget(p, now).charged.size, 0);
  p = reply(begin(p), 'Good');
  const recognition = p.cards[0];
  p.settings.saveErrors = true;
  p = reply(begin(p), 'Good', {
    method: 'auto',
    format: 'type',
    input: 'wrong',
    revealed: true,
    hinted: true,
  });
  assert.deepEqual(p.cards[0], recognition);
  assert.equal(p.events.at(-1).error, 'wrong');
  assert.equal(p.events.at(-1).grade, 'Again');
  assert.equal(wordStatus(p.cards), 'Đang học');
  assert.equal(performanceBySkill(p.events)[2].results[1].total, 2);
});
test('cloze boundaries, confirmed variants, malformed prompts, phrase dedupe, skill progression', () => {
  const w = {
    ...word('achieve'),
    answers: ['achieved'],
    viMeaning: 'đạt được',
    example: 'She achieved her goal.',
    collocations: ['make a decision'],
  };
  assert.equal(cloze(w).prompt, 'She ___ her goal.');
  for (const s of ['achievements', 'achieve and achieved', '___ achieve', 'achieve', ''])
    assert.equal(cloze(w, s), null);
  const q = question(w, makeCard(w), [], 'cloze', 'No match.');
  assert.equal(q.format, 'type');
  assert.ok(checkAnswer(q, w, '  ACHIEVED  '));
  assert.ok(
    checkAnswer(
      { format: 'type', answer: 'convert [something] into [something]' },
      { word: 'convert [something] into [something]' },
      'convert something into something',
    ),
  );
  assert.ok(
    checkAnswer(
      { format: 'type', answer: 'well-known' },
      { word: 'well-known' },
      'well known',
    ),
  );
  assert.equal(
    checkAnswer(
      { format: 'type', answer: 'convert [something] into [something]' },
      { word: 'convert [something] into [something]' },
      'convert something to something',
    ),
    false,
  );
  assert.deepEqual(
    spellingDiff('acheive', 'achieve').map((x) => x[1]),
    ['ei', 'ie'],
  );
  let p = migrate([w], now);
  p = savePhrase(p, w, 'make a decision', 'ra quyết định', '', now);
  assert.equal(savePhrase(p, w, ' Make  a DECISION ', '', '', now), p);
  assert.equal(currentQuestion(begin(p)).q.prompt, '___ a decision');
  assert.equal(report(p, now).states['Mới'], 1);
  const wins = [
    { sessionId: 'a', independent: true },
    { sessionId: 'b', independent: true },
  ];
  assert.equal(proficiency([wins[0], wins[0]]), 0);
  assert.equal(proficiency(wins), 1);
  assert.equal(proficiency([...wins, { independent: false }, { independent: false }]), 0);
});
test('retention counts 8/10, never corrected attempts or free practice', () => {
  const row = { gap: DAY * 7, first: true, mode: 'scheduled', independent: true };
  const events = Array.from({ length: 10 }, (_, n) => ({ ...row, cardId: n, independent: n < 8 }));
  events.push({ ...row, first: false }, { ...row, retry: true }, { ...row, mode: 'free' });
  assert.deepEqual(
    retention(events).map((r) => [r.correct, r.total]),
    [
      [0, 0],
      [8, 10],
      [0, 0],
    ],
  );
  assert.equal(calibrate(events).decay, undefined);
  const observed = Array.from({ length: 100 }, (_, n) => ({
    ...row,
    stability: 1,
    time: n,
    independent: n >= 80,
  }));
  const fit = calibrate(observed);
  assert.ok(fit.loss > fit.baseline);
  assert.equal(fit.decay, undefined);
});

test('undo restores a reported gap question and never changes another direction', () => {
  const p = begin(library('A'), { free: true, format: 'cloze' });
  const { q } = currentQuestion(p);
  assert.equal(q.format, 'cloze');
  const wrong = reply(p, 'Again', { method: 'auto', format: 'cloze', sentence: q.sentence });
  assert.equal(wrong.events.length, 1);
  const restored = undo(wrong);
  assert.deepEqual(restored, p);
  restored.words[0].rejected = [q.sentence];
  assert.equal(currentQuestion(restored).q.format, 'front');
});

test('pending session, review and single-word budgets survive a local midnight and exhausted quota', () => {
  const before = new Date(2026, 5, 8, 23, 59, 59).getTime();
  const after = before + 2000;
  let p = begin(library('AB'), {}, before);
  p.settings.reviewLimit = 0;
  p = proceed(reply(p, 'Again', {}, before));
  p = reply(p, 'Good', {}, after);
  assert.deepEqual([...budget(p, after).introduced], ['B']);
  assert.deepEqual([...budget(p, before).introduced], ['A']);
  assert.equal(p.session.queue[0].wordId, 'A');
  p = reply(p, 'Good', {}, after);
  assert.equal(p.events.at(-1).retry, true);
  assert.equal(p.events.at(-1).first, true);
  assert.equal(budget(p, after).reviewed.size, 1);
});

test('additional directions never repeat consecutively and a phrase affects only its card', () => {
  let p = library('ABC');
  p.cards.push(...p.words.map((w) => makeCard(w, 'vi', now)));
  const { queue, waiting } = plan(p, now);
  assert.equal(queue.length + waiting, 6);
  assert.ok(queue.every((item, i) => !i || item.wordId !== queue[i - 1].wordId));
  p = savePhrase(p, p.words[0], 'Make a decision', 'Quyết định', 'Make a decision today.', now);
  const cardId = p.cards.at(-1).cardId;
  const updated = reply(begin(p, { cardId }), 'Good', { format: 'phrase', method: 'auto' });
  assert.deepEqual(updated.cards.slice(0, -1), p.cards.slice(0, -1));
  assert.equal(updated.cards.at(-1).memory.reps, 1);
  assert.equal(report(updated, now).states['Mới'], 3);
});

test('sentence queue is capped, self assessment is distinct and undo does not change the FSRS schedule', () => {
  const p = library('AB');
  p.settings.maxSentenceWords = 1;
  const done = reply(reply(begin(p), 'Good'), 'Easy');
  assert.equal(done.session.sentences.length, 1);
  const rated = answer(
    done,
    {
      grade: 'Again',
      sessionId: 'session',
      attempt: 2,
      eventId: 'sentence',
      cardId: done.session.sentences[0].cardId,
      format: 'sentence',
      method: 'self',
    },
    now,
  );
  assert.deepEqual(rated.cards, done.cards);
  assert.equal(rated.events.at(-1).mode, 'skill');
  assert.equal(undo(rated).session.sentences.length, 1);
  assert.deepEqual(undo(rated).events, done.events);
});

test('practicing a weak skill outside the calendar does not consume a review', () => {
  const p = library('A');
  p.cards[0] = schedule(p.cards[0], 'Easy', now, {});
  p.events = [
    {
      cardId: p.cards[0].cardId,
      wordId: 'A',
      mode: 'skill',
      day: localDay(now - DAY),
      format: 'phrase',
      independent: false,
    },
  ];
  p.words[0].collocations = ['make a decision'];
  const started = begin(p);
  assert.equal(started.session.queue[0].group, 'extra');
  assert.equal(currentQuestion(started).q.format, 'phrase');
  const done = reply(started, 'Good', { format: 'phrase', method: 'auto' });
  assert.deepEqual(done.cards, p.cards);
  assert.equal(budget(done, now).reviewed.size, 0);
  assert.equal(plan(done, now).queue.length, 0);
});

test('invalid session data is rejected before replacement and duplicate confirmations have no effect', () => {
  const p = begin(library('AB'));
  assert.throws(() =>
    migrate({ ...p, session: { ...p.session, queue: [...p.session.queue, p.session.queue[0]] } }),
  );
  assert.equal(reply(p, 'Good', { attempt: 3 }), p);
  assert.equal(reply(p, 'Good', { cardId: 'unknown' }), p);
  assert.equal(reply(p, 'Good', { format: 'sentence' }), p);
  const old = reply(p, 'Good');
  assert.deepEqual(combine(library(''), snapshot(old)).settings, old.settings);
  const filtered = snapshot(old, [p.words[0]]);
  assert.equal(filtered.words.length, 1);
  assert.equal(migrate(filtered).session, null);
});
