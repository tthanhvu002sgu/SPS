import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Compass, Loader2, Network, Plus, RefreshCw, X } from 'lucide-react';
import { createFeed, wordKey } from '../utils/suggestions';
import { createPreviewQueue } from '../utils/suggestionDetails';
import { safeGetItem, safeParse, safeSetItem, STORAGE_KEYS } from '../utils/storage';
import './Suggestions.css';

function readHistory(day) {
  const data = safeParse(safeGetItem(STORAGE_KEYS.SUGGESTIONS_HISTORY), null);
  const today = Array.isArray(data?.today) ? data.today : [];
  const previous = Array.isArray(data?.previous) ? data.previous : [];
  if (data?.day === day) return { day, previous, today };
  return { day, previous: [...previous, ...today].slice(-100), today: [] };
}

export default function Suggestions({ words, seed, day, onAdd, onClose }) {
  const dialog = useRef(null);
  const list = useRef(null);
  const daily = !seed;
  // Freeze the source list while the user adds cards, so paging never starts over.
  const [history] = useState(() => readHistory(day));
  const [nextPage] = useState(() => createFeed(words, seed, day, daily ? history.previous : []));
  const [items, setItems] = useState([]);
  const [details, setDetails] = useState({});
  const previews = useRef(null);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [error, setError] = useState(false);
  const library = useMemo(() => new Map(words.map(w => [wordKey(w.word), w])), [words]);

  const load = useCallback(async () => {
    const queue = previews.current;
    const start = list.current.children.length;
    setLoading(true);
    setError(false);
    try {
      const page = await nextPage();
      queue.enqueue(page.items);
      setItems(current => [...current, ...page.items]);
      setMore(page.more);
      if (start && page.items.length) {
        requestAnimationFrame(() => list.current?.children[start]?.scrollIntoView({ block: 'start' }));
      }
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [nextPage]);

  useEffect(() => {
    const modal = dialog.current;
    const queue = createPreviewQueue((word, data, done) => {
      setDetails(current => ({ ...current, [word]: { ...data, done } }));
    });
    previews.current = queue;
    modal.showModal();
    const start = setTimeout(load, 0);
    return () => {
      clearTimeout(start);
      queue.close();
      modal.close();
    };
  }, [load]);

  useEffect(() => {
    if (!daily || !items.length) return;
    safeSetItem(STORAGE_KEYS.SUGGESTIONS_DAY, day);
    const today = [...new Set([...history.today, ...items.map(item => item.word)])].slice(-100);
    safeSetItem(STORAGE_KEYS.SUGGESTIONS_HISTORY, JSON.stringify({ ...history, today }));
  }, [daily, day, history, items]);

  function add(item) {
    if (library.has(item.word)) return;
    const data = details[item.word] || item;
    onAdd({
      word: item.word,
      wordType: item.wordType,
      meaning: data.meaning || item.meaning || '',
      phonetic: data.phonetic || '',
      viMeaning: data.viMeaning || '',
      example: data.example || '',
      tags: library.get(item.seed)?.tags || [],
    }, previews.current.lookup(item));
  }

  return (
    <dialog ref={dialog} className="modal-panel suggestions" aria-labelledby="suggestions-title"
      onCancel={onClose} onClick={e => { if (e.target === dialog.current) onClose(); }}>
      <header>
        <span className="suggestions-icon">{daily ? <Compass /> : <Network />}</span>
        <div>
          <h2 id="suggestions-title">{daily ? 'Gợi ý hôm nay' : `Từ liên quan đến “${seed}”`}</h2>
          <p className="text-muted">{items.length ? `${items.length} gợi ý · ${items.filter(item => library.has(item.word)).length} đã thêm` : 'Dựa trên các từ trong thư viện'}</p>
        </div>
        <button className="btn btn-outline" aria-label="Đóng gợi ý" onClick={onClose}><X size={18} /></button>
      </header>
      <div ref={list} className="suggestions-list" aria-busy={loading}>
        {items.map(item => {
          const saved = library.get(item.word);
          const preview = details[item.word];
          const data = preview || item;
          const vi = saved?.viMeaning || data.viMeaning;
          const meaning = saved?.meaning || data.meaning || item.meaning;
          const example = saved?.example || data.example;
          return (
            <article key={item.word}>
              <div>
                <h3>{item.word} <small>{saved?.phonetic || data.phonetic} {item.wordType}</small></h3>
                {vi && <p className="suggestion-vi">{vi}</p>}
                {meaning && <p lang="en">{meaning}</p>}
                {example && <p className="suggestion-example">{example}</p>}
                {!preview?.done && <small className="suggestion-progress"><Loader2 size={12} className="spin" /> Đang tải chi tiết…</small>}
                {saved?.collocations?.length > 0 && <p className="suggestion-phrases">{saved.collocations.join(' · ')}</p>}
                <span className="suggestions-relation">{item.relation} · {item.source}</span>
              </div>
              <button className="btn btn-outline" disabled={!!saved} onClick={() => add(item)}
                aria-label={`${saved ? 'Đã thêm' : 'Thêm'} ${item.word}`}>
                {saved ? <Check size={16} /> : <Plus size={16} />}
                <span>{saved ? 'Đã thêm' : 'Thêm'}</span>
              </button>
            </article>
          );
        })}
        {!error && !loading && !items.length && more && (
          <p className="suggestions-note text-muted">Chưa có kết quả cho nhóm này. Tải thêm để thử các từ khác.</p>
        )}
        {!error && !loading && !more && (daily || items.length < 5) && (
          <p className="suggestions-note text-muted">
            {items.length ? 'Đã hết gợi ý cho các từ này.' : 'Chưa tìm thấy từ mới phù hợp. Hãy thử một từ khác trong thư viện.'}
          </p>
        )}
      </div>
      <footer>
        <small className="text-muted">WordNet · Datamuse</small>
        {loading ? <span role="status"><Loader2 size={16} className="spin" /> Đang tìm từ…</span>
          : error ? <>
            <span role="alert">Không tải được gợi ý.</span>
            <button className="btn btn-outline" onClick={load}><RefreshCw size={15} /> Thử lại</button>
          </> : more ? (
            <button className="btn btn-primary" onClick={load}><ChevronDown size={16} /> Tải thêm 10 từ</button>
          ) : <button className="btn btn-outline" onClick={onClose}>Đóng</button>}
      </footer>
    </dialog>
  );
}
