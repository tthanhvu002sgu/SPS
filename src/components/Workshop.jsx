import { useState } from 'react';
import { v4 as uuid } from 'uuid';
import { Link } from 'react-router-dom';
import { tools, requestAI, validateAI, coverage } from '../utils/learningAI';
import { cloze, occurrences } from '../utils/exercises';
import { normalize } from '../utils/profile';

const labels = {
  memo: 'Mẹo ghi nhớ',
  example: 'Ví dụ',
  translation: 'Bản dịch',
  story: 'Truyện',
  sentence: 'Câu đầy đủ',
  answer: 'Đáp án',
  explanation: 'Giải thích',
  word: 'Từ',
  wordType: 'Từ loại',
  meaning: 'Nghĩa',
  category: 'Nhóm lỗi',
  practice: 'Bài luyện',
  reply: 'Lời đáp',
  correction: 'Câu sửa',
};
function Fields({ value, onChange }) {
  return Object.entries(value).map(([key, text]) => (
    <label key={key}>
      {labels[key]}
      <textarea
        rows={key === 'story' ? 6 : 2}
        value={text}
        onChange={(e) => onChange({ ...value, [key]: e.target.value })}
      />
    </label>
  ));
}
function Story({ text, targets, app }) {
  const { missing } = coverage(text, targets);
  let pos = 0;
  const parts = [];
  for (const match of occurrences(text, targets)) {
    parts.push(text.slice(pos, match.index), <mark key={match.index}>{match[0]}</mark>);
    pos = match.index + match[0].length;
  }
  const sentences = text.split(/(?<=[.!?])\s+|\n+/);
  return (
    <>
      <p>
        {parts}
        {text.slice(pos)}
      </p>
      <p>Còn thiếu · {missing.join(', ') || 'Không có'}</p>
      {targets.map((target) => {
        const word = app.words.find((w) => normalize(w.word) === normalize(target));
        const sentence = word && sentences.find((s) => cloze(word, s));
        return sentence ? (
          <button
            key={target}
            onClick={() => app.launch({ wordId: word.id, format: 'cloze', free: true, sentence })}
          >
            Điền từ · {target}
          </button>
        ) : null;
      })}
    </>
  );
}
function Editor({ draft, setDraft, app, notify }) {
  const { tool, data, result } = draft;
  const update = (result) => setDraft({ ...draft, result });
  const word = app.words.find((w) => normalize(w.word) === normalize(data.word));
  function approve(fn) {
    try {
      fn(validateAI(tool, data, result));
    } catch (e) {
      notify(e.message);
    }
  }
  function save() {
    approve((result) => {
      const material = { ...draft, savedAt: Date.now(), id: draft.id || uuid(), result };
      app.change((p) => ({
        ...p,
        materials: [material, ...p.materials.filter((m) => m.id !== material.id)],
      }));
      setDraft(material);
      notify('Đã lưu vào học liệu.');
    });
  }
  function add(index) {
    approve((value) => {
      const item = value.items[index];
      if (app.words.some((w) => normalize(w.word) === normalize(item.word))) return;
      app.addWord({ ...item, meaning: '', viMeaning: item.meaning, id: uuid(), dateAdded: Date.now() });
      notify('Đã thêm ' + item.word);
    });
  }
  return (
    <section>
      <h2>Gợi ý · {tools[tool]}</h2>
      {!!data.word && (
        <strong>
          {data.word} · {data.meaning}
        </strong>
      )}
      {result.items ? (
        result.items.map((item, i) => {
          const exists =
            tool === 'family' && app.words.some((w) => normalize(w.word) === normalize(item.word));
          return (
            <details key={i} open={i === 0}>
              <summary>{item.word || item.category}</summary>
              <Fields
                value={item}
                onChange={(next) => update({ items: result.items.map((x, j) => (j === i ? next : x)) })}
              />
              {tool === 'family' && (
                <button disabled={exists} onClick={() => add(i)}>
                  {exists ? 'Đã có trong thư viện' : 'Thêm từ này'}
                </button>
              )}
            </details>
          );
        })
      ) : (
        <Fields value={result} onChange={update} />
      )}
      {tool === 'story' && <Story app={app} text={result.story} targets={data.targets} />}
      {tool === 'chat' && (
        <>
          <p>{data.turns.map((turn) => turn.text).join('\n')}</p>
          <ChatSummary turns={data.turns} targets={data.targets} />
        </>
      )}
      <div className="learn-actions">
        {word && ['memo', 'example'].includes(tool) && (
          <button
            onClick={() =>
              approve((value) => {
                app.updateWord({
                  ...word,
                  ...(tool === 'memo'
                    ? { memo: value.memo }
                    : { example: value.example, exampleVi: value.translation }),
                });
                notify('Đã cập nhật ' + word.word);
              })
            }
          >
            Lưu vào từ gốc
          </button>
        )}
        {tool === 'context' && word && (
          <button
            onClick={() =>
              approve((value) =>
                app.launch({
                  wordId: word.id,
                  free: true,
                  format: 'cloze',
                  sentence: value.sentence,
                  explanation: value.explanation,
                }),
              )
            }
          >
            Làm bài điền từ
          </button>
        )}
        <button className="primary" onClick={save}>
          Lưu học liệu
        </button>
        <button onClick={() => setDraft(null)}>Bỏ qua</button>
      </div>
    </section>
  );
}
function ChatSummary({ turns, targets }) {
  const { used, missing } = coverage(
    turns
      .filter((t) => t.role === 'user')
      .map((t) => t.text)
      .join('\n'),
    targets,
  );
  return (
    <p>
      Đã dùng · {used.join(', ') || 'Chưa có'}
      <br />
      Còn thiếu · {missing.join(', ') || 'Không có'}
    </p>
  );
}
function Generator({ app, tool, initial, setDraft, notify }) {
  const { words, settings } = app;
  const first = words.find((w) => w.id === initial?.wordId) || words[0];
  const [id, setId] = useState(first?.id);
  const word = words.find((w) => w.id === id);
  const [topic, setTopic] = useState('Đời sống');
  const [level, setLevel] = useState('B1');
  const [selected, select] = useState(tool === 'chat' && first ? [first.word] : []);
  const [turns, setTurns] = useState([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [ended, setEnded] = useState(false);
  const multi = ['chat', 'story'].includes(tool);
  const errors = app.events.filter((e) => e.error && !e.correct).reverse();
  const single = { word: word?.word, meaning: word?.viMeaning || word?.meaning };
  const data =
    tool === 'errors'
      ? {
          errors: errors
            .filter((e) => selected.includes(e.eventId))
            .map((e) => ({ input: e.error, expected: e.expected, exercise: e.format })),
        }
      : multi
        ? {
            targets: selected,
            topic,
            level,
            ...(tool === 'chat' && {
              turns: [...turns.map(({ role, text }) => ({ role, text })), { role: 'user', text: message }],
            }),
          }
        : tool === 'example'
          ? { ...single, topic, level }
          : tool === 'family'
            ? { word: word?.word }
            : single;
  const ready =
    tool === 'errors'
      ? selected.length
      : multi
        ? topic.trim() && (tool === 'story' ? selected.length >= 5 : selected.length && message.trim())
        : word && (tool !== 'example' || topic.trim());
  function toggle(value) {
    select(selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value]);
  }
  async function generate() {
    setLoading(true);
    notify('');
    try {
      const result = await requestAI(tool, data, settings);
      if (tool === 'chat') {
        setTurns([
          ...turns,
          data.turns.at(-1),
          { role: 'assistant', text: result.reply, correction: result.correction },
        ]);
        setMessage('');
      }
      setDraft({ result, tool, data });
    } catch (err) {
      notify(err.message);
    } finally {
      setLoading(false);
    }
  }
  return (
    <section>
      <fieldset disabled={loading || ended}>
        {!multi && tool !== 'errors' && (
          <label>
            Từ mục tiêu
            <select value={id || ''} onChange={(e) => setId(e.target.value)}>
              {words.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.word} · {w.viMeaning}
                </option>
              ))}
            </select>
          </label>
        )}
        {(multi || tool === 'example') && (
          <div className="learn-fields">
            <label>
              Chủ đề
              <input disabled={!!turns.length} value={topic} onChange={(e) => setTopic(e.target.value)} />
            </label>
            <label>
              Trình độ
              <select disabled={!!turns.length} value={level} onChange={(e) => setLevel(e.target.value)}>
                {['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            </label>
          </div>
        )}
        {multi && (
          <>
            <strong>
              Chọn {tool === 'story' ? '5–10' : '1–10'} từ · {selected.length} đã chọn
            </strong>
            <div className="choices">
              {words.map((w) => (
                <label key={w.id}>
                  <input
                    type="checkbox"
                    checked={selected.includes(w.word)}
                    disabled={!!turns.length || (selected.length >= 10 && !selected.includes(w.word))}
                    onChange={() => toggle(w.word)}
                  />{' '}
                  {w.word}
                </label>
              ))}
            </div>
          </>
        )}
        {tool === 'errors' && (
          <div className="choices">
            {!errors.length && <p>Chưa có đáp án sai đã lưu. Có thể bật lưu trong Cài đặt.</p>}
            {errors.map((e) => (
              <label key={e.eventId}>
                <input
                  type="checkbox"
                  checked={selected.includes(e.eventId)}
                  onChange={() => toggle(e.eventId)}
                />{' '}
                {e.error} → {e.expected}
              </label>
            ))}
          </div>
        )}
        {tool === 'chat' && (
          <>
            {turns.map((t, i) => (
              <p key={i}>
                <strong>{t.role === 'user' ? 'Bạn' : 'Gemini'}</strong> · {t.text}
                {t.correction && <small>Gợi ý sửa · {t.correction}</small>}
              </p>
            ))}
            {ended ? (
              <ChatSummary turns={turns} targets={selected} />
            ) : (
              <>
                <textarea
                  value={message}
                  placeholder="Nhập lời thoại tiếng Anh"
                  onChange={(e) => setMessage(e.target.value)}
                />
                {!!turns.length && <button onClick={() => setEnded(true)}>Kết thúc hội thoại</button>}
              </>
            )}
          </>
        )}
        {!ended && (
          <>
            <details>
              <summary>Xem dữ liệu gửi cho Gemini</summary>
              <pre>{JSON.stringify(data, null, 2)}</pre>
            </details>
            <button className="primary" disabled={!ready || loading} onClick={generate}>
              {loading ? 'Đang chờ…' : tool === 'chat' ? 'Gửi lời thoại' : 'Tạo / thử lại'}
            </button>
          </>
        )}
      </fieldset>
      {ended && (
        <button
          onClick={() => {
            setTurns([]);
            setEnded(false);
          }}
        >
          Hội thoại mới
        </button>
      )}
    </section>
  );
}
export default function Workshop({ app, initial }) {
  const [tool, setTool] = useState(initial?.tool || 'memo');
  const [draft, setDraft] = useState(null);
  const [message, notify] = useState('');
  return (
    <div className="learn learn-scroll">
      <div className="learn-row">
        <h1>Học với AI</h1>
        <Link to="/study">Dùng bài có sẵn</Link>
      </div>
      {!app.settings.geminiApiKey && (
        <p>
          Chưa có khóa Gemini. <Link to="/settings">Mở cài đặt</Link> hoặc dùng lại học liệu đã lưu.
        </p>
      )}
      <select
        aria-label="Công cụ AI"
        value={tool}
        onChange={(e) => {
          setTool(e.target.value);
          setDraft(null);
          notify('');
        }}
      >
        {Object.entries(tools).map(([k, v]) => (
          <option value={k} key={k}>
            {v}
          </option>
        ))}
      </select>
      {message && (
        <p role="status" className="notice">
          {message}
        </p>
      )}
      <div className="learn-grid">
        <Generator key={tool} {...{ app, tool, initial, setDraft, notify }} />
        {draft ? (
          <Editor {...{ draft, setDraft, app, notify }} />
        ) : (
          <section>
            <h2>Học liệu đã lưu</h2>
            {!app.materials.length && <p>Bạn có thể sửa gợi ý trước khi lưu để dùng lại ngoại tuyến.</p>}
            {app.materials.map((m) => (
              <button
                key={m.id}
                onClick={() => {
                  setDraft(m);
                  setTool(m.tool);
                  notify('');
                }}
              >
                {tools[m.tool]} ·{' '}
                {m.data.word || m.data.topic || new Date(m.savedAt || app.now).toLocaleDateString('vi-VN')}
              </button>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
