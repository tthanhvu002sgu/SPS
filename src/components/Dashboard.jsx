import { useState } from 'react';
import { matches } from '../utils/session';
import { localDay, calibrate } from '../utils/srs';
import { report, performanceBySkill, byWord } from '../utils/reports';
import WordProgress from './WordProgress';
import MemoryDashboard from './MemoryDashboard';

const ratio = ({ correct, total }) =>
  total ? Math.round((correct / total) * 100) + '% · ' + correct + '/' + total : 'Chưa đủ dữ liệu';

export function Filters({ app, filters, setFilters }) {
  return (
    <div className="learn-fields">
      <label>
        Thư mục
        <select
          value={filters.folder?.id || 'default'}
          onChange={(e) =>
            setFilters({ ...filters, folder: app.folders.find((f) => f.id === e.target.value) })
          }
        >
          {app.folders.map((f) => (
            <option key={f.id} value={f.id}>
              {f.isDefault ? 'Tất cả' : f.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Chủ đề
        <select value={filters.tag || ''} onChange={(e) => setFilters({ ...filters, tag: e.target.value })}>
          <option value="">Tất cả</option>
          {app.topics.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
    </div>
  );
}
export default function Dashboard({ app }) {
  const [filters, setFilters] = useState({});
  const [mode, setMode] = useState('scheduled');
  const visible = app.words.filter((w) => matches(w, filters.folder, filters.tag));
  const cards = byWord(app.cards);
  const stats = report(app.profile, app.now, visible);
  const model = calibrate(app.events);
  const activity = new Map(Object.entries(app.reviewHistory).map(([day, h]) => [day, { ...h, free: 0 }]));
  for (const e of app.events) {
    const row = activity.get(e.day) || { total: 0, correct: 0, free: 0 };
    if (e.mode === 'test') row.test = (row.test || 0) + 1;
    else if (e.mode === 'free') row.free++;
    else {
      row.total++;
      row.correct += Number(e.correct);
    }
    activity.set(e.day, row);
  }
  const max = Math.max(1, ...stats.forecast.map((f) => f.due));
  return (
    <div className="learn learn-scroll">
      <div className="learn-row">
        <h1>Tiến độ</h1>
        <strong>Chuỗi {app.streak} ngày</strong>
      </div>
      <Filters {...{ app, filters, setFilters }} />
      <MemoryDashboard {...{ app, stats, visible, filters }} />
      <section>
        <h2>
          {visible.length} từ · {stats.due} thẻ cần ôn
        </h2>
        <div className="metrics">
          {Object.entries(stats.states).map(([label, n]) => (
            <div key={label}>
              <strong>{n}</strong>
              {label}
            </div>
          ))}
        </div>
        <p>{stats.mature} từ lần đầu đạt Nhớ lâu trong tháng này.</p>
      </section>
      <section>
        <h2>Lịch ôn 7 ngày</h2>
        <p>Nợ cũ {stats.debt} thẻ. Dự báo sẽ thay đổi sau khi học.</p>
        <div className="forecast">
          {stats.forecast.map((f) => (
            <div key={f.day}>
              <strong>{f.due}</strong>
              <span style={{ height: Math.max(2, (60 * f.due) / max) }} />
              {f.day === localDay(app.now) ? 'Nay' : f.day.slice(8) + '/' + f.day.slice(5, 7)}
              <small>{f.limit}</small>
              <b>{f.overflow ? '+' + f.overflow : '–'}</b>
            </div>
          ))}
        </div>
        <small>
          Từ trên xuống · Số thẻ đến hạn, ngày, hạn mức ôn còn lại và số vượt mức (gồm nợ cũ hôm nay).
        </small>
      </section>
      <div className="learn-grid">
        <section>
          <h2>Nhớ đúng khi ôn theo lịch</h2>
          <small>Lượt đầu ngày, theo số ngày tròn từ lần trả lời trước của từ. Dữ liệu cũ dùng lần ôn trước của thẻ.</small>
          {stats.retention.map((r) => (
            <div key={r.label} className="learn-row">
              {r.label}
              <strong>{ratio(r)}</strong>
            </div>
          ))}
          <small>
            FSRS {model.decay ? 'cá nhân hóa' : 'mặc định'} · {model.samples} lượt có dữ liệu dự báo{' '}
            {model.loss != null
              ? ' · Sai số kiểm tra ' + model.baseline.toFixed(4) + ' → ' + model.loss.toFixed(4)
              : ''}
          </small>
        </section>
        <section>
          <h2>Kỹ năng</h2>
          <select aria-label="Chế độ học" value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="scheduled">Theo lịch</option>
            <option value="skill">Bổ trợ</option>
            <option value="free">Tự do</option>
            <option value="test">Kiểm tra tuần</option>
          </select>
          <table>
            <thead>
              <tr>
                <th>Kỹ năng</th>
                <th>Tự chấm</th>
                <th>Tự động</th>
              </tr>
            </thead>
            <tbody>
              {performanceBySkill(stats.events.filter((e) => e.mode === mode)).map((r) => (
                <tr key={r.label}>
                  <td>{r.label}</td>
                  {r.results.map((v, i) => (
                    <td key={i}>{ratio(v)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
      <details>
        <summary>Hoạt động toàn thư viện theo ngày</summary>
        <table>
          <thead>
            <tr>
              <th>Ngày</th>
              <th>Đúng / lượt học</th>
              <th>Luyện tự do</th>
              <th>Kiểm tra</th>
            </tr>
          </thead>
          <tbody>
            {[...activity.keys()]
              .sort()
              .reverse()
              .map((day) => {
                const row = activity.get(day);
                return (
                  <tr key={day}>
                    <td>{day}</td>
                    <td>
                      {row.correct || 0}/{row.total}
                    </td>
                    <td>{row.free}</td>
                    <td>{row.test || 0}</td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </details>
      <section>
        <div className="learn-row">
          <h2>{stats.hard.length} từ khó nhớ</h2>
          {!!stats.hard.length && (
            <button onClick={() => app.launch({ ...filters, hard: true, free: true })}>Luyện từ khó</button>
          )}
        </div>
        {stats.hard.map((word) => (
          <div key={word.id}>
            <strong>{word.word}</strong> · {word.viMeaning}
            <WordProgress app={app} word={word} cards={cards.get(word.id)} />
          </div>
        ))}
      </section>
    </div>
  );
}
