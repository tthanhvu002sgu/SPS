import test from 'node:test';
import assert from 'node:assert/strict';
import { createFeed, dailySeeds } from '../src/utils/suggestions.js';

const entry = word => ({ word, defs: ['n\tA definition.'] });
const library = (...words) => words.map(word => ({ word }));
const day = '2026-12-22';

function mockDatamuse(t, getRows) {
  t.mock.method(globalThis, 'fetch', async url => {
    const params = new URL(url).searchParams;
    const [relation, term] = params.entries().next().value;
    const rows = getRows(relation, term);
    return { ok: true, json: async () => rows };
  });
}

test('one seed gives five unique new words and selects a matching definition', async t => {
  mockDatamuse(t, relation => {
    if (relation === 'rel_syn') return [
      entry(' sea '), entry('Ocean'), entry('blue_whale'), entry('wave'),
      { word: 'current', defs: ['adj\tPresent.', 'n\tMovement in the ocean.'] },
    ];
    if (relation === 'rel_trg') return ['Wave', 'shore', 'tide', 'surf', 'water'].map(entry);
    return [];
  });
  const next = createFeed(library('Ocean', 'SEA', 'blue   whale'), 'Ocean', day);
  const { items, more } = await next();
  assert.equal(more, false);
  assert.equal(new Set(items.map(i => i.word)).size, 5);
  assert.ok(items.every(i => !['ocean', 'sea', 'blue whale'].includes(i.word)));
  assert.equal(items.find(i => i.word === 'current').meaning, 'Movement in the ocean.');
});

test('daily pages rotate seeds, defer recent suggestions and never repeat', async t => {
  const words = library('pine', 'oak', 'PINE');
  assert.notDeepEqual(dailySeeds(words, day), dailySeeds(words, '2026-12-23'));
  mockDatamuse(t, (relation, term) => relation === 'rel_trg'
    ? Array.from({ length: 12 }, (_, i) => entry(term + i)) : []);
  const next = createFeed(words, null, day, ['oak0']);
  const pages = [await next(), await next(), await next()];
  assert.deepEqual(pages.map(p => p.items.length), [10, 10, 4]);
  assert.equal(new Set(pages.flatMap(p => p.items.map(i => i.word))).size, 24);
  assert.equal(new Set(pages[0].items.map(i => i.seed)).size, 2);
  assert.equal(pages[2].items.at(-1).word, 'oak0');
  assert.equal(pages[2].more, false);
});

test('retry keeps the failed seed, tolerates partial failure and sparse results', async t => {
  let offline = true;
  mockDatamuse(t, relation => {
    if (offline || relation !== 'rel_ant') throw new Error('offline');
    return [entry('cold')];
  });
  const next = createFeed(library('warm'), 'warm', day);
  await assert.rejects(next, /offline/);
  offline = false;
  const result = await next();
  assert.equal(result.items[0].relation, 'Trái nghĩa');
  assert.equal(result.more, false);
});

test('empty library requires no requests and missing phrases use their component words', async t => {
  mockDatamuse(t, (relation, term) => term === 'finance' && relation === 'rel_syn' ? [entry('funding')] : []);
  assert.deepEqual(await createFeed([], null, day)(), { items: [], more: false });
  assert.equal(fetch.mock.callCount(), 0);
  const phrase = 'personal finance';
  const { items } = await createFeed(library(phrase), phrase, day)();
  assert.equal(items[0].source, 'finance');
  assert.equal(items[0].seed, phrase);
});

test('collocations are mixed into suggestions with proper word order and stopword filtering', async t => {
  mockDatamuse(t, relation => {
    if (relation === 'rel_syn') return [entry('shower'), entry('drizzle'), entry('downpour')];
    if (relation === 'rel_jjb') return [{ word: 'heavy' }, { word: 'the' }, { word: 'acid' }];
    if (relation === 'rel_jja') return [{ word: 'forest' }];
    return [];
  });
  const { items } = await createFeed(library('rain'), 'rain', day)();
  assert.equal(items.length, 5);
  const collocations = items.filter(i => i.relation === 'Collocation');
  assert.ok(collocations.length >= 2);
  assert.ok(collocations.some(i => i.word === 'rain forest' && i.wordType === 'Cụm từ'));
  assert.ok(collocations.some(i => i.word === 'heavy rain' && i.wordType === 'Cụm từ'));
  assert.ok(collocations.every(i => i.word !== 'the rain'));
});
