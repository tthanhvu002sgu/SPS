import test from 'node:test';
import assert from 'node:assert/strict';
import axios from 'axios';
import { createPreviewQueue, completeSuggestion } from '../src/utils/suggestionDetails.js';

test('previews share requests, close drops queued work, Add fills only missing fields', async t => {
  const requests = [];
  t.mock.method(axios, 'get', async url => {
    requests.push(url);
    if (url.includes('dictionaryapi')) {
      return { data: [{ phonetic: '/siː/', meanings: [{ definitions: [{ example: 'I see the sea.' }] }] }] };
    }
    if (url.includes('translate')) return { data: [[[url.includes('I%20') ? 'Tôi thấy biển.' : 'biển']]] };
    return { data: ['blue', 'deep', 'open', 'black'].map(word => ({ word })) };
  });
  const queue = createPreviewQueue(() => {});
  const items = ['sea', 'ocean', 'wave', 'shore', 'ship'].map(word => ({ word, meaning: 'definition' }));
  queue.enqueue(items);
  assert.equal(requests.filter(url => url.includes('dictionaryapi')).length, 3);
  const job = queue.lookup(items[0]);
  assert.equal(job, queue.lookup(items[0]));
  queue.close();
  const preview = await job;
  assert.equal(preview.viMeaning, 'biển');
  assert.equal(preview.phonetic, '/siː/');
  assert.equal(preview.example, 'I see the sea. (Tôi thấy biển.)');
  assert.ok(!requests.some(url => url.includes('datamuse')));
  const card = await completeSuggestion(job);
  assert.equal(card.collocations.length, 3);
  assert.equal(card.meaning, 'definition');
  assert.equal(requests.filter(url => url.includes('dictionaryapi')).length, 3);
});

test('missing example is retried on Add, without losing the existing definition or IPA', async t => {
  t.mock.method(axios, 'get', async url => {
    if (url.includes('tatoeba')) return { data: { data: [{ text: 'She radiates happiness.' }] } };
    if (url.includes('translate')) return { data: [[['Cô ấy tỏa ra niềm hạnh phúc.']]] };
    return { data: [] };
  });
  const result = await completeSuggestion(Promise.resolve({
    word: 'happiness', meaning: 'joy', viMeaning: 'hạnh phúc', phonetic: '/ˈhæpinəs/',
  }));
  assert.equal(result.example, 'She radiates happiness. (Cô ấy tỏa ra niềm hạnh phúc.)');
  assert.equal(result.meaning, 'joy');
  assert.equal(result.phonetic, '/ˈhæpinəs/');
});
