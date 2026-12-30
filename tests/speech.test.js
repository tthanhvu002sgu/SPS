import test from 'node:test';
import assert from 'node:assert/strict';
import { speak } from '../src/utils/speech.js';

function createMockSynth(initialVoices = []) {
  let voices = initialVoices;
  const listeners = new Set();
  const spoken = [];
  let cancelCount = 0;

  return {
    getVoices() {
      return voices;
    },
    addEventListener(event, fn) {
      if (event === 'voiceschanged') listeners.add(fn);
    },
    removeEventListener(event, fn) {
      if (event === 'voiceschanged') listeners.delete(fn);
    },
    cancel() {
      cancelCount += 1;
    },
    speak(utterance) {
      spoken.push(utterance);
    },
    emitVoicesChanged(nextVoices) {
      voices = nextVoices;
      for (const fn of [...listeners]) fn();
    },
    get spoken() {
      return spoken;
    },
    get cancelCount() {
      return cancelCount;
    },
    get listenerCount() {
      return listeners.size;
    },
  };
}

class MockUtterance {
  constructor(text) {
    this.text = text;
    this.lang = '';
    this.rate = 1;
    this.voice = null;
  }
}

test('first speak waits for voiceschanged when getVoices() is initially empty and voiceURI is configured', async () => {
  const synth = createMockSynth([]);
  const preferred = { voiceURI: 'Google US English', name: 'Google US English' };

  const promise = speak('restriction', { voiceURI: preferred.voiceURI }, {
    synth,
    Utterance: MockUtterance,
    timeoutMs: 200,
  });

  // Simulate browser populating voices asynchronously shortly after first getVoices() call
  setTimeout(() => synth.emitVoicesChanged([preferred]), 15);
  await promise;

  assert.equal(synth.spoken.length, 1);
  assert.equal(synth.spoken[0].voice, preferred);
  assert.equal(synth.listenerCount, 0);
});

test('newer speak call supersedes an older pending call waiting for voiceschanged', async () => {
  const synth = createMockSynth([]);
  const preferred = { voiceURI: 'Google US English', name: 'Google US English' };

  const p1 = speak('first', { voiceURI: preferred.voiceURI }, {
    synth,
    Utterance: MockUtterance,
    timeoutMs: 200,
  });
  const p2 = speak('second', { voiceURI: preferred.voiceURI }, {
    synth,
    Utterance: MockUtterance,
    timeoutMs: 200,
  });

  setTimeout(() => synth.emitVoicesChanged([preferred]), 15);
  await Promise.all([p1, p2]);

  assert.equal(synth.spoken.length, 1);
  assert.equal(synth.spoken[0].text, 'second');
  assert.equal(synth.spoken[0].voice, preferred);
});

test('falls back cleanly after timeout if voices never load', async () => {
  const synth = createMockSynth([]);
  await speak('fallback', { voiceURI: 'Missing Voice' }, {
    synth,
    Utterance: MockUtterance,
    timeoutMs: 25,
  });

  assert.equal(synth.spoken.length, 1);
  assert.equal(synth.spoken[0].text, 'fallback');
  assert.equal(synth.spoken[0].voice, null);
  assert.equal(synth.listenerCount, 0);
});
