import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { addContexts, fetchContexts } from '../utils/enrichVocab';
import { weeklyPlan, testSize } from '../utils/weekly';
import { DAY } from '../utils/srs';

export function WeeklyTest({ app, filters }) {
  const { profile, now, launch, change } = app;
  const { queue, missing, next, eligible } = useMemo(
    () => weeklyPlan(profile, now, filters),
    [profile, now, filters],
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function collect() {
    setBusy(true);
    const found = new Map();
    let failed = 0;
    try {
      for (let i = 0; i < missing.length; i += 3) {
        setMessage('Đang tìm câu cho từ ' + (i + 1) + ' / ' + missing.length);
        await Promise.all(
          missing.slice(i, i + 3).map(async (word) => {
            try {
              found.set(word.id, { word: word.word, rows: await fetchContexts(word) });
            } catch {
              failed++;
            }
          }),
        );
      }
      const time = Date.now();
      let n = 0;
      if (found.size)
        change((p) => ({
          ...p,
          words: p.words.map((w) => {
            const result = found.get(w.id);
            if (!result || result.word !== w.word) return w;
            const updated = addContexts(w, result.rows);
            n += (updated.contexts?.length || 0) - (w.contexts?.length || 0);
            return { ...updated, contextLookup: time };
          }),
        }));
      setMessage(
        'Tìm được ' +
          n +
          ' câu mới.' +
          (failed ? ' Không kết nối được cho ' + failed + ' từ. Hãy thử lại.' : ''),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="weekly">
      <div className="learn-row">
        <h2>Kiểm tra trí nhớ tuần</h2>
        {next ? (
          <Link to="/progress">Xem tiến độ</Link>
        ) : (
          <strong>
            {queue.length} / {testSize} câu
          </strong>
        )}
      </div>
      {next ? (
        <p>Đã hoàn thành. Lượt tiếp theo mở lúc {new Date(next).toLocaleString('vi-VN')}.</p>
      ) : (
        <>
          <p>
            Điền từ vào câu mới, không gợi ý hay AI. Mỗi từ chỉ thử một lần. Xem đáp án khi kết thúc. Kết
            quả tách riêng khỏi lịch ôn.
          </p>
          {!eligible && (
            <small>Cần ít nhất một từ đã học trong nhóm này và chưa luyện lại trong 24 giờ qua.</small>
          )}
          {!!missing.length && (
            <small>
              Có {missing.length} từ cần thêm câu mới. Khi chọn tải, app chỉ gửi từ tiếng Anh đến Tatoeba
              và lưu câu trên máy.
            </small>
          )}
          <div className="learn-actions">
            {!!queue.length && (
              <button
                className="primary"
                disabled={busy}
                onClick={() => launch({ ...filters, skip: true }, queue)}
              >
                Kiểm tra · {queue.length} câu
              </button>
            )}
            {!!missing.length && (
              <button disabled={busy} onClick={collect}>
                Tải thêm câu mới
              </button>
            )}
          </div>
          {message && <small role="status">{message}</small>}
        </>
      )}
    </section>
  );
}

export function Source({ word, sentence }) {
  const source = word.contextSources?.[sentence];
  if (!Number.isInteger(source?.id)) return null;
  return (
    <small>
      <a target="_blank" rel="noreferrer" href={'https://tatoeba.org/en/sentences/show/' + source.id}>
        Tatoeba #{source.id}
      </a>{' '}
      · {String(source.owner || 'Ẩn danh')} · {String(source.license || '')}
    </small>
  );
}

export function RecallMilestone({ events }) {
  const recalled = events.filter(
    (e) => e.independent && ['reverse', 'type', 'cloze'].includes(e.format),
  );
  const days = [30, 7, 1].find((d) => recalled.some((e) => e.exposureGap >= d * DAY));
  if (!days) return null;
  const words = new Set(recalled.filter((e) => e.exposureGap >= days * DAY).map((e) => e.wordId));
  return (
    <p className="recall-milestone">
      Bạn vẫn tự nhớ được <strong>{words.size} từ</strong> sau ít nhất {days} ngày.
    </p>
  );
}

export function TestSummary({ app, events, exit }) {
  const correct = events.filter((e) => e.independent).length;
  return (
    <section>
      <small>Kiểm tra trí nhớ tuần</small>
      <h1>
        {correct}/{events.length} câu đúng
      </h1>
      <RecallMilestone events={events} />
      <p>Đáp án bên dưới là từ gốc trong câu. Lịch ôn không thay đổi.</p>
      {events.map((e) => {
        const word = app.words.find((w) => w.id === e.wordId);
        return (
          <div key={e.eventId} className="test-result">
            <small>
              {e.correct ? 'Đúng' : 'Chưa đúng'} · Sau {Math.floor(e.exposureGap / DAY)} ngày
            </small>
            <p>
              {e.prompt.split('___')[0]}
              <mark>{e.expected}</mark>
              {e.prompt.split('___')[1]}
            </p>
            <small>
              {word.word} · {word.viMeaning}
              {e.error && ' · Bạn đã nhập “' + e.error + '”'}
            </small>
            <Source word={word} sentence={e.prompt.replace('___', () => e.expected)} />
          </div>
        );
      })}
      <div className="learn-actions">
        <button className="primary" onClick={exit}>
          Kết thúc
        </button>
        <Link to="/progress" onClick={exit}>
          Xem tiến độ
        </Link>
      </div>
    </section>
  );
}
