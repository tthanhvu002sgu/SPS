import { createEmptyCard, default_w, fsrs, Rating, State } from 'ts-fsrs';

export const DAY = 86400000;
export function localDay(time) {
  const d = new Date(time);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}
export function plusDays(time, count) {
  const d = new Date(time);
  return d.setDate(d.getDate() + count);
}
export const getInitialSRSData = () => ({ nextReviewDate: Date.now() });
export const statusNames = ['Học lại', 'Mới', 'Đang học', 'Đang ôn', 'Nhớ lâu'];
export const directions = { en: 'Anh → Việt', vi: 'Việt → Anh', phrase: 'Cụm từ' };
export const algorithm = 'ts-fsrs@6.0.1';

function timestamp(value) {
  // A date-only export represents local midnight, not midnight UTC.
  return new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? value + 'T00:00:00' : value).getTime();
}
export function makeCard(word, direction = 'en', now = Date.now(), phrase = '') {
  const old = direction === 'en' && !!(word.lastReviewed || word.repetition);
  const due = direction === 'en' && word.nextReviewDate ? timestamp(word.nextReviewDate) : now;
  return {
    cardId: JSON.stringify([word.id, direction, phrase]),
    wordId: word.id,
    direction,
    phrase,
    type: phrase ? 'phrase' : 'word',
    due,
    dueDay: localDay(due),
    lapses: 0,
    interval: old ? Number(word.interval) || 1 : 0,
    last: old && word.lastReviewed ? timestamp(word.lastReviewed) : null,
    state: old ? (word.repetition ? State.Review : State.Learning) : State.New,
    ...(old && {
      legacy: {
        repetition: word.repetition,
        efactor: word.efactor,
        interval: word.interval,
        source: 'SM-2',
      },
    }),
  };
}
export function status(c) {
  if (c.state === State.Relearning) return statusNames[0];
  if (c.state === State.Review) return statusNames[c.interval >= 21 ? 4 : 3];
  return statusNames[c.state === State.New ? 1 : 2];
}
export function wordStatus(cards) {
  return statusNames[
    Math.min(...cards.filter((c) => c.type === 'word').map((c) => statusNames.indexOf(status(c))))
  ];
}
export function isDue(c, now) {
  return !!c.pending || (c.dueDay ? c.dueDay <= localDay(now) : c.due <= now);
}
export const overdue = (c, now) => c.state !== State.New && (c.dueDay || localDay(c.due)) < localDay(now);

const engines = new Map();
function engine(retention = 0.9, decay = default_w[20]) {
  const key = retention + '/' + decay;
  if (!engines.has(key))
    engines.set(
      key,
      fsrs({
        request_retention: retention,
        w: [...default_w.slice(0, 20), decay],
        enable_fuzz: false,
        learning_steps: ['1m'],
        relearning_steps: ['1m'],
      }),
    );
  return engines.get(key);
}
export function probability(c, now, decay) {
  if (!c.memory) return null;
  return engine(0.9, decay).retrievability(c.memory, new Date(now));
}
export function schedule(c, grade, now, settings, decay) {
  const rating = { Again: Rating.Again, Good: Rating.Good, Easy: Rating.Easy }[grade];
  if (!rating) throw Error('Mức đánh giá không hợp lệ');
  // The old interval is a stability prior, never a synthetic observation.
  const seed = createEmptyCard(new Date(now));
  if (!c.memory && c.legacy && c.last && c.state === State.Review) {
    Object.assign(seed, {
      state: State.Review,
      last_review: new Date(Math.min(now, c.last)),
      due: new Date(c.due),
      stability: Math.min(36500, Math.max(1, c.interval)),
      difficulty: 5,
      reps: c.legacy.repetition,
      scheduled_days: c.interval,
    });
  }
  const { card } = engine(settings.retention, decay).next(c.memory || seed, new Date(now), rating);
  const interval = card.scheduled_days;
  const due = interval ? plusDays(now, interval) : card.due.getTime();
  const next = {
    ...c,
    memory: { ...card, due, last_review: now },
    last: now,
    due,
    interval,
    dueDay: interval ? localDay(due) : null,
    state: card.state,
    pending: grade === 'Again',
  };
  if (c.state === State.Review && !c.pending) {
    if (next.pending) {
      next.lapses++;
      next.recentLapses = (c.recentLapses || 0) + 1;
      next.hard = next.recentLapses >= 5;
      next.successes = 0;
    } else if (c.hard) {
      next.successes = (c.successes || 0) + 1;
      if (next.successes >= 3) {
        next.hard = false;
        next.recentLapses = 0;
      }
    }
  }
  return next;
}

// Fit just the FSRS-6 decay weight on observed pre-review stability.
// Require improvement in Brier score on a chronological holdout.
export function calibrate(events) {
  const rows = events.filter(
    (e) => e.stability > 0 && e.gap >= DAY && e.first && e.mode === 'scheduled' && !e.retry,
  );
  if (rows.length < 100) return { samples: rows.length };
  const cut = Math.floor(rows.length * 0.8);
  function score(data, decay) {
    const model = engine(0.9, decay).model;
    return (
      data.reduce(
        (sum, e) =>
          sum +
          (model.forgettingCurve({ stability: e.stability }, Math.floor(e.gap / DAY)) -
            Number(e.independent)) **
            2,
        0,
      ) / data.length
    );
  }
  const train = rows.slice(0, cut),
    test = rows.slice(cut);
  const base = default_w[20];
  const candidate = [0.11, 0.13, 0.18, 0.21, 0.25].reduce(
    (best, d) => (score(train, d) < score(train, best) ? d : best),
    base,
  );
  const baseline = score(test, base),
    loss = score(test, candidate);
  return { samples: rows.length, baseline, loss, decay: loss + 0.001 < baseline ? candidate : undefined };
}
