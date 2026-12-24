import { DAY, isDue, localDay, plusDays, statusNames, wordStatus, overdue } from './srs.js';
import { budget } from './session.js';
import { skills } from './exercises.js';
import { normalize } from './profile.js';

export function byWord(cards) {
  const map = new Map();
  for (const c of cards) {
    if (!map.has(c.wordId)) map.set(c.wordId, []);
    map.get(c.wordId).push(c);
  }
  return map;
}
export function retention(events, mode = 'scheduled') {
  const seen = new Set();
  const samples = events.filter((e) => {
    if (e.mode !== mode || (mode === 'scheduled' && !e.first)) return false;
    const key = JSON.stringify([e.day, e.cardId]);
    if (seen.has(key)) return false;
    seen.add(key);
    return !e.retry && (e.exposureGap ?? e.gap) != null;
  });
  return [
    [1, 1],
    [6, 8],
    [28, 32],
  ].map(([min, max]) => {
    const group = samples.filter((e) => {
      const days = Math.floor((e.exposureGap ?? e.gap) / DAY);
      return days >= min && days <= max;
    });
    return {
      label: (min === max ? min : min + '–' + max) + ' ngày',
      correct: group.filter((e) => e.independent).length,
      total: group.length,
    };
  });
}

const count = (rows, predicate = (e) => e.independent) => ({
  correct: rows.filter(predicate).length,
  total: rows.length,
});

// One observation per word: use the most recent week-delay outcome and
// only timed practice preceding that outcome. Never count test time as study.
function efficiency(events) {
  const elapsed = new Map(),
    samples = new Map();
  for (const e of events) {
    const ms = elapsed.get(e.wordId) || 0;
    if (
      !e.retry &&
      e.exposureGap >= 6 * DAY &&
      e.exposureGap < 9 * DAY &&
      ms &&
      ['reverse', 'type', 'cloze'].includes(e.format)
    ) {
      samples.set(e.wordId, { ms, independent: e.independent });
    }
    if (e.mode !== 'test' && Number.isFinite(e.responseMs) && e.responseMs > 0)
      elapsed.set(e.wordId, ms + e.responseMs);
  }
  const rows = [...samples.values()];
  const minutes = rows.reduce((sum, r) => sum + r.ms, 0) / 60000;
  return { ...count(rows), minutes };
}

export function memoryReport(events, now, words = []) {
  const attempts = events.filter((e) => !e.retry && e.format !== 'sentence');
  const practice = attempts.filter((e) => e.mode !== 'test');
  const recall = practice.filter((e) => ['reverse', 'type', 'cloze', 'phrase'].includes(e.format));
  const scored = practice.filter((e) => Number.isFinite(e.confidence));
  const hints = practice.filter((e) => e.hintAvailable);
  const usedHint = (e) => e.usedHint;
  const trend = [3, 2, 1, 0].map((i) => {
    const from = localDay(plusDays(now, -7 * i - 6)),
      to = localDay(plusDays(now, -7 * i));
    return {
      from,
      to,
      ...count(
        hints.filter((e) => e.day >= from && e.day <= to),
        usedHint,
      ),
    };
  });
  const tests = attempts.filter((e) => e.mode === 'test');
  const weak = new Map();
  const recognized = new Set(),
    usageMiss = new Set(),
    byName = new Map(),
    confusion = new Map();
  for (const word of words) byName.set(normalize(word.word), word.word);
  const byId = new Map(words.map((w) => [w.id, w.word]));
  for (const e of events) {
    if (e.retry) continue;
    if (e.format === 'front') {
      if (e.independent) recognized.add(e.wordId);
      else recognized.delete(e.wordId);
    }
    if (['cloze', 'sentence'].includes(e.format)) {
      if (e.independent) usageMiss.delete(e.wordId);
      else usageMiss.add(e.wordId);
    }
    if (!e.correct && e.error && ['reverse', 'type', 'cloze'].includes(e.format)) {
      const other = byName.get(normalize(e.error)),
        target = byId.get(e.wordId);
      if (!other || !target || other === target) continue;
      const key = [target, other].sort().join(' ↔ ');
      confusion.set(key, (confusion.get(key) || 0) + 1);
    }
  }
  for (const e of attempts) {
    if (e.independent && e.format !== 'front') weak.delete(e.wordId);
    else if (!e.independent)
      weak.set(
        e.wordId,
        e.confidence >= 0.9
          ? 'Rất chắc nhưng sai'
          : e.recognized
            ? 'Chỉ thấy quen'
            : usedHint(e)
              ? 'Cần gợi ý'
              : 'Chưa nhớ',
      );
  }
  let passive = 0;
  for (const id of usageMiss) {
    if (!recognized.has(id)) continue;
    passive++;
    if (!weak.has(id)) weak.set(id, 'Cần luyện trong câu');
  }
  return {
    passive,
    pairs: [...confusion].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]),
    overconfident: [...weak.values()].filter((reason) => reason === 'Rất chắc nhưng sai').length,
    recall: count(recall),
    assistedPractice: count(recall, (e) => e.correct),
    hints: count(hints, usedHint),
    trend,
    confidence: {
      ...count(scored),
      prediction: scored.length
        ? scored.reduce((total, e) => total + e.confidence, 0) / scored.length
        : null,
    },
    transfer: count(practice.filter((e) => e.format === 'cloze' && e.novel)),
    tests: count(tests),
    delayed: retention(tests, 'test'),
    efficiency: efficiency(events),
    weak,
  };
}
export function performanceBySkill(events) {
  return Object.entries(skills).map(([key, label]) => {
    const samples = events.filter((e) => e.skill === key);
    return {
      label,
      results: ['self', 'auto'].map((method) => {
        const rows = samples.filter((e) => e.method === method);
        return { correct: rows.filter((e) => e.correct).length, total: rows.length };
      }),
    };
  });
}
export function report(p, now, visible = p.words) {
  const cards = byWord(p.cards);
  const states = Object.fromEntries(statusNames.map((k) => [k, 0]));
  const hard = [],
    firstMature = new Map();
  const ids = new Set(visible.map((w) => w.id));
  const events = p.events.filter((e) => ids.has(e.wordId));
  const limits = budget(p, now);
  for (const w of visible) {
    const list = cards.get(w.id);
    states[wordStatus(list)]++;
    if (list.some((c) => c.hard)) hard.push(w);
  }
  for (const e of events) if (e.mature && !firstMature.has(e.wordId)) firstMature.set(e.wordId, e.day);
  const month = localDay(now).slice(0, 7);
  const mature = [...firstMature.values()].filter((day) => day.startsWith(month)).length;
  const scheduled = p.cards.filter((c) => ids.has(c.wordId) && (c.state !== 0 || c.direction !== 'en'));
  const debt = scheduled.filter((c) => overdue(c, now)).length;
  const forecast = Array.from({ length: 7 }, (_, i) => {
    const day = localDay(plusDays(now, i));
    const due = scheduled.filter(
      (c) => !overdue(c, now) && (c.pending ? i === 0 : (c.dueDay || localDay(c.due)) === day),
    ).length;
    const limit = i ? p.settings.reviewLimit : limits.remaining;
    return { day, due, limit, overflow: Math.max(0, due + (i ? 0 : debt) - limit) };
  });
  return {
    states,
    hard,
    mature,
    forecast,
    debt,
    retention: retention(events),
    memory: memoryReport(events, now, visible),
    events,
    due: scheduled.filter((c) => isDue(c, now)).length,
  };
}
