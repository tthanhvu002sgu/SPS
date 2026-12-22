import { useState } from 'react';
import { enrichSingleWord } from '../utils/enrichVocab';
import { normalizeCollocations } from '../utils/tags';

export default function QuickEdit({ app, word }) {
  const [draft, setDraft] = useState(null);
  const [loading, setLoading] = useState(false);
  if (!draft)
    return (
      <button onClick={() => setDraft({ ...word, collocations: word.collocations.join('\n') })}>
        Sửa từ
      </button>
    );
  async function lookup() {
    setLoading(true);
    try {
      const data = await enrichSingleWord({
        ...draft,
        collocations: normalizeCollocations(draft.collocations),
      });
      setDraft({ ...data, collocations: data.collocations.join('\n') });
    } catch {
      alert('Không tra được từ. Bạn vẫn có thể sửa thủ công.');
    } finally {
      setLoading(false);
    }
  }
  return (
    <fieldset className="quick-edit" disabled={loading}>
      {Object.entries({
        word: 'Từ',
        phonetic: 'Phiên âm',
        viMeaning: 'Nghĩa tiếng Việt',
        meaning: 'Định nghĩa',
        example: 'Ví dụ',
        collocations: 'Cụm từ',
        memo: 'Mẹo ghi nhớ',
      }).map(([key, label]) => (
        <label key={key}>
          {label}
          <textarea
            rows={key === 'word' || key === 'phonetic' ? 1 : 2}
            value={draft[key] || ''}
            onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
          />
        </label>
      ))}
      <div className="learn-actions">
        <button onClick={lookup}>{loading ? 'Đang tra…' : 'Tra dữ liệu thiếu'}</button>
        <button
          disabled={!draft.word.trim()}
          className="primary"
          onClick={() => {
            app.updateWord({
              ...draft,
              word: draft.word.trim(),
              exampleVi: draft.example === word.example ? word.exampleVi : '',
            });
            setDraft(null);
          }}
        >
          Lưu thay đổi
        </button>
        <button onClick={() => setDraft(null)}>Hủy</button>
        <button
          onClick={() => {
            if (confirm('Xóa từ này cùng các thẻ và lịch sử của từ?')) app.deleteWord(word.id);
          }}
        >
          Xóa từ
        </button>
      </div>
    </fieldset>
  );
}
