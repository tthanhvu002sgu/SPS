const types = { n: 'Danh từ', v: 'Động từ', adj: 'Tính từ', adv: 'Trạng từ' };
const relations = { syn: 'Đồng nghĩa', ant: 'Trái nghĩa', trg: 'Cùng ngữ cảnh', gen: 'Loại cụ thể' };
const cache = new Map();

export const wordKey = (word) => word.trim().toLowerCase().replace(/[_\s]+/g, ' ');

function interleave(lists) {
  const result = [];
  for (let i = 0; lists.some(list => i < list.length); i++) {
    for (const list of lists) if (list[i]) result.push(list[i]);
  }
  return result;
}

async function lookup(term, code) {
  const params = new URLSearchParams({ ['rel_' + code]: term, md: 'dr', ipa: 1, max: 40 });
  const response = await fetch('https://api.datamuse.com/words?' + params, {
    signal: AbortSignal.timeout(7000),
  });
  if (!response.ok) throw new Error('Datamuse ' + response.status);
  const rows = await response.json();
  const target = ' ' + term + ' ';
  return rows.flatMap(row => {
    if (!row.word || !Array.isArray(row.defs) || row.defHeadword === term) return [];
    const definitions = row.defs.filter(d => typeof d === 'string' && d.trim() &&
      !/obsolete|alternative (form|spelling)|used other than figuratively/i.test(d));
    const match = definitions.find(d => (' ' + d.toLowerCase().replace(/[^a-z]+/g, ' ') + ' ').includes(target));
    const definition = match || definitions[0];
    if (!definition) return [];
    const [pos, gloss] = definition.split('\t');
    const ipa = row.tags?.find(tag => tag.startsWith('ipa_pron:'))?.slice(9).trim();
    return [{
      word: wordKey(row.word),
      wordType: types[pos] || '',
      phonetic: ipa ? `/${ipa}/` : '',
      meaning: (gloss || definition).trim(),
      relation: relations[code],
      source: term,
      priority: match ? 1 : 0,
    }];
  });
}

// WordNet synonyms, antonyms and hyponyms alongside corpus associations.
async function lookupGroup(term, codes) {
  const responses = await Promise.allSettled(codes.map(code => lookup(term, code)));
  const lists = responses.map(response => response.value || []);
  const results = interleave(lists);
  const failure = responses.find(r => r.status === 'rejected');
  if (!results.length && failure) throw failure.reason;

  // Different senses share a spelling. Prefer explicit gloss matches and
  // agreement across relations, keeping Datamuse order to break ties.
  const unique = new Map();
  for (const item of results) {
    const existing = unique.get(item.word);
    if (existing) existing.priority = Math.max(existing.priority, item.priority) + 1;
    else unique.set(item.word, item);
  }
  return [...unique.values()].sort((a, b) => b.priority - a.priority);
}

async function related(term) {
  const results = await lookupGroup(term, ['syn', 'trg', 'ant', 'gen']);
  if (term.includes(' ') && results.length < 10) {
    const parts = term.split(' ').filter(part => part.length > 2).slice(-2);
    const fallback = await Promise.allSettled(parts.map(part => lookupGroup(part, ['syn', 'trg'])));
    if (!results.length && fallback.length && fallback.every(r => r.status === 'rejected')) {
      throw fallback[0].reason;
    }
    results.push(...interleave(fallback.map(r => r.value || [])));
  }
  return results.map(item => ({ ...item, seed: term }));
}

// Share in-flight requests between React mounts and repeat visits to the same word.
function cachedRelated(term) {
  if (!cache.has(term)) {
    if (cache.size >= 40) cache.delete(cache.keys().next().value);
    cache.set(term, related(term).catch(error => {
      cache.delete(term);
      throw error;
    }));
  }
  return cache.get(term);
}

export function dailySeeds(words, day) {
  const seeds = [...new Set(words.map(w => wordKey(w.word)).filter(Boolean))];
  if (!seeds.length) return [];
  const offset = Math.floor(Date.parse(day) / 86400000) % seeds.length;
  return seeds.slice(offset).concat(seeds.slice(0, offset));
}

export function createFeed(words, seed, day, previous = []) {
  const seeds = seed ? [wordKey(seed)] : dailySeeds(words, day);
  const used = new Set(words.map(w => wordKey(w.word)));
  const recent = new Map(previous.map((word, i) => [word, i + 1]));
  const queue = [];
  const limit = seed ? 5 : 10;

  return async function nextPage() {
    // Bound the work per click, including for a library full of rare expressions.
    for (let batch = 0; batch < 3 && seeds.length && queue.length < limit; batch++) {
      const group = seeds.slice(0, 3);
      const responses = await Promise.allSettled(group.map(cachedRelated));
      if (responses.every(r => r.status === 'rejected')) {
        if (!queue.length) throw responses[0].reason;
        break;
      }
      seeds.splice(0, group.length);
      const candidates = interleave(responses.map(r => r.value || []));
      for (const item of candidates) {
        if (!item.word || used.has(item.word) || item.word === item.source) continue;
        used.add(item.word);
        queue.push(item);
      }
    }
    // Keep the relevance order within each group, preferring unseen words.
    queue.sort((a, b) => (recent.get(a.word) || 0) - (recent.get(b.word) || 0));
    const items = queue.splice(0, limit);
    return { items, more: !seed && Boolean(queue.length || seeds.length) };
  };
}
