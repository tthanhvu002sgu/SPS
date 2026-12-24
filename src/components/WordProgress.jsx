import QuickEdit from './QuickEdit';
import { useState } from 'react';
import { directions, status, wordStatus, probability, DAY } from '../utils/srs';
import { skills, formats } from '../utils/exercises';
import { normalize } from '../utils/profile';
import { savePhrase } from '../utils/session';
import { addContexts, fetchContexts } from '../utils/enrichVocab';

export function Phrase({ word, phrase, app }) {
  const [meaning, setMeaning] = useState('');
  const [example, setExample] = useState('');
  const saved = app.cards.find((c) => normalize(c.phrase) === normalize(phrase));
  if (saved)
    return (
      <div>
        <strong>{phrase}</strong> · {saved.meaning} {saved.example}
        {saved.wordId !== word.id && (
          <small>Đã lưu với {app.words.find((w) => w.id === saved.wordId)?.word}</small>
        )}
        <button onClick={() => app.launch({ free: true, cardId: saved.cardId })}>Luyện cụm</button>
      </div>
    );
  return (
    <details>
      <summary>{phrase} · Lưu thẻ riêng</summary>
      <label>
        Nghĩa cụm từ
        <input value={meaning} onChange={(e) => setMeaning(e.target.value)} />
      </label>
      <label>
        Ví dụ
        <input value={example} onChange={(e) => setExample(e.target.value)} />
      </label>
      <button
        onClick={() => app.change((p) => savePhrase(p, word, phrase, meaning, example, Date.now()))}
      >
        Lưu thẻ cụm từ
      </button>
    </details>
  );
}

export default function WordProgress({ app, word, cards }) {
  const [filter, setFilter] = useState('');
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState('front');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  async function collect() {
    setLoading(true);
    try {
      const rows = await fetchContexts(word);
      if (rows.length)
        app.change((p) => ({
          ...p,
          words: p.words.map((w) =>
            w.id === word.id && w.word === word.word ? addContexts(w, rows) : w,
          ),
        }));
      const count = (addContexts(word, rows).contexts?.length || 0) - (word.contexts?.length || 0);
      setMessage('Tìm được ' + count + ' câu mới.');
    } catch {
      setMessage('Không kết nối được với Tatoeba. Hãy thử lại.');
    } finally {
      setLoading(false);
    }
  }
  const hard = cards.some((c) => c.hard);
  const events = open
    ? app.events.filter((e) => e.wordId === word.id && (!filter || e.skill === filter)).reverse()
    : [];
  const phrases = [
    ...new Set(
      [...(word.collocations || []), ...cards.map((c) => c.phrase)]
        .map(normalize)
        .filter((t) => t.includes(' ')),
    ),
  ];
  return (
    <details className="learn word-history" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        {wordStatus(cards)}
        {hard ? ' · Khó nhớ' : ''} · Chi tiết & luyện riêng
      </summary>
      {open && (
        <>
          {word.memo && <p>{word.memo}</p>}
          {word.exampleVi && <p>{word.exampleVi}</p>}
          {cards.map((c) => {
            const chance = probability(c, app.now);
            return (
              <div key={c.cardId} className="learn-row">
                <span>
                  {c.phrase || directions[c.direction]} · {status(c)} · Quên {c.lapses} lần{' '}
                  {c.hard ? '· Khó nhớ' : ''}
                  <small>
                    Hạn {c.pending ? 'ngay' : c.dueDay || new Date(c.due).toLocaleString('vi-VN')}{' '}
                    {chance !== null ? ' · FSRS ' + Math.round(chance * 100) + '%' : ''}
                  </small>
                </span>
                <button onClick={() => app.launch({ free: true, cardId: c.cardId })}>Luyện thẻ</button>
              </div>
            );
          })}
          <div className="learn-actions">
            <select aria-label="Dạng bài" value={format} onChange={(e) => setFormat(e.target.value)}>
              {Object.entries(formats)
                .filter(([k]) => k !== 'sentence')
                .map(([k, v]) => (
                  <option value={k} key={k}>
                    {v}
                  </option>
                ))}
            </select>
            <button onClick={() => app.launch({ free: true, wordId: word.id, format })}>
              Luyện tự do
            </button>
            <QuickEdit {...{ app, word }} />
            <button onClick={() => app.ai(word.id)}>Mẹo AI</button>
            <button onClick={() => app.ai(word.id, 'example')}>Đổi ví dụ với AI</button>
            <button disabled={loading} onClick={collect}>
              {loading ? 'Đang tải…' : 'Tải thêm câu từ Tatoeba'}
            </button>
          </div>
          <small role="status">
            {message} {word.contexts?.length || 0} câu bổ sung để luyện điền từ và kiểm tra tuần.
          </small>
          {phrases.map((t) => (
            <Phrase key={t} phrase={t} word={word} app={app} />
          ))}
          <select aria-label="Lọc lịch sử" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">Mọi kỹ năng</option>
            {Object.entries(skills).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          {!events.length && <p>Chưa đủ dữ liệu</p>}
          {events.map((e) => (
            <p key={e.eventId}>
              {new Date(e.time).toLocaleString('vi-VN')} · {directions[e.direction]} ·{' '}
              {formats[e.format]} · {e.grade === 'Again' ? 'Quên' : e.grade}
              {e.reason ? ' · ' + e.reason : e.hinted ? ' · Có gợi ý' : ''} ·{' '}
              {e.method === 'auto' ? 'Tự động' : 'Tự chấm'}
              {e.novel && ' · Câu mới'}
              {e.responseMs > 0 && ' · ' + (e.responseMs / 1000).toFixed(1) + ' giây'}
              {e.confidence && ' · Tự tin ' + Math.round(e.confidence * 100) + '%'}
              <small>
                {e.mode === 'test'
                  ? 'Kiểm tra tuần'
                  : e.mode === 'free'
                    ? 'Tự do'
                    : e.mode === 'skill'
                      ? 'Bổ trợ'
                      : 'Theo lịch'}
                {(e.exposureGap ?? e.gap) != null
                  ? ' · Sau ' + ((e.exposureGap ?? e.gap) / DAY).toFixed(1) + ' ngày'
                  : ''}{' '}
                · Hạn {new Date(e.newDue).toLocaleDateString('vi-VN')}
              </small>
            </p>
          ))}
        </>
      )}
    </details>
  );
}
