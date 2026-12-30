let speakSeq = 0;

if (typeof window !== 'undefined' && window.speechSynthesis) {
  // Pre-warm voice list on module load so voices are ready before first click.
  window.speechSynthesis.getVoices();
}

function waitForVoices(synth, timeoutMs = 400) {
  const existing = synth.getVoices();
  if (existing.length > 0) return Promise.resolve(existing);

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (typeof synth.removeEventListener === 'function') {
        synth.removeEventListener('voiceschanged', onVoicesChanged);
      }
      resolve(synth.getVoices());
    };
    const onVoicesChanged = () => {
      if (synth.getVoices().length > 0) finish();
    };
    const timer = setTimeout(finish, timeoutMs);
    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', onVoicesChanged);
    }
    // Re-check synchronously in case voices populated between calls.
    if (synth.getVoices().length > 0) finish();
  });
}

export async function speak(text, settings = {}, env = {}) {
  const synth = env.synth ?? (typeof window !== 'undefined' ? window.speechSynthesis : null);
  const Utterance =
    env.Utterance ?? (typeof SpeechSynthesisUtterance !== 'undefined' ? SpeechSynthesisUtterance : null);
  if (!synth || !Utterance || !text) return;

  const cleaned = String(text).replace(/\s+/g, ' ').trim();
  if (!cleaned) return;

  const seq = ++speakSeq;
  const voiceURI = settings?.voiceURI;
  const voices = voiceURI ? await waitForVoices(synth, env.timeoutMs ?? 400) : synth.getVoices();
  if (seq !== speakSeq) return;

  const utterance = new Utterance(cleaned);
  utterance.lang = 'en-US';
  utterance.rate = 0.9;
  const voice = voiceURI ? voices.find((v) => v.voiceURI === voiceURI) : null;
  if (voice) utterance.voice = voice;

  synth.cancel();
  synth.speak(utterance);
}
