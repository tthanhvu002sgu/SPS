import { Link } from 'react-router-dom';

const percent = (r) => (r.total ? Math.round((100 * r.correct) / r.total) + '%' : '—');
const fraction = (r) => (r.total ? r.correct + '/' + r.total : 'Chưa có lượt');

function Score({ label, value }) {
  return (
    <div className="memory-score">
      <span>{label}</span>
      <strong>{percent(value)}</strong>
      <small>{fraction(value)}</small>
    </div>
  );
}

function Rate({ label, value }) {
  return (
    <div className="memory-rate">
      <span>{label}</span>
      <progress aria-label={label} value={value.correct} max={value.total || 1} />
      <b>{percent(value)}</b>
      <small>{fraction(value)}</small>
    </div>
  );
}

export default function MemoryDashboard({ app, stats, visible, filters }) {
  const {
    recall,
    confidence,
    transfer,
    tests,
    delayed,
    efficiency,
    hints,
    trend,
    weak,
    passive,
    pairs,
    overconfident,
  } = stats.memory;
  const predicted = Math.round(confidence.prediction * 100);
  const actual = Math.round((100 * confidence.correct) / confidence.total);
  const roots = new Map(app.cards.filter((c) => c.direction === 'en').map((c) => [c.wordId, c.cardId]));
  const words = visible.filter((w) => weak.has(w.id));
  const queue = words.slice(0, app.settings.sessionSize).map((w) => ({
    wordId: w.id,
    cardId: roots.get(w.id),
    mode: 'free',
    format: 'cloze',
  }));
  return (
    <>
      <section className="memory-overview">
        <div className="learn-row">
          <h2>Trí nhớ của bạn</h2>
          <small>Luyện tập · Loại lượt thử lại</small>
        </div>
        <div className="memory-scores">
          <Score label="Tự truy xuất" value={recall} />
          <Score label="Sau 7 ngày" value={stats.retention[1]} />
          <Score label="Sau 30 ngày" value={stats.retention[2]} />
        </div>
        <small>
          Tự truy xuất tính lượt gợi nhớ, gõ từ, điền từ và cụm từ đúng mà không cần trợ giúp. Hai mốc
          sau tính lượt ôn theo lịch đầu ngày, gồm cả tự chấm, sau 6–8 và 28–32 ngày.
        </small>
        <div className="memory-breakdown">
          <Rate label="Đúng kể cả có gợi ý" value={stats.memory.assistedPractice} />
          <Rate label="Dùng gợi ý" value={hints} />
          <Rate label="Tự điền đúng câu mới" value={transfer} />
        </div>
        <details>
          <summary>Mức dùng gợi ý trong 4 tuần gần nhất</summary>
          <small>Chỉ tính những lượt có nút gợi ý. Mỗi hàng gồm 7 ngày.</small>
          {trend.map((t) => (
            <Rate
              key={t.from}
              label={
                t.from.slice(8) +
                '/' +
                t.from.slice(5, 7) +
                ' – ' +
                t.to.slice(8) +
                '/' +
                t.to.slice(5, 7)
              }
              value={t}
            />
          ))}
        </details>
        <div className="learn-grid memory-pair">
          <div>
            <h3>Tự tin và thực tế</h3>
            {confidence.total ? (
              <>
                <p>
                  Dự đoán <b>{predicted}%</b> · Đúng <b>{percent(confidence)}</b>
                </p>
                <small>
                  Trả lời đúng {fraction(confidence)} lượt đã dự đoán.{' '}
                  {predicted === actual
                    ? 'Dự đoán sát kết quả.'
                    : 'Bạn ước tính ' +
                      (predicted > actual ? 'cao' : 'thấp') +
                      ' hơn ' +
                      Math.abs(predicted - actual) +
                      ' điểm phần trăm.'}
                </small>
              </>
            ) : (
              <small>
                Chọn độ tự tin trước khi trả lời để so với kết quả ở các lượt không dùng gợi ý.
              </small>
            )}
          </div>
          <div>
            <h3>Từ còn nhớ mỗi phút</h3>
            {efficiency.total ? (
              <>
                <p>
                  <b>{(efficiency.correct / efficiency.minutes).toFixed(2)}</b> từ/phút ·{' '}
                  {fraction(efficiency)} từ
                </p>
                <small>
                  {efficiency.minutes.toFixed(2)} phút trả lời đã đo trước lượt gợi nhớ, gõ hoặc điền gần
                  nhất sau 6–8 ngày của mỗi từ.
                </small>
              </>
            ) : (
              <small>Cần có thời gian luyện đã đo và lượt tự trả lời sau 6–8 ngày.</small>
            )}
          </div>
        </div>
      </section>
      <section>
        <div className="learn-row">
          <h2>Kiểm tra trí nhớ tuần</h2>
          <Link to="/study">Mở tab Học</Link>
        </div>
        <small>
          Chỉ tính câu mới trong bài kiểm tra không trợ giúp. Khoảng cách tính từ lần trả lời gần nhất
          của từ ở mọi chế độ.
        </small>
        <Rate label="Tất cả các mốc" value={tests} />
        {delayed.map((r) => (
          <Rate key={r.label} label={'Sau ' + r.label} value={r} />
        ))}
      </section>
      {!!words.length && (
        <section>
          <div className="learn-row">
            <h2>{words.length} từ cần củng cố</h2>
            <button className="primary" onClick={() => app.launch({ ...filters, skip: true }, queue)}>
              Luyện điểm yếu · {queue.length} từ
            </button>
          </div>
          <small>
            Ưu tiên từ sai hoặc cần trợ giúp cho đến khi bạn tự nhớ được ở lượt mới. Luyện tự do không
            đổi lịch ôn.
          </small>
          {!!overconfident && <p>{overconfident} từ bạn rất chắc nhưng trả lời sai.</p>}
          {!!passive && <p>{passive} từ nhận diện đúng nhưng còn khó dùng trong câu.</p>}
          <details>
            <summary>Xem từ và lý do</summary>
            {words.map((w) => (
              <div key={w.id} className="learn-row">
                <strong>{w.word}</strong>
                <span>{weak.get(w.id)}</span>
              </div>
            ))}
          </details>
        </section>
      )}
      {!!pairs.length && (
        <details>
          <summary>{pairs.length} cặp dễ nhầm trong các lỗi đã lưu</summary>
          {pairs.map(([pair, n]) => (
            <div key={pair} className="learn-row">
              <strong>{pair}</strong>
              {n} lần
            </div>
          ))}
        </details>
      )}
    </>
  );
}
