import { DAY, plusDays } from './srs.js';
import { matches } from './session.js';
import { contextChoices, occurrences } from './exercises.js';
import { normalize } from './profile.js';

export const testSize = 15;

function priority(days) {
  if (days >= 28 && days <= 32) return 0;
  if (days >= 6 && days <= 8) return 1;
  if (days === 1) return 2;
  return 3;
}

// Sample distinct words, including free practice, other directions and prior tests
// in the delay. FSRS card.last is deliberately left untouched by these tests.
export function weeklyPlan(p, now, { folder, tag } = {}) {
  const history = new Map(),
    roots = new Map(),
    last = new Map();
  let next = 0;
  for (const c of p.cards) {
    if (c.direction === 'en') roots.set(c.wordId, c);
    if (c.last != null) last.set(c.wordId, Math.max(last.get(c.wordId) || 0, c.last));
  }
  for (const e of p.events) {
    if (e.mode === 'test' && e.testEnd) next = Math.max(next, plusDays(e.time, 7));
    if (!history.has(e.wordId)) history.set(e.wordId, []);
    history.get(e.wordId).push(e);
    last.set(e.wordId, Math.max(last.get(e.wordId) || 0, e.time));
  }
  const queue = [],
    missing = [];
  if (next > now) return { queue, missing, next };
  const candidates = p.words
    .filter((w) => matches(w, folder, tag) && now - last.get(w.id) >= DAY)
    .map((w) => ({ w, rank: priority(Math.floor((now - last.get(w.id)) / DAY)) }))
    .sort((a, b) => a.rank - b.rank || last.get(a.w.id) - last.get(b.w.id));
  const targets = [];
  for (const { w } of candidates) {
    if (!w.contexts?.length) {
      missing.push(w);
      continue;
    }
    const names = [w.word, ...(w.answers || [])];
    if (
      names.some((n) => targets.includes(normalize(n))) ||
      queue.some((i) => occurrences(i.question.prompt, names).length)
    )
      continue;
    const fresh = contextChoices(w, history.get(w.id) || [], p.materials).filter((g) => g.novel);
    if (!fresh.length) {
      missing.push(w);
      continue;
    }
    const gap = fresh.find((g) => !occurrences(g.prompt, targets).length);
    if (!gap) continue;
    targets.push(...names.map(normalize));
    queue.push({
      wordId: w.id,
      cardId: roots.get(w.id).cardId,
      mode: 'test',
      question: { ...gap, format: 'cloze' },
    });
    if (queue.length === testSize) break;
  }
  missing.sort((a, b) => (a.contextLookup || 0) - (b.contextLookup || 0));
  return { queue, missing: missing.slice(0, testSize - queue.length), eligible: candidates.length };
}
