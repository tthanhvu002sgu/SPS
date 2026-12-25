import test from 'node:test';
import assert from 'node:assert/strict';
import { requestAI, validateAI, coverage } from '../src/utils/learningAI.js';
import { migrate } from '../src/utils/profile.js';
import { plan, start, answer, currentQuestion } from '../src/utils/session.js';

const settings = { geminiApiKey: 'api-test-only' };
const now = Date.UTC(2026, 1, 21);
const single = { word: 'achieve', meaning: 'đạt được' };
const targets = ['achieve', 'goal', 'team', 'work', 'early'];
const sentence = 'Our team can achieve its goal.';
const examples = {
  memo: [single, { memo: 'Liên tưởng đến thành tựu.' }],
  example: [
    { ...single, topic: 'work', level: 'B1' },
    { example: sentence, translation: 'Nhóm có thể đạt được mục tiêu.' },
  ],
  family: [
    { word: 'achieve' },
    {
      items: [
        {
          word: 'achievement',
          wordType: 'Danh từ',
          meaning: 'thành tựu',
          example: 'That is an achievement.',
        },
      ],
    },
  ],
  story: [{ targets, topic: 'work', level: 'B1' }, { story: sentence + ' We work hard.' }],
  context: [single, { sentence, answer: 'achieve', explanation: 'Động từ theo sau can.' }],
  errors: [
    { errors: [{ input: 'acheive', expected: 'achieve' }] },
    { items: [{ category: 'Chính tả', example: sentence, practice: 'Gõ lại từ.' }] },
  ],
  chat: [
    { targets, topic: 'work', level: 'B1', turns: [{ role: 'user', text: 'We achieve it.' }] },
    { reply: 'How did you do it?', correction: sentence },
  ],
  sentence: [
    { ...single, sentence },
    { feedback: 'Đúng ngữ pháp', correction: sentence },
  ],
};
const response = (value) => ({
  ok: true,
  json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }] }),
});
for (const [tool, [data, result]] of Object.entries(examples)) {
  test(
    tool + ' validates responses, rejects missing fields and works with no network credentials',
    async () => {
      const mock = async (url, options) => {
        assert.ok(!url.includes(settings.geminiApiKey));
        assert.ok(!options.body.includes(settings.geminiApiKey));
        assert.equal(options.headers['x-goog-api-key'], settings.geminiApiKey);
        return response(result);
      };
      assert.deepEqual(await requestAI(tool, data, settings, mock), result);
      await assert.rejects(
        requestAI(tool, data, settings, async () => response({})),
        /thiếu dữ liệu/,
      );
      await assert.rejects(
        requestAI(tool, data, {}, () => assert.fail()),
        /khóa Gemini/,
      );
    },
  );
}
test('invalid context, family, chat, network and quota responses fail safely', async () => {
  assert.throws(() => validateAI('context', single, { ...examples.context[1], answer: 'go' }));
  assert.throws(() =>
    validateAI('context', single, { ...examples.context[1], sentence: 'An achievement.' }),
  );
  assert.throws(() => validateAI('chat', examples.chat[0], { reply: 'Hello', correction: 'Nice.' }));
  assert.throws(() => validateAI('family', single, { items: [] }));
  await assert.rejects(
    requestAI('memo', single, settings, async () => ({ status: 429 })),
    /hạn mức/,
  );
  await assert.rejects(
    requestAI('memo', single, settings, async () => {
      throw Error();
    }),
    /kết nối/,
  );
  await assert.rejects(
    requestAI('memo', single, settings, async () => ({ ok: true, json: async () => ({}) })),
    /không đọc/,
  );
});
test('story identifies missing targets, creating a cloze does not count as an attempt', () => {
  const text = examples.story[1].story;
  assert.deepEqual(coverage(text, targets).missing, ['early']);
  const p = migrate([{ ...single, id: 'a' }], now);
  p.session = start(
    plan(p, now, { wordId: 'a', free: true, format: 'cloze', sentence }).queue,
    's',
    p.settings,
  );
  const { item, q } = currentQuestion(p);
  assert.equal(q.prompt, 'Our team can ___ its goal.');
  assert.equal(p.events.length, 0);
  const next = answer(
    p,
    {
      sessionId: 's',
      eventId: 'e',
      attempt: 0,
      cardId: item.cardId,
      grade: 'Good',
      format: 'cloze',
      method: 'auto',
    },
    now,
  );
  assert.equal(next.events.length, 1);
  assert.deepEqual(p.cards, next.cards);
});
test('sentence allows slash variants and natural inflections, and sends grading rules in prompt', async () => {
  const slashData = {
    word: 'allocate resources / time',
    meaning: 'phân bổ nguồn lực/thời gian',
    sentence: 'You need to allocate time to your homework instead of playing game.',
  };
  const slashResult = {
    feedback: 'Dùng đúng cụm "allocate time". Sửa "playing game" thành "playing games".',
    correction: 'You need to allocate time to your homework instead of playing games.',
  };
  let sentPrompt = '';
  const mock = async (_url, options) => {
    sentPrompt = JSON.parse(options.body).contents[0].parts[0].text;
    return response(slashResult);
  };
  assert.deepEqual(await requestAI('sentence', slashData, settings, mock), slashResult);
  assert.match(sentPrompt, /dấu "\/"/);
  assert.match(sentPrompt, /biến đổi ngữ pháp/);

  const inflected = {
    feedback: 'Đúng ngữ pháp và cách dùng từ ở thì quá khứ.',
    correction: 'She achieved her goal last year.',
  };
  assert.deepEqual(
    validateAI('sentence', { ...single, sentence: 'She achieved her goal last year.' }, inflected),
    inflected,
  );
});
