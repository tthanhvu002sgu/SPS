import { normalize } from './profile.js';

export const skills = {
  recognition: 'Nhận diện',
  recall: 'Gợi nhớ',
  spelling: 'Chính tả',
  usage: 'Dùng trong câu',
  phrases: 'Cụm từ',
};
export const formats = {
  front: 'Flashcard Anh → Việt',
  reverse: 'Flashcard Việt → Anh',
  type: 'Gõ từ',
  cloze: 'Điền từ',
  phrase: 'Cụm từ',
  sentence: 'Đặt câu',
};
export const skillFor = {
  front: 'recognition',
  reverse: 'recall',
  type: 'spelling',
  cloze: 'usage',
  sentence: 'usage',
  phrase: 'phrases',
};

export function occurrences(sentence, words) {
  const patterns = [...new Set(words.filter(Boolean).map(normalize))]
    .sort((a, b) => b.length - a.length)
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replaceAll(' ', '\\s+'));
  if (!patterns.length) return [];
  const pattern = new RegExp(
    '(?<![\\p{L}\\p{N}_])(?:' + patterns.join('|') + ')(?![\\p{L}\\p{N}_])',
    'giu',
  );
  return [...sentence.matchAll(pattern)];
}
export function cloze(word, sentence = word.example) {
  if (!sentence || sentence.includes('___') || word.rejected?.includes(sentence)) return null;
  const english = sentence.replace(/\s+\([^()]*\)\s*$/, '');
  const matches = occurrences(english, [word.word, ...(word.answers || [])]);
  if (matches.length !== 1) return null;
  const [{ 0: answer, index }] = matches;
  const prompt = english.slice(0, index) + '___' + english.slice(index + answer.length);
  if (!/\p{L}/u.test(prompt) || /\b(?:or|hoặc)\b\s*___|___\s*(?:\/|\bor\b)/iu.test(prompt)) return null;
  return { prompt, answer, sentence };
}
export function spellingDiff(input, answer) {
  const a = normalize(input),
    b = normalize(answer);
  let start = 0,
    end = 0;
  while (start < Math.min(a.length, b.length) && a[start] === b[start]) start++;
  while (end < Math.min(a.length, b.length) - start && a.at(-1 - end) === b.at(-1 - end)) end++;
  return [a, b].map((s) => [
    s.slice(0, start),
    s.slice(start, s.length - end) || '·',
    s.slice(s.length - end),
  ]);
}
export function proficiency(events) {
  let level = 0,
    losses = 0;
  const wins = new Set();
  for (const e of events) {
    if (e.independent) {
      losses = 0;
      wins.add(e.sessionId);
      if (wins.size >= 2) {
        level = Math.min(3, level + 1);
        wins.clear();
      }
    } else if (e.correct) {
      losses = 0;
    } else {
      wins.clear();
      if (++losses >= 2) {
        level = Math.max(0, level - 1);
        losses = 0;
      }
    }
  }
  return level;
}
export function question(word, card, events, requested, sentence) {
  const history = events.filter((e) => e.wordId === word.id && e.mode !== 'free');
  const level = proficiency(
    history.filter((e) => e.direction === card.direction && e.format !== 'sentence'),
  );
  const phrase = card.phrase || word.collocations?.find((p) => normalize(p).includes(' '));
  const meaning = word.viMeaning || word.meaning || '';
  const base = { format: 'front', prompt: word.word, answer: meaning, level };
  const reverse = { ...base, format: 'reverse', prompt: meaning, answer: word.word };
  const format =
    requested ||
    (card.phrase ? 'phrase' : card.direction === 'en' ? 'front' : level >= 1 ? 'cloze' : 'type');
  if (format === 'front') return base;
  if (format === 'reverse') return meaning ? reverse : base;
  if (format === 'phrase' && phrase) {
    const [answer, ...tail] = phrase.trim().split(/\s+/);
    if (tail.length) return { ...base, format, prompt: '___ ' + tail.join(' '), answer, phrase };
  }
  if (format === 'cloze') {
    const gap = cloze(word, sentence);
    if (gap) return { ...base, ...gap, format };
  }
  if (!meaning || occurrences(meaning, [word.word, ...(word.answers || [])]).length)
    return card.direction === 'vi' && meaning ? reverse : base;
  return { ...reverse, format: 'type' };
}
export function checkAnswer(q, word, input) {
  return [q.answer, ...(q.format === 'type' ? word.answers || [] : [])].some(
    (x) => normalize(x) === normalize(input),
  );
}
