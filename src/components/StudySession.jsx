import QuickEdit from './QuickEdit';
import { useEffect, useState } from 'react';
import { v4 as uuid } from 'uuid';
import { Link } from 'react-router-dom';
import { plan, answer, undo, currentQuestion } from '../utils/session';
import { formats, checkAnswer, spellingDiff } from '../utils/exercises';
import { requestAI } from '../utils/learningAI';
import { Filters } from './Dashboard';
import { Phrase } from './WordProgress';

function Preview({ app }) {
  const [filters, setFilters] = useState({});
  const [format, setFormat] = useState('front');
  const [skip, setSkip] = useState(false);
  const { profile, now, settings, launch, words } = app;
  const { queue, counts, waiting, limits } = plan(profile, now, filters);
  const free = plan(profile, now, { ...filters, free: true, format });
  const hard = plan(profile, now, { ...filters, free: true, hard: true });
  return (
    <>
      <div className="learn-row">
        <h1>Hôm nay</h1>
        <span>
          Chuỗi {app.streak} ngày {settings.minutes > 0 && ' · Mục tiêu ' + settings.minutes + ' phút'}
        </span>
      </div>
      {!words.length ? (
        <section>
          <h2>Bắt đầu với từ đầu tiên</h2>
          <p>Thêm từ hoặc nhập bộ từ có sẵn trong thư viện.</p>
          <Link className="primary" to="/library">
            Mở thư viện
          </Link>
        </section>
      ) : (
        <>
          <Filters {...{ app, filters, setFilters }} />
          {settings.upgraded && (
            <p className="notice">
              Đã chia hạn mức cũ thành {settings.newLimit} từ mới và {settings.reviewLimit} thẻ ôn.{' '}
              <Link to="/settings">Điều chỉnh hạn mức</Link>
            </p>
          )}
          <section className="session-preview">
            <div className="learn-row">
              <h2>Smart Study</h2>
              <span>{waiting} thẻ chờ ngoài phiên</span>
            </div>
            <div className="metrics">
              {counts.map(([name, n]) => (
                <div key={name}>
                  <strong>{n}</strong>
                  {name}
                </div>
              ))}
            </div>
            {queue.length ? (
              <button className="primary" onClick={() => launch({ ...filters, skip }, queue)}>
                Bắt đầu · {queue.length} thẻ
              </button>
            ) : (
              <p>
                {waiting
                  ? 'Đã đạt hạn mức hoặc chưa có thẻ phù hợp.'
                  : 'Đã hết bài đến hạn trong nhóm này.'}{' '}
                Bạn có thể dừng ở đây hoặc luyện tự do.
              </p>
            )}
            {settings.enableSentencePractice && (
              <div>
                <label>
                  <input type="checkbox" checked={skip} onChange={(e) => setSkip(e.target.checked)} /> Bỏ
                  qua đặt câu trong phiên này
                </label>
              </div>
            )}
          </section>
          <div className="learn-grid">
            <section>
              <h2>Hạn mức hôm nay</h2>
              <p>
                {settings.newLimit === 0 && settings.reviewLimit === 1
                  ? 'Đã dùng ' +
                    (limits.introduced.size + limits.reviewed.size) +
                    '/1 lượt · Ưu tiên thẻ ôn'
                  : 'Đã học ' +
                    limits.introduced.size +
                    '/' +
                    settings.newLimit +
                    ' từ mới · Đã ôn ' +
                    limits.reviewed.size +
                    '/' +
                    settings.reviewLimit +
                    ' thẻ'}
              </p>
              <p>Còn nợ {limits.debt} thẻ quá hạn trong thư viện.</p>
              {limits.paused && <p className="notice">Tạm dừng từ mới để ôn các thẻ còn nợ.</p>}
              <Link to="/progress">Xem dự báo và tiến độ</Link>
            </section>
            <section>
              <h2>Luyện tự do</h2>
              <p>Không đổi lịch ôn và hạn mức.</p>
              <select
                aria-label="Dạng bài tự do"
                value={format}
                onChange={(e) => setFormat(e.target.value)}
              >
                {Object.entries(formats)
                  .filter(([k]) => k !== 'sentence')
                  .map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
              </select>
              <div className="learn-actions">
                <button
                  disabled={!free.queue.length}
                  onClick={() => launch({ ...filters, skip }, free.queue)}
                >
                  Luyện ngay
                </button>
                {!!hard.queue.length && (
                  <button onClick={() => launch({ ...filters, skip }, hard.queue)}>Luyện từ khó</button>
                )}
              </div>
            </section>
          </div>
        </>
      )}
    </>
  );
}
function speak(word, settings) {
  if (!window.speechSynthesis) return;
  const utterance = new SpeechSynthesisUtterance(word);
  utterance.lang = 'en-US';
  utterance.rate = 0.9;
  const voice = window.speechSynthesis.getVoices().find((v) => v.voiceURI === settings.voiceURI);
  if (voice) utterance.voice = voice;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
}
function Solution({ word, card, app, sentence, phrase }) {
  return (
    <>
      <h2>
        {phrase || word.word}{' '}
        <button aria-label="Phát âm" onClick={() => speak(phrase || word.word, app.settings)}>
          Nghe
        </button>
      </h2>
      <p>
        {word.phonetic} {word.wordType}
      </p>
      {card.phrase && (
        <p>
          {card.meaning} · Từ gốc {word.word}
        </p>
      )}
      <strong>{word.viMeaning}</strong>
      <p>{word.meaning}</p>
      <p>
        <em>{sentence || card.example || word.example}</em>
      </p>
      {!sentence && word.exampleVi && <p>{word.exampleVi}</p>}
      {word.memo && <p className="notice">{word.memo}</p>}
      {phrase && !card.phrase && <Phrase {...{ app, word, phrase }} />}
      {!phrase && !!word.collocations?.length && <p>{word.collocations.join(' · ')}</p>}
      <div>
        <QuickEdit {...{ app, word }} />
      </div>
    </>
  );
}
function submit(app, item, details) {
  const action = {
    ...details,
    eventId: uuid(),
    sessionId: app.session.id,
    attempt: app.session.attempts,
    cardId: item.cardId,
  };
  app.change((p) => answer(p, action, Date.now()));
}
function reject(app, word, sentence, after) {
  app.change((current) => {
    const p = after ? undo(current) : current;
    return {
      ...p,
      words: p.words.map((w) =>
        w.id === word.id ? { ...w, rejected: [...(w.rejected || []), sentence] } : w,
      ),
    };
  });
}
function Feedback({ app, input }) {
  const { session: s, change } = app;
  const f = s.feedback;
  const word = app.words.find((w) => w.id === f.wordId),
    card = app.cards.find((c) => c.cardId === f.cardId);
  const again = s.queue[0]?.cardId === f.cardId;
  return (
    <section className="question" aria-live="polite">
      <strong className="notice">
        {f.correct
          ? 'Chính xác'
          : s.weak.includes(f.cardId)
            ? 'Cần củng cố ở phiên sau'
            : f.reason || 'Cùng xem lại đáp án'}
      </strong>
      {!f.correct && (input || f.input) && f.expected && (
        <div className="diff">
          {spellingDiff(input || f.input, f.expected).map(([a, b, c], i) => (
            <span key={i}>
              {i ? ' → ' : ''}
              {a}
              <mark>{b}</mark>
              {c}
            </span>
          ))}
        </div>
      )}
      <Solution {...{ word, card, app }} sentence={f.sentence} phrase={f.phrase} />
      {!f.correct && input && !f.input && !app.settings.saveErrors && (
        <button
          onClick={() =>
            change((p) => ({
              ...p,
              events: p.events.map((e) =>
                e.eventId === s.undo?.eventId ? { ...e, error: input, expected: f.expected } : e,
              ),
              session: { ...s, feedback: { ...f, input } },
            }))
          }
        >
          Lưu lỗi này để chọn phân tích với AI
        </button>
      )}
      {f.explanation && <p>{f.explanation}</p>}
      {f.expected && f.format !== 'front' && <p>Đáp án · {f.expected}</p>}
      <div className="learn-actions">
        {f.format === 'cloze' && (
          <button onClick={() => reject(app, word, f.sentence, true)}>Báo câu sai và bỏ lượt</button>
        )}
        <button
          className="primary"
          onClick={() => change((p) => ({ ...p, session: { ...p.session, feedback: null } }))}
        >
          {again ? 'Thử lại' : 'Tiếp tục'}
        </button>
      </div>
    </section>
  );
}
function Exercise({ app, isActive, keepInput }) {
  const { q, word, card, item } = currentQuestion(app.profile);
  const [flip, setFlip] = useState(false);
  const [hint, setHint] = useState(false);
  const [input, setInput] = useState('');
  const flash = ['front', 'reverse'].includes(q.format);
  const easyHint = q.level === 0;
  function grade(grade, revealed = false) {
    keepInput(input);
    submit(app, item, {
      grade,
      method: flash ? 'self' : 'auto',
      format: q.format,
      hinted: hint || revealed,
      revealed,
      input,
      expected: q.answer,
      sentence: q.sentence,
      phrase: q.phrase,
    });
  }
  useEffect(() => {
    if (!isActive) return;
    const key = (e) => {
      if (
        e.repeat ||
        e.isComposing ||
        e.target.isContentEditable ||
        /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)
      )
        return;
      if (e.target.closest('.quick-edit') || document.querySelector('.quick-edit')) return;
      if ((e.ctrlKey && e.key !== 'Control') || e.metaKey || e.altKey) return;
      if (e.target.tagName === 'BUTTON' && [' ', 'Enter'].includes(e.key)) return;
      if ((e.key === 'Control' || e.key === 'Enter') && (flip || q.format === 'front'))
        speak(word.word, app.settings);
      if (!flash) return;
      if (e.key === ' ' && !flip) {
        e.preventDefault();
        setFlip(true);
      }
      if (flip && ['1', '2'].includes(e.key)) {
        e.preventDefault();
        grade(e.key === '1' ? 'Good' : 'Easy');
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  return (
    <section className="question">
      <small>
        {formats[q.format]} ·{' '}
        {item.mode === 'free'
          ? 'Tự do'
          : item.mode === 'skill'
            ? 'Bổ trợ'
            : item.retry
              ? 'Thử lại'
              : 'Theo lịch'}
      </small>
      {flip ? (
        <>
          <Solution {...{ word, card, app }} />
          <div className="learn-actions">
            <button className="primary" onClick={() => grade('Good')}>
              <kbd>1</kbd> Good
            </button>
            <button onClick={() => grade('Easy')}>
              <kbd>2</kbd> Easy
            </button>
          </div>
        </>
      ) : (
        <>
          {flash ? (
            <>
              <button className="flash-face" onClick={() => setFlip(true)}>
                <span>{q.prompt}</span>
                {q.format === 'front' && (
                  <small>
                    {word.phonetic} {word.wordType}
                  </small>
                )}
                <small>Chạm hoặc nhấn phím cách để lật</small>
              </button>
              <div className="learn-actions">
                {q.format === 'front' && (
                  <button onClick={() => speak(word.word, app.settings)}>Phát âm</button>
                )}
                <button onClick={() => grade('Again')}>Không nhớ</button>
                <button className="primary" onClick={() => setFlip(true)}>
                  Lật thẻ
                </button>
              </div>
            </>
          ) : (
            <>
              <h2>{q.prompt}</h2>
              {q.format === 'cloze' && hint && <p>{word.viMeaning}</p>}
              {hint && easyHint && <p>Chữ đầu · {q.answer[0]}</p>}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (input.trim()) grade(checkAnswer(q, word, input) ? 'Good' : 'Again');
                }}
              >
                <input
                  autoFocus
                  autoComplete="off"
                  autoCapitalize="off"
                  spellCheck="false"
                  placeholder="Gõ đáp án tiếng Anh"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                />
                <div className="learn-actions">
                  {!hint && (easyHint || (q.format === 'cloze' && q.level < 2)) && (
                    <button type="button" onClick={() => setHint(true)}>
                      Gợi ý
                    </button>
                  )}
                  <button type="button" onClick={() => grade('Again', true)}>
                    Xem đáp án
                  </button>
                  <button className="primary" disabled={!input.trim()}>
                    Kiểm tra
                  </button>
                </div>
              </form>
              {q.format === 'cloze' && (
                <button onClick={() => reject(app, word, q.sentence, false)}>Báo câu sai</button>
              )}
            </>
          )}
        </>
      )}
      <small>{flash && 'Phím 1 chọn Good, 2 chọn Easy sau khi lật. '}Ctrl + Z hoàn tác.</small>
    </section>
  );
}
function Sentence({ app }) {
  const { session, settings, change } = app;
  const item = session.sentences[0];
  const word = app.words.find((w) => w.id === item.wordId);
  const [input, setInput] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const data = { word: word.word, meaning: word.viMeaning, sentence: input };
  async function verify() {
    setLoading(true);
    try {
      const { feedback, correction } = await requestAI('sentence', data, settings);
      setMessage(feedback + ' · ' + correction);
    } catch (err) {
      setMessage(err.message);
    } finally {
      setLoading(false);
    }
  }
  function rate(grade) {
    submit(app, item, { grade, method: 'self', format: 'sentence', input, expected: word.word });
  }
  return (
    <section>
      <QuickEdit {...{ app, word }} />
      <small>Đặt câu · Còn {session.sentences.length} từ</small>
      <h2>
        {word.word} · {word.viMeaning}
      </h2>
      <textarea
        placeholder="Viết một câu tiếng Anh"
        value={input}
        onChange={(e) => {
          setInput(e.target.value);
          setMessage('');
        }}
        disabled={loading}
      />
      <details>
        <summary>Dữ liệu gửi cho Gemini</summary>
        <pre>{JSON.stringify(data, null, 2)}</pre>
      </details>
      <button disabled={!input.trim() || loading} onClick={verify}>
        {loading ? 'Đang kiểm tra…' : 'Nhận xét AI'}
      </button>
      {message && <p>{message}</p>}
      <p>Tự đánh giá cách dùng từ. Nhận xét AI không thay đổi lịch ôn.</p>
      <div className="learn-actions">
        <button disabled={!input.trim()} onClick={() => rate('Again')}>
          Cần luyện thêm
        </button>
        <button className="primary" disabled={!input.trim()} onClick={() => rate('Good')}>
          Dùng đúng
        </button>
        <button onClick={() => change((p) => ({ ...p, session: { ...p.session, sentences: [] } }))}>
          Bỏ qua đặt câu
        </button>
      </div>
    </section>
  );
}
function Summary({ app, exit }) {
  const s = app.session;
  const events = app.events.filter((e) => e.sessionId === s.id);
  const weak = new Set(events.filter((e) => !e.correct).map((e) => e.wordId));
  const reinforce = app.cards
    .filter((c) => s.weak.includes(c.cardId))
    .map((c) => c.phrase || app.words.find((w) => w.id === c.wordId)?.word);
  const filters = { folder: app.folders.find((f) => f.id === s.folderId), tag: s.tag };
  const next = plan(app.profile, app.now, filters);
  return (
    <section>
      <h1>Kết quả phiên</h1>
      <p>
        Đã học {new Set(events.map((e) => e.wordId)).size} từ ·{' '}
        {events.filter((e) => !e.independent).length} lượt cần trợ giúp · {s.weak.length} thẻ cần củng cố
      </p>
      {!!reinforce.length && <p className="notice">Cần củng cố · {reinforce.join(', ')}</p>}
      {weak.size > 0 && (
        <p>
          Từ cần chú ý ·{' '}
          {app.words
            .filter((w) => weak.has(w.id))
            .map((w) => w.word)
            .join(', ')}
        </p>
      )}
      <p>
        {next.queue.length
          ? 'Phiên tiếp theo có ' + next.queue.length + ' thẻ.'
          : 'Bạn đã hoàn thành lịch hôm nay. Có thể luyện tự do nếu muốn.'}
      </p>
      <div className="learn-actions">
        <button className="primary" onClick={exit}>
          Kết thúc
        </button>
        {!!next.queue.length && <button onClick={() => app.launch(filters, next.queue)}>Học tiếp</button>}
        {weak.size > 0 && <button onClick={() => app.ai(undefined, 'errors')}>Phân tích lỗi</button>}
      </div>
    </section>
  );
}

export default function StudySession({ app, isActive }) {
  const { session: s, change } = app;
  const [lastInput, keepInput] = useState('');
  useEffect(() => {
    if (!s?.undo || !isActive) return;
    function key(e) {
      if (
        e.repeat ||
        e.isComposing ||
        e.target.isContentEditable ||
        /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)
      )
        return;
      if (e.key === 'z' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        change(undo);
      }
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [s, isActive, change]);
  function exit() {
    change((p) => ({ ...p, session: null }));
  }
  if (!s)
    return (
      <div className="learn learn-scroll">
        <Preview app={app} />
      </div>
    );
  const done = !s.feedback && !s.queue.length && !s.sentences.length;
  return (
    <div className="learn learn-scroll active-study">
      <div className="learn-row">
        <span>
          Hoàn tất {s.done.length}/{s.total} · {s.attempts} lượt thử ·{' '}
          {s.queue.filter((i) => i.retry || i.group === 'retry').length} học lại
        </span>
        <div className="learn-actions">
          <button disabled={!s.undo} onClick={() => change(undo)}>
            Hoàn tác
          </button>
          {!done && (
            <button
              onClick={() => {
                if (
                  confirm(
                    'Dừng phiên? Kết quả đã chấm vẫn được lưu. Để tiếp tục sau, chỉ cần chuyển tab hoặc đóng ứng dụng.',
                  )
                )
                  exit();
              }}
            >
              Dừng phiên
            </button>
          )}
        </div>
      </div>
      <progress value={s.done.length + s.weak.length} max={s.total || 1} />
      {s.feedback ? (
        <Feedback app={app} input={lastInput} />
      ) : s.queue.length ? (
        <Exercise key={s.id + s.attempts + s.queue[0].cardId} {...{ app, isActive, keepInput }} />
      ) : s.sentences.length ? (
        <Sentence key={s.sentences[0].wordId} app={app} />
      ) : (
        <Summary {...{ app, exit }} />
      )}
    </div>
  );
}
