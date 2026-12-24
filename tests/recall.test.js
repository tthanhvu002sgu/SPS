import test from 'node:test';
import assert from 'node:assert/strict';
import axios from 'axios';
import { migrate, snapshot, combine } from '../src/utils/profile.js';
import {
  answer,
  budget,
  currentQuestion,
  start,
  undo,
  plan,
  closeSession,
} from '../src/utils/session.js';
import { contextChoices, question } from '../src/utils/exercises.js';
import { weeklyPlan } from '../src/utils/weekly.js';
import { DAY, localDay, plusDays } from '../src/utils/srs.js';
import { memoryReport, report, retention } from '../src/utils/reports.js';
import { addContexts, fetchContexts } from '../src/utils/enrichVocab.js';

const now = new Date(2026, 10, 20, 12).getTime();
function word(name, days = 7) {
  return {
    id: name,
    word: name,
    viMeaning: 'nghĩa',
    tags: ['study'],
    example: 'We chose ' + name + '. (Bản dịch)',
    contexts: ['We chose ' + name + '!', 'I use ' + name + ' at work.', 'You need ' + name + ' today.'],
    lastReviewed: now - days * DAY,
    interval: 9,
    nextReviewDate: now + DAY,
    repetition: 3,
    efactor: 2.5,
  };
}
const begin = (p, queue = weeklyPlan(p, now).queue) => ({
  ...p,
  session: start(queue, 'run', p.settings),
});
function send(p, input, extra = {}, time = now) {
  const { q, item } = currentQuestion(p);
  return answer(
    p,
    {
      sessionId: 'run',
      eventId: 'evt-' + p.events.length,
      cardId: item.cardId,
      attempt: p.session.attempts,
      method: 'self',
      grade: 'Good',
      format: q.format,
      input,
      contextKey: q.contextKey,
      novel: q.novel,
      ...extra,
    },
    time,
  );
}

test('weekly sampling uses every exposure, distinct words, scoped filters and a 15-word cap', () => {
  const p = migrate(
    [
      word('recent', 0.9),
      word('month', 31),
      word('day', 1),
      word('week'),
      ...Array.from({ length: 20 }, (_, i) => word('extra' + i, 10)),
    ],
    now,
  );
  const { queue } = weeklyPlan(p, now);
  assert.equal(queue.length, 15);
  assert.equal(new Set(queue.map((i) => i.wordId)).size, 15);
  assert.deepEqual(
    queue.slice(0, 3).map((i) => i.wordId),
    ['month', 'week', 'day'],
  );
  assert.ok(!queue.some((i) => i.wordId === 'recent'));
  assert.equal(weeklyPlan(p, now, { tag: 'other' }).queue.length, 0);
  const scoped = { folder: { wordIds: ['week'] } };
  assert.equal(weeklyPlan(p, now, scoped).queue.length, 1);
  p.events.push({ wordId: 'week', mode: 'free', time: now - 1 });
  assert.equal(weeklyPlan(p, now, scoped).queue.length, 0);
});

test('blind test grades once, hides feedback and has no FSRS, retry, budget or undo side effects', () => {
  let p = begin(migrate([word('blue', 30), word('pink', 7)], now));
  const before = p.cards,
    limits = budget(p, now),
    preview = plan(p, now).queue;
  assert.equal(currentQuestion(p).q.prompt, 'I use ___ at work.');
  assert.equal(send(p, 'blue', { hinted: true }), p);
  assert.equal(send(p, 'blue', { revealed: true }), p);
  p = send(p, 'wrong');
  assert.equal(p.events[0].correct, false);
  assert.equal(p.events[0].error, undefined);
  assert.equal(p.events[0].method, 'auto');
  assert.equal(p.session.feedback, null);
  assert.equal(p.session.undo, null);
  assert.equal(undo(p), p);
  assert.equal(p.session.queue.length, 1);
  p = migrate(JSON.parse(JSON.stringify(snapshot(p))));
  assert.equal(currentQuestion(p).word.id, 'pink');
  p = send(p, ' PINK ', { grade: 'Again' });
  assert.equal(p.events[1].independent, true);
  assert.deepEqual(p.cards, before);
  assert.equal(p.session.queue.length + p.session.sentences.length, 0);
  assert.deepEqual(budget(p, now), limits);
  assert.deepEqual(plan(p, now).queue, preview);
  assert.equal(weeklyPlan(p, now).next, plusDays(now, 7));
  const next = weeklyPlan(p, plusDays(now, 7));
  assert.equal(next.queue.length, 2);
  assert.equal(next.queue[0].question.prompt, 'You need ___ today.');
  const stats = report(p, now);
  assert.deepEqual(stats.memory.tests, { correct: 1, total: 2 });
  assert.deepEqual(
    stats.memory.delayed.map((r) => [r.correct, r.total]),
    [
      [0, 0],
      [1, 1],
      [0, 1],
    ],
  );
  assert.equal(stats.memory.recall.total, 0);
  assert.equal(stats.memory.transfer.total, 0);
  assert.equal(stats.retention[2].total, 0);
  assert.equal(report(p, now, [p.words[0]]).memory.tests.correct, 0);
  assert.equal(combine(migrate([], now), snapshot(p), 'replace').events.length, 2);
});

test('weekly tests exclude visible examples, saved AI material, duplicates, rejected and abandoned prompts', () => {
  const w = word('book');
  w.contexts.push('No match.', 'A book with a book.', 'Never book tickets again.');
  w.rejected = ['Never book tickets again.'];
  const p = migrate([w], now);
  p.materials.push({
    id: 'story',
    tool: 'context',
    data: { word: 'book' },
    result: { sentence: w.contexts[1] },
  });
  const { queue } = weeklyPlan(p, now);
  assert.equal(queue[0].question.sentence, w.contexts[2]);
  const closed = closeSession(begin(p, queue));
  assert.equal(closed.events.length, 0);
  assert.equal(weeklyPlan(migrate(snapshot(closed)), now).queue.length, 0);
  assert.equal(weeklyPlan(closed, now).missing.length, 1);
  const bad = begin(p, queue);
  delete bad.session.queue[0].question;
  assert.throws(() => migrate(snapshot(bad)));
});

test('practice rotates even across free sessions, uses the least recent prompt, and falls back safely', () => {
  const p = migrate([word('blue')], now);
  const w = p.words[0],
    c = p.cards[0],
    events = [];
  for (const [i, sentence] of [w.example, w.contexts[1], w.contexts[2], w.example].entries()) {
    const q = question(w, c, events, 'cloze');
    assert.equal(q.sentence, sentence);
    assert.equal(q.novel, i === 1 || i === 2);
    events.push({ mode: 'free', time: now + i, wordId: w.id, contextKey: q.contextKey });
  }
  const none = { ...w, contexts: [], example: '' };
  assert.equal(question(none, c, events, 'cloze').format, 'type');
  assert.equal(question({ ...none, viMeaning: 'blue' }, c, events, 'reverse').format, 'front');
  assert.equal(contextChoices(w, events).filter((g) => g.novel).length, 0);
});

test('unassisted success, recognition and hinted practice stay distinct through reload and undo', () => {
  const p = migrate([word('blue')], now);
  const queue = plan(p, now, { free: true, format: 'reverse' }).queue;
  const start = begin(p, queue);
  const miss = send(start, '', { recognized: true, confidence: 0.9, responseMs: 5000 });
  assert.equal(miss.events[0].grade, 'Again');
  assert.equal(miss.events[0].reason, 'Chỉ thấy quen');
  assert.equal(miss.session.queue[0].retry, true);
  assert.deepEqual(undo(miss), start);
  const hinted = begin(p, queue);
  hinted.session.recall = { hint: true, flip: true };
  const assisted = send(migrate(snapshot(hinted)), 'blue', { confidence: 0.9, hintAvailable: true });
  assert.equal(assisted.events[0].independent, false);
  assert.equal(assisted.events[0].correct, true);
  assert.equal(assisted.events[0].confidence, undefined);
  assert.equal(assisted.session.recall, null);
  assert.equal(undo(assisted).session.recall.hint, true);
  const hit = send(start, 'blue', { responseMs: 12000, confidence: 0.6, hintAvailable: true });
  assert.equal(hit.events[0].responseMs, 12000);
  assert.equal(hit.events[0].independent, true);
  assert.equal(hit.events[0].exposureGap, 7 * DAY);
  assert.equal(weeklyPlan(hit, now).queue.length, 0);
});

test('dashboard separates retries, free practice, recognition, tests, time and observed confidence', () => {
  const e = {
    day: localDay(now),
    wordId: 'sea',
    cardId: 'sea',
    mode: 'free',
    format: 'cloze',
    hintAvailable: true,
    novel: true,
    independent: true,
    correct: true,
  };
  const rows = [
    { ...e, format: 'front', responseMs: 30000, confidence: 0.9 },
    { ...e, usedHint: true, independent: false, responseMs: 30000 },
    { ...e, retry: true },
    { ...e, mode: 'test', hintAvailable: false, exposureGap: 7 * DAY, responseMs: 60000 },
    { ...e, independent: false, correct: false, confidence: 0.9, error: 'see' },
    { ...e, format: 'type', independent: false, correct: false, confidence: 0.3, error: 'see' },
  ];
  const m = memoryReport(rows, now, [word('sea'), word('see')]);
  assert.deepEqual(m.recall, { total: 3, correct: 0 });
  assert.deepEqual(m.assistedPractice, { total: 3, correct: 1 });
  assert.deepEqual(m.hints, { total: 4, correct: 1 });
  assert.deepEqual(m.transfer, { total: 2, correct: 0 });
  assert.deepEqual(m.efficiency, { total: 1, correct: 1, minutes: 1 });
  assert.equal(m.trend[3].correct, 1);
  assert.equal(m.confidence.total, 3);
  assert.equal(m.confidence.correct, 1);
  assert.equal(Math.round(m.confidence.prediction * 100), 70);
  assert.equal(m.passive, 1);
  assert.deepEqual(m.pairs, [['sea ↔ see', 2]]);
  assert.equal(
    retention([{ ...e, mode: 'scheduled', first: true, gap: 7 * DAY, exposureGap: 1 }])[1].total,
    0,
  );
});

test('extra context collection filters duplicates and retains the original source', async (t) => {
  t.mock.method(axios, 'get', async (url) => {
    assert.match(url, /word_count=5-16/);
    return {
      data: {
        data: [
          { text: 'I use blue at work.' },
          { text: 'They painted the room blue.', id: 42, owner: 'owner', license: 'CC BY' },
          { text: 'They painted the room blue!' },
          { text: 'Blue blue blue.' },
          { text: 'I like this blue car.', is_unapproved: true },
        ],
      },
    };
  });
  const w = word('blue');
  const updated = addContexts(w, await fetchContexts(w));
  assert.equal(updated.contexts.length, w.contexts.length + 1);
  assert.equal(updated.contextSources['They painted the room blue.'].id, 42);
});

test('context lookup requests a different sample only after exhausting existing results', async (t) => {
  const sorts = [];
  t.mock.method(axios, 'get', async (url) => {
    const sort = new URL(url).searchParams.get('sort');
    sorts.push(sort);
    const text = sort === 'random' ? 'The sky was blue yesterday.' : 'I use blue at work.';
    return { data: { data: [{ text }] } };
  });
  const w = word('blue');
  const rows = await fetchContexts(w);
  assert.deepEqual(sorts, ['relevance', 'random']);
  assert.equal(addContexts(w, rows).contexts.at(-1), 'The sky was blue yesterday.');
});
