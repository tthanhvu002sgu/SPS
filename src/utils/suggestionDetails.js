import { enrichSingleWord, fetchExampleSentence } from './enrichVocab.js';

// One queue per dialog. Clicking Add starts a queued word immediately or
// reuses its in-flight lookup, even if the dialog closes before it finishes.
export function createPreviewQueue(publish) {
  const pending = [];
  const jobs = new Map();
  let running = 0;
  let closed = false;

  function lookup(item) {
    if (!jobs.has(item.word)) {
      const update = (data, done = false) => {
        if (!closed) publish(item.word, data, done);
      };
      const job = enrichSingleWord(item, { fillCollocations: false, preferDictionaryIPA: true, onDetails: update })
        .catch(() => item)
        .then(data => {
          update(data, true);
          return data;
        });
      jobs.set(item.word, job);
    }
    return jobs.get(item.word);
  }

  function pump() {
    while (!closed && pending.length && running < 3) {
      const item = pending.shift();
      if (jobs.has(item.word)) continue;
      running++;
      lookup(item).finally(() => {
        running--;
        pump();
      });
    }
  }

  return {
    enqueue(items) {
      if (closed) return;
      pending.push(...items);
      pump();
    },
    lookup,
    close() {
      closed = true;
      pending.length = 0;
    },
  };
}

export async function completeSuggestion(preview) {
  const details = await preview;
  // Retry an untranslated English example without looking up the sentence again.
  const example = details.example && !details.example.endsWith(')')
    ? fetchExampleSentence(details.word, details.example)
    : null;
  const [result, translated] = await Promise.all([enrichSingleWord(details), example]);
  if (translated) result.example = translated;
  return result;
}
