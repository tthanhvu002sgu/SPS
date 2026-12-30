import QuickEdit from './QuickEdit';
import { useCallback, useEffect, useRef, useState } from 'react';
import CelebrationOverlay from './CelebrationOverlay';
import { buildCelebrationPayload } from '../utils/celebration';
import { WeeklyTest, TestSummary, Source, RecallMilestone } from './WeeklyTest';
import { v4 as uuid } from 'uuid';
import { Link } from 'react-router-dom';
import { plan, answer, undo, currentQuestion, closeSession } from '../utils/session';
import { formats, checkAnswer, spellingDiff } from '../utils/exercises';
import { requestAI } from '../utils/learningAI';
import { Filters } from './Dashboard';
import { Phrase } from './WordProgress';
import { formatLineBreaks } from '../utils/formatText';
import { speak } from '../utils/speech';
import { Volume2 } from 'lucide-react';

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
          <WeeklyTest app={app} filters={filters} />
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
function Solution({ word, card, app, sentence, phrase }) {
  const example = sentence || card.example || word.example;
  const exampleLines = example
    ? formatLineBreaks(example)
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
    : [];
  const hasDetails =
    word.meaning ||
    example ||
    (!sentence && word.exampleVi) ||
    sentence ||
    word.memo ||
    (phrase && !card.phrase) ||
    (!phrase && word.collocations?.length > 0);
  return (
    <div className="solution">
      <div className="solution-head">
        <div className="solution-word-row">
          <h2>{phrase || word.word}</h2>
          <button
            type="button"
            className="solution-audio"
            aria-label="Phát âm (Alt+P)"
            onClick={() => speak(phrase || word.word, app.settings)}
          >
            Nghe <kbd>Alt+P</kbd>
          </button>
        </div>
        {(word.phonetic || word.wordType) && (
          <p className="solution-meta">
            {[word.phonetic, word.wordType].filter(Boolean).join(' · ')}
          </p>
        )}
      </div>

      <div className="solution-answer">
        {card.phrase && (
          <p className="solution-phrase">
            {card.meaning} · Từ gốc <strong>{word.word}</strong>
          </p>
        )}
        {word.viMeaning && <strong className="solution-vi">{word.viMeaning}</strong>}
      </div>

      {hasDetails && (
        <div className="solution-details">
          {word.meaning && <p className="solution-def">{word.meaning}</p>}
          {exampleLines.length > 0 && (
            <div className="solution-example">
              <div className="solution-example-list">
                {exampleLines.map((line, idx) => (
                  <div key={idx} className="solution-example-line">
                    <em>{line}</em>
                    <button
                      type="button"
                      className="solution-audio-sm"
                      aria-label={`Phát âm câu ví dụ ${idx + 1}${idx === 0 ? ' (Alt+E)' : ''}`}
                      title={idx === 0 ? 'Nghe ví dụ (Alt+E)' : 'Nghe ví dụ'}
                      onClick={() => speak(line, app.settings)}
                    >
                      <Volume2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
              {!sentence && word.exampleVi && (
                <span className="solution-example-vi preserve-newlines">
                  {formatLineBreaks(word.exampleVi)}
                </span>
              )}
            </div>
          )}
          {sentence && <Source word={word} sentence={sentence} />}
          {word.memo && <p className="notice">{word.memo}</p>}
          {phrase && !card.phrase && <Phrase {...{ app, word, phrase }} />}
          {!phrase && !!word.collocations?.length && (
            <div className="solution-chips" aria-label="Cụm từ liên quan">
              {word.collocations.map((col, idx) => (
                <span key={idx} className="solution-chip">
                  {col}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="solution-edit">
        <QuickEdit {...{ app, word }} />
      </div>
    </div>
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
      session: { ...p.session, recall: null, replacements: (p.session.replacements || 0) + 1 },
      words: p.words.map((w) =>
        w.id === word.id ? { ...w, rejected: [...(w.rejected || []), sentence] } : w,
      ),
    };
  });
}
function Feedback({ app, input, isActive }) {
  const { session: s, change } = app;
  const f = s.feedback;
  const word = app.words.find((w) => w.id === f.wordId),
    card = app.cards.find((c) => c.cardId === f.cardId);
  const again = s.queue[0]?.cardId === f.cardId;
  const example = f.sentence || card?.example || word?.example;
  useEffect(() => {
    if (!isActive || !word) return;
    const key = (e) => {
      if (e.repeat || e.isComposing || document.querySelector('.quick-edit')) return;
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        if (e.code === 'KeyP' || e.key.toLowerCase() === 'p') {
          e.preventDefault();
          speak(f.phrase || word.word, app.settings);
        } else if (example && (e.code === 'KeyE' || e.key.toLowerCase() === 'e')) {
          e.preventDefault();
          speak(example, app.settings);
        }
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      if (e.target.isContentEditable || /INPUT|TEXTAREA|SELECT|BUTTON|A/.test(e.target.tagName))
        return;
      if (e.key === 'Enter') {
        e.preventDefault();
        change((p) => ({ ...p, session: { ...p.session, feedback: null } }));
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [isActive, word, f.phrase, example, app.settings, change]);
  return (
    <section className="question" aria-live="polite">
      <strong className="notice">
        {f.correct
          ? f.hinted
            ? 'Đúng sau gợi ý'
            : 'Tự nhớ chính xác'
          : s.weak.includes(f.cardId)
            ? 'Cần củng cố ở phiên sau'
            : f.reason || 'Cùng xem lại đáp án'}
      </strong>
      {!f.correct && f.format !== 'front' && (input || f.input) && f.expected && (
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
          {again ? 'Thử lại' : 'Tiếp tục'} <kbd>Enter</kbd>
        </button>
      </div>
    </section>
  );
}
function useElapsed(active) {
  const elapsed = useRef(0);
  const since = useRef(null);
  useEffect(() => {
    function pause() {
      if (since.current !== null) elapsed.current += performance.now() - since.current;
      since.current = null;
    }
    function sync() {
      pause();
      if (active && !document.hidden) since.current = performance.now();
    }
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => {
      pause();
      document.removeEventListener('visibilitychange', sync);
    };
  }, [active]);
  return () =>
    Math.round(elapsed.current + (since.current === null ? 0 : performance.now() - since.current));
}

function Exercise({ app, isActive, keepInput, onCelebrate }) {
  const { q, word, card, item } = currentQuestion(app.profile);
  const { session, change } = app;
  const test = item.mode === 'test';
  const recall = session.recall || {};
  const { flip, hint } = recall;
  const [input, setInput] = useState('');
  const inputRef = useRef(null);
  const elapsed = useElapsed(isActive && !flip);
  const flash = ['front', 'reverse'].includes(q.format);
  useEffect(() => {
    if (isActive && !flip) inputRef.current?.focus();
  }, [isActive, flip]);
  const typed = !flash || (q.format === 'reverse' && !!input.trim());
  const easyHint = q.level === 0;
  const canHint =
    !test &&
    ((q.answer?.trim().length > 1 && (flash || easyHint)) ||
      (q.format === 'cloze' && q.level < 2 && word.viMeaning));
  function remember(fields) {
    change((p) =>
      p.session?.id !== session.id || p.session.attempts !== session.attempts
        ? p
        : { ...p, session: { ...p.session, recall: { ...recall, ...fields } } },
    );
  }
  function grade(grade, extra = {}) {
    keepInput(test ? '' : (extra.input ?? input));
    if (!test) {
      if (grade === 'Good') onCelebrate(typed ? 'correct' : 'remember');
      else onCelebrate('reset');
    }
    submit(app, item, {
      grade,
      method: typed ? 'auto' : 'self',
      format: q.format,
      hinted: !!hint,
      hintAvailable: !!canHint,
      input,
      expected: q.answer,
      sentence: q.sentence,
      phrase: q.phrase,
      responseMs: recall.responseMs ?? elapsed(),
      contextKey: q.contextKey,
      novel: q.novel,
      ...extra,
    });
  }
  function confirmRecall() {
    if (typed) {
      if (input.trim())
        grade(
          checkAnswer(q.format === 'reverse' ? { ...q, format: 'type' } : q, word, input)
            ? 'Good'
            : 'Again',
        );
    } else remember({ flip: true, responseMs: elapsed() });
  }
  useEffect(() => {
    if (!isActive || test) return;
    const canSpeak = flip || q.format === 'front';
    const key = (e) => {
      if (e.repeat || e.isComposing || document.querySelector('.quick-edit')) return;
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        if (canSpeak && (e.code === 'KeyP' || e.key.toLowerCase() === 'p')) {
          e.preventDefault();
          speak(word.word, app.settings);
          return;
        }
        const example = card.example || word.example;
        if (flip && example && (e.code === 'KeyE' || e.key.toLowerCase() === 'e')) {
          e.preventDefault();
          speak(example, app.settings);
          return;
        }
        if (!flip && !hint && canHint && (e.code === 'KeyH' || e.key.toLowerCase() === 'h')) {
          e.preventDefault();
          remember({ hint: true });
          return;
        }
        if (!flip && (e.code === 'KeyK' || e.key.toLowerCase() === 'k')) {
          e.preventDefault();
          grade('Again', { revealed: !test, input: '' });
          return;
        }
      }
      if (e.target.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target.tagName === 'BUTTON' && [' ', 'Enter'].includes(e.key)) return;
      if (e.key === 'Enter' && canSpeak) speak(word.word, app.settings);
      if (!flash) return;
      if (e.key === ' ' && !flip) {
        e.preventDefault();
        confirmRecall();
      }
      if (flip && ['1', '2'].includes(e.key)) {
        e.preventDefault();
        if (e.key === '1') grade('Again', { recognized: true });
        else grade('Good');
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  const mode = test
    ? 'Kiểm tra tuần'
    : item.retry
      ? 'Thử lại'
      : item.mode === 'free'
        ? 'Tự do'
        : item.mode === 'skill'
          ? 'Bổ trợ'
          : 'Theo lịch';
  return (
    <section className="question">
      <small>
        {formats[q.format]} · {mode}
        {q.novel && ' · Câu mới'}
      </small>
      {flip ? (
        <>
          {input && (
            <p className="user-answer-pill">
              Bạn trả lời: <strong>“{input}”</strong>
            </p>
          )}
          <Solution {...{ word, card, app }} />
          <div className="question-grade">
            <p className="question-grade-prompt">So với đáp án, bạn đã nhớ đúng chưa?</p>
            <div className="learn-actions">
              <button onClick={() => grade('Again', { recognized: true })}>
                <kbd>1</kbd> Quên
              </button>
              <button className="primary" onClick={() => grade('Good')}>
                <kbd>2</kbd> Nhớ
              </button>
            </div>
          </div>
        </>
      ) : (
        <>
          <h2>{q.prompt}</h2>
          {q.format === 'front' && (
            <div className="learn-actions">
              <small>
                {word.phonetic} {word.wordType}
              </small>
              <button
                aria-label="Phát âm (Alt+P)"
                onClick={() => speak(word.word, app.settings)}
              >
                Phát âm <kbd>Alt+P</kbd>
              </button>
            </div>
          )}
          {flash && <p>Tự trả lời trong đầu hoặc gõ trước khi đối chiếu.</p>}
          {hint && (
            <p className="notice" role="status">
              {q.format === 'cloze' && word.viMeaning}
              {(flash || easyHint) && q.answer.length > 1 && ' Chữ đầu · ' + q.answer.trim()[0]}
            </p>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              confirmRecall();
            }}
          >
            <input
              ref={inputRef}
              autoFocus
              autoComplete="off"
              autoCapitalize="off"
              spellCheck="false"
              aria-label="Câu trả lời"
              placeholder={
                q.format === 'front'
                  ? 'Gõ nghĩa (tùy chọn)'
                  : flash
                    ? 'Gõ từ tiếng Anh (tùy chọn)'
                    : 'Gõ đáp án tiếng Anh'
              }
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
            <div className="learn-actions">
              {!hint && canHint && (
                <button
                  type="button"
                  aria-label="Gợi ý (Alt+H)"
                  onClick={() => remember({ hint: true })}
                >
                  Gợi ý <kbd>Alt+H</kbd>
                </button>
              )}
              <button
                type="button"
                aria-label={test ? 'Không nhớ' : 'Không nhớ (Alt+K)'}
                onClick={() => grade('Again', { revealed: !test, input: '' })}
              >
                Không nhớ {!test && <kbd>Alt+K</kbd>}
              </button>
              <button className="primary" disabled={!flash && !input.trim()}>
                {test
                  ? session.queue.length === 1
                    ? 'Nộp bài'
                    : 'Câu tiếp'
                  : typed
                    ? 'Kiểm tra'
                    : input.trim()
                      ? 'Đối chiếu'
                      : 'Đã trả lời trong đầu'}{' '}
                {!test && <kbd>Enter</kbd>}
              </button>
            </div>
          </form>
          {q.format === 'cloze' && !test && (
            <button onClick={() => reject(app, word, q.sentence, false)}>Báo câu sai</button>
          )}
        </>
      )}
      <small className="question-shortcut-hint">
        {test
          ? 'Mỗi câu chỉ trả lời một lần. Đáp án hiện cuối bài.'
          : flash && !flip
            ? q.format === 'front'
              ? 'Enter đối chiếu · Alt + H gợi ý · Alt + K không nhớ · Alt + P phát âm.'
              : 'Enter đối chiếu hoặc kiểm tra · Alt + H gợi ý · Alt + K không nhớ.'
            : !flip
              ? 'Enter kiểm tra · Alt + H gợi ý · Alt + K không nhớ.'
              : 'Ctrl + Z hoàn tác.'}
      </small>
    </section>
  );
}
function Sentence({ app, onCelebrate }) {
  const elapsed = useElapsed(true);
  const [assisted, setAssisted] = useState(false);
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
      setAssisted(true);
      setMessage(feedback + ' · ' + correction);
    } catch (err) {
      setMessage(err.message);
    } finally {
      setLoading(false);
    }
  }
  function rate(grade) {
    if (grade === 'Good') onCelebrate('remember');
    else onCelebrate('reset');
    submit(app, item, {
      grade,
      method: 'self',
      format: 'sentence',
      input,
      expected: word.word,
      hinted: assisted,
      responseMs: elapsed(),
    });
  }
  return (
    <section>
      <QuickEdit {...{ app, word }} />
      <small>Đặt câu · Còn {session.sentences.length} từ</small>
      <h2>
        {word.word} · {word.viMeaning}
      </h2>
      <textarea
        autoFocus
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
  if (s.test) return <TestSummary {...{ app, events, exit }} />;
  const first = events.filter((e) => !e.retry && e.format !== 'sentence');
  const slower = first.filter((e) => e.independent && e.responseMs >= 10000);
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
        {first.length > 0 && (
          <>
            Đúng không gợi ý {first.filter((e) => e.independent).length}/{first.length} lượt đầu ·{' '}
          </>
        )}
        {events.filter((e) => e.usedHint && e.format !== 'sentence').length} lượt dùng gợi ý ·{' '}
        {s.weak.length} thẻ cần củng cố
      </p>
      <RecallMilestone events={first} />
      {!!reinforce.length && <p className="notice">Cần củng cố · {reinforce.join(', ')}</p>}
      {!!slower.length && (
        <p>
          Tự nhớ đúng sau ít nhất 10 giây ·{' '}
          {app.words
            .filter((w) => slower.some((e) => e.wordId === w.id))
            .map((w) => w.word)
            .join(', ')}
        </p>
      )}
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
        {!!next.queue.length && (
          <button onClick={() => app.launch(filters, next.queue)}>Học tiếp</button>
        )}
        {weak.size > 0 && <button onClick={() => app.ai(undefined, 'errors')}>Phân tích lỗi</button>}
      </div>
    </section>
  );
}

export default function StudySession({ app, isActive }) {
  const { session: s, change } = app;
  const [lastInput, keepInput] = useState('');
  const [celebration, setCelebration] = useState(null);
  const comboRef = useRef(0);
  const celebratedSessionRef = useRef(null);
  const done = !!s && !s.feedback && !s.queue.length && !s.sentences.length;

  useEffect(() => {
    comboRef.current = 0;
  }, [s?.id]);

  const onCelebrate = useCallback((type) => {
    if (type === 'reset') {
      comboRef.current = 0;
      return;
    }
    comboRef.current += 1;
    setCelebration(buildCelebrationPayload(type, { combo: comboRef.current }));
  }, []);

  const closeCelebration = useCallback(() => setCelebration(null), []);

  useEffect(() => {
    if (!s || !done || celebratedSessionRef.current === s.id) return;
    celebratedSessionRef.current = s.id;
    const sessionEvents = app.events.filter((e) => e.sessionId === s.id);
    const wordsCount = new Set(sessionEvents.map((e) => e.wordId)).size;
    const first = s.test
      ? sessionEvents
      : sessionEvents.filter((e) => !e.retry && e.format !== 'sentence');
    const total = first.length;
    const correct = s.test
      ? first.filter((e) => e.independent).length
      : first.filter((e) => e.correct).length;
    setCelebration(
      buildCelebrationPayload('session_complete', {
        isTest: !!s.test,
        stats: { wordsCount, correct, total },
      }),
    );
  }, [s, done, app.events]);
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
    change(closeSession);
  }
  if (!s)
    return (
      <div className="learn learn-scroll">
        <Preview app={app} />
      </div>
    );
  return (
    <div className="learn learn-scroll active-study">
      <CelebrationOverlay celebration={celebration} onClose={closeCelebration} />
      <div className="learn-row">
        <span>
          {s.test ? 'Đã trả lời' : 'Hoàn tất'} {s.done.length}/{s.total}
          {!s.test && (
            <>
              {' '}
              · {s.attempts} lượt thử · {s.queue.filter((i) => i.retry || i.group === 'retry').length}{' '}
              học lại
            </>
          )}
        </span>
        <div className="learn-actions">
          {!s.test && (
            <button disabled={!s.undo} onClick={() => change(undo)}>
              Hoàn tác
            </button>
          )}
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
        <Feedback app={app} input={lastInput} isActive={isActive} />
      ) : s.queue.length ? (
        <Exercise
          key={[s.id, s.attempts, s.queue[0].cardId, s.replacements].join(':')}
          {...{ app, isActive, keepInput, onCelebrate }}
        />
      ) : s.sentences.length ? (
        <Sentence key={s.sentences[0].wordId} app={app} onCelebrate={onCelebrate} />
      ) : (
        <Summary {...{ app, exit }} />
      )}
    </div>
  );
}
