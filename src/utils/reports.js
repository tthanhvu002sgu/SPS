import { DAY, isDue, localDay, plusDays, statusNames, wordStatus, overdue } from './srs.js';
import { budget } from './session.js';
import { skills } from './exercises.js';

export function byWord(cards) {
  const map = new Map();
  for (const c of cards) {
    if (!map.has(c.wordId)) map.set(c.wordId, []);
    map.get(c.wordId).push(c);
  }
  return map;
}
export function retention(events) {
  const seen = new Set();
  const samples = events.filter((e) => {
    if (e.mode !== 'scheduled' || !e.first) return false;
    const key = JSON.stringify([e.day, e.cardId]);
    if (seen.has(key)) return false;
    seen.add(key);
    return !e.retry && e.gap != null;
  });
  return [
    [1, 1],
    [6, 8],
    [28, 32],
  ].map(([min, max]) => {
    const group = samples.filter((e) => Math.floor(e.gap / DAY) >= min && Math.floor(e.gap / DAY) <= max);
    return {
      label: (min === max ? min : min + '–' + max) + ' ngày',
      correct: group.filter((e) => e.independent).length,
      total: group.length,
    };
  });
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
    events,
    due: scheduled.filter((c) => isDue(c, now)).length,
  };
}
