import WordProgress from './WordProgress';
import {statusNames,isDue,status} from '../utils/srs';
import {matches} from '../utils/session';
import {byWord} from '../utils/reports';
import { useState, useMemo } from 'react';
import { Edit2, Trash2, Save, X, Search as SearchIcon, ChevronLeft, ChevronRight, Folder, Settings2, SlidersHorizontal, Download, Sparkles, Layers, Plus, Compass, Network } from 'lucide-react';
import './WordList.css';
import AddWord from './AddWord';
import FolderManagerModal from './FolderManagerModal';
import DataModal from './DataModal';
import EnrichModal from './EnrichModal';
import { isWordType, isStatusTag } from '../utils/tags';
import { formatLineBreaks } from '../utils/formatText';

const WordList = ({
  onSuggest,app,
  words,
  settings,
  topics,
  folders = [],
  addTopic,
  addFolder,
  updateFolder,
  deleteFolder,
  updateWord,
  batchUpdateWords,
  deleteWord,
  addWord,
  addWords,
  importData,
  importSnapshot,
  getFullSnapshotForBackup
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({ word: '', meaning: '', viMeaning: '', example: '', collocations: '', phonetic: '', wordType: '', tags: [] });
  const [currentPage, setCurrentPage] = useState(1);
  const [chosenTag, setFilterTag] = useState('');
  const [chosenType, setFilterType] = useState('');
  const [filterStatus, setFilterStatus] = useState(''); // '', due, mastered, new
  const [filterMissing, setFilterMissing] = useState(''); // '', 'meaning', 'example', 'phonetic', 'collocations'
  const [activeFolderId, setActiveFolderId] = useState('default');
  const [isAddOpen, setIsAddOpen] = useState(words.length === 0);
  const [showFolderManager, setShowFolderManager] = useState(false);
  const [showDataModal, setShowDataModal] = useState(false);
  const [showEnrichModal, setShowEnrichModal] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const ITEMS_PER_PAGE = 15;

  const availableTags = useMemo(() => {
    const set = new Set();
    words.forEach((w) => {
      (w.tags || []).forEach((t) => {
        if (t && typeof t === 'string' && t.trim()) {
          const trimmed = t.trim();
          if (!isWordType(trimmed) && !isStatusTag(trimmed)) {
            set.add(trimmed);
          }
        }
      });
    });
    return Array.from(set).sort();
  }, [words]);

  const filterTag=availableTags.includes(chosenTag)?chosenTag:'';

  const availableTypes = useMemo(() => {
    const set = new Set();
    words.forEach((w) => {
      if (w.wordType && typeof w.wordType === 'string' && w.wordType.trim()) {
        set.add(w.wordType.trim());
      }
    });
    return Array.from(set).sort();
  }, [words]);

  const filterType=availableTypes.includes(chosenType)?chosenType:'';

  const {now,cards}=app;
  const index=useMemo(()=>byWord(cards),[cards]);
  const filteredWords = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();

    const activeFolder = folders.find(f => f.id === activeFolderId);

    return words.filter((w) => {
      if(!matches(w,activeFolder,filterTag))return false;
      if(filterType && w.wordType!==filterType)return false;
      const list=index.get(w.id);
      if(filterStatus==='due'&&!list.some(c=>isDue(c,now)&& (c.state!==0||c.direction!=='en')))return false;
      if(filterStatus==='hard'&&!list.some(c=>c.hard))return false;
      if(statusNames.includes(filterStatus)&&!list.some(c=>status(c)===filterStatus))return false;

      if (filterMissing === 'meaning' && (w.meaning || w.viMeaning)) return false;
      if (filterMissing === 'example' && w.example) return false;
      if (filterMissing === 'phonetic' && w.phonetic) return false;
      if (filterMissing === 'collocations' && w.collocations && w.collocations.length > 0) return false;

      if (!q) return true;
      return (
        w.word.toLowerCase().includes(q) ||
        (w.meaning && w.meaning.toLowerCase().includes(q)) ||
        (w.viMeaning && w.viMeaning.toLowerCase().includes(q)) ||
        (w.collocations && w.collocations.join(' ').toLowerCase().includes(q)) ||
        (w.tags && w.tags.join(' ').toLowerCase().includes(q)) ||
        (w.wordType && w.wordType.toLowerCase().includes(q))
      );
    });
  }, [words, searchTerm, filterTag, filterType, filterStatus, filterMissing, activeFolderId, folders,index,now]);

  const totalItems = filteredWords.length;
  const totalPages = Math.ceil(totalItems / ITEMS_PER_PAGE) || 1;
  const activePage = Math.min(currentPage, totalPages);
  const startIndex = (activePage - 1) * ITEMS_PER_PAGE;
  const endIndex = startIndex + ITEMS_PER_PAGE;
  const paginatedWords = filteredWords.slice(startIndex, endIndex);

  const getPageNumbers = () => {
    const pages = [];
    const maxVisiblePages = 5;

    if (totalPages <= maxVisiblePages) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      let start = Math.max(2, activePage - 1);
      let end = Math.min(totalPages - 1, activePage + 1);
      if (activePage <= 2) end = 4;
      else if (activePage >= totalPages - 1) start = totalPages - 3;
      if (start > 2) pages.push('...');
      for (let i = start; i <= end; i++) pages.push(i);
      if (end < totalPages - 1) pages.push('...');
      pages.push(totalPages);
    }
    return pages;
  };

  const startEdit = (word) => {
    setEditingId(word.id);
    setEditForm({
      memo:word.memo||'',answers:(word.answers||[]).join(', '),
      word: word.word,
      phonetic: word.phonetic || '',
      meaning: word.meaning || '',
      viMeaning: word.viMeaning || '',
      example: word.example || '',
      collocations: Array.isArray(word.collocations) ? word.collocations.join('\n') : (word.collocations || ''),
      wordType: word.wordType || '',
      tags: word.tags || [],
    });
  };

  const cancelEdit = () => setEditingId(null);

  const handleSave = (id) => {
    const originalWord = words.find((w) => w.id === id);
    if (originalWord) {
      const parsedCollocations = (editForm.collocations || '')
        .split(/[\n,;•·|]+/)
        .map((c) => c.trim())
        .filter(Boolean);

      updateWord({
        ...originalWord,
        memo:editForm.memo, answers:editForm.answers.split(/[,;\n]/).map(v=>v.trim()).filter(Boolean),
        word: editForm.word.trim()||originalWord.word,
        phonetic: editForm.phonetic,
        meaning: editForm.meaning,
        viMeaning: editForm.viMeaning,
        example: editForm.example,
        exampleVi: originalWord.example===editForm.example?originalWord.exampleVi:'',
        collocations: parsedCollocations,
        wordType: editForm.wordType,
        tags: editForm.tags,
      });
    }
    setEditingId(null);
  };

  const handleDelete = (id) => {
    if (window.confirm('Bạn có chắc muốn xóa từ này?')) {
      deleteWord(id);
    }
  };

  const resetFilters = () => {
    setFilterTag('');
    setFilterType('');
    setFilterStatus('');
    setFilterMissing('');
    setSearchTerm('');
    setCurrentPage(1);
  };

  const activeDropdownCount = [filterStatus, filterType, filterMissing].filter(Boolean).length;
  const hasActiveFilters = Boolean(filterStatus || filterType || filterTag || filterMissing || searchTerm);

  return (
    <div className="lib-shell">
      {/* 1. Editorial Header */}
      <div className="lib-header">
        <div className="lib-header-left">
          <h2 className="lib-title">Thư viện từ</h2>
          <span className="lib-count">{totalItems.toLocaleString()} từ</span>

          <div className="lib-folder-group">
            <Folder size={13} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
            <select
              value={activeFolderId}
              onChange={(e) => {
                setActiveFolderId(e.target.value);
                setCurrentPage(1);
              }}
              aria-label="Chọn thư mục"
              className="lib-folder-select"
            >
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setShowFolderManager(true)}
              className="lib-folder-btn"
              title="Quản lý thư mục"
              aria-label="Quản lý thư mục"
            >
              <Settings2 size={13} />
            </button>
          </div>
        </div>

        <div className="lib-header-actions">
          <button
            type="button"
            onClick={() => setShowEnrichModal(true)}
            className="lib-btn"
            title="Tự động điền 3 Collocations, ví dụ và nghĩa tiếng Việt"
          >
            <Sparkles size={14} />
            <span>Điền dữ liệu</span>
          </button>

          <button
            type="button"
            onClick={() => setShowDataModal(true)}
            className="lib-btn"
            title="Nhập / Xuất dữ liệu"
          >
            <Download size={14} />
            <span>Dữ liệu</span>
          </button>

          {words.length > 0 && (
            <button
              type="button"
              className="lib-btn"
              onClick={() => onSuggest('')}
            >
              <Compass size={14} />
              <span>Gợi ý hôm nay</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsAddOpen((prev) => !prev)}
            className={`lib-btn ${isAddOpen ? '' : 'lib-btn-primary'}`}
          >
            <Plus
              size={14}
              style={{
                transform: isAddOpen ? 'rotate(45deg)' : 'none',
                transition: 'transform 0.2s ease',
              }}
            />
            <span>{isAddOpen ? 'Đóng' : 'Thêm từ'}</span>
          </button>
        </div>
      </div>

      {/* 2. Collapsible Add Word Section */}
      {isAddOpen && (
        <div className="animate-fade-in" style={{ flexShrink: 0 }}>
          <AddWord
            words={words}
            settings={settings}
            topics={topics}
            addTopic={addTopic}
            onUpdateWord={updateWord}
            onAdd={addWord}
            onAddWords={addWords}
            onClose={() => setIsAddOpen(false)}
          />
        </div>
      )}

      {/* 3. Unified Search, Collapsible Filters & Topic Chips */}
      <div className="lib-controls">
        <div className="lib-search-row">
          <div className="lib-search-wrap">
            <SearchIcon size={15} className="lib-search-icon" />
            <input
              type="text"
              name="vocab_search_field"
              autoComplete="off"
              spellCheck="false"
              className="lib-search-input"
              placeholder="Tìm từ vựng, nghĩa, collocation..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setCurrentPage(1);
                }}
                className="lib-search-clear"
                aria-label="Xóa từ khóa"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowFilters((prev) => !prev)}
            className={`lib-btn ${showFilters || activeDropdownCount > 0 ? 'lib-btn-active' : ''}`}
            aria-expanded={showFilters}
          >
            <SlidersHorizontal size={14} />
            <span>Bộ lọc</span>
            {activeDropdownCount > 0 && (
              <span className="lib-filter-badge">{activeDropdownCount}</span>
            )}
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="lib-btn lib-btn-danger-ghost"
            >
              <X size={13} />
              <span>Đặt lại</span>
            </button>
          )}
        </div>

        {showFilters && (
          <div className="lib-filter-drawer animate-fade-in">
            <div className="lib-filter-field">
              <label className="lib-filter-label" htmlFor="lib-filter-status">Trạng thái</label>
              <select
                id="lib-filter-status"
                value={filterStatus}
                onChange={(e) => {
                  setFilterStatus(e.target.value);
                  setCurrentPage(1);
                }}
                className={`lib-filter-select ${filterStatus ? 'is-active' : ''}`}
              >
                <option value="">Tất cả</option>
                <option value="due">Đến hạn ôn tập</option>
                {statusNames.map((label) => (
                  <option key={label} value={label}>{label}</option>
                ))}
                <option value="hard">Khó nhớ</option>
              </select>
            </div>

            <div className="lib-filter-field">
              <label className="lib-filter-label" htmlFor="lib-filter-type">Từ loại</label>
              <select
                id="lib-filter-type"
                value={filterType}
                onChange={(e) => {
                  setFilterType(e.target.value);
                  setCurrentPage(1);
                }}
                className={`lib-filter-select ${filterType ? 'is-active' : ''}`}
              >
                <option value="">Tất cả</option>
                {availableTypes.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>

            <div className="lib-filter-field">
              <label className="lib-filter-label" htmlFor="lib-filter-missing">Dữ liệu</label>
              <select
                id="lib-filter-missing"
                value={filterMissing}
                onChange={(e) => {
                  setFilterMissing(e.target.value);
                  setCurrentPage(1);
                }}
                className={`lib-filter-select ${filterMissing ? 'is-warning' : ''}`}
              >
                <option value="">Đầy đủ / Tất cả</option>
                <option value="collocations">Thiếu Collocations</option>
                <option value="meaning">Thiếu nghĩa</option>
                <option value="example">Thiếu câu ví dụ</option>
                <option value="phonetic">Thiếu phiên âm</option>
              </select>
            </div>
          </div>
        )}

        {availableTags.length > 0 && (
          <div className="lib-topics">
            <button
              type="button"
              className={`lib-topic-chip ${!filterTag ? 'is-active' : ''}`}
              onClick={() => {
                setFilterTag('');
                setCurrentPage(1);
              }}
            >
              Tất cả
            </button>
            {availableTags.map((t) => (
              <button
                key={t}
                type="button"
                className={`lib-topic-chip ${filterTag === t ? 'is-active' : ''}`}
                onClick={() => {
                  setFilterTag(filterTag === t ? '' : t);
                  setCurrentPage(1);
                }}
              >
                #{t}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 4. Vocabulary Word List */}
      <div className="lib-list no-scrollbar">
        {paginatedWords.length === 0 ? (
          <div className="lib-empty">
            <p style={{ fontWeight: 600, fontSize: '1rem', marginBottom: '0.35rem' }}>
              {words.length === 0 ? 'Thư viện trống' : 'Không tìm thấy từ vựng phù hợp'}
            </p>
            <p className="text-muted" style={{ fontSize: '0.85rem', maxWidth: '400px', margin: '0 auto' }}>
              {words.length === 0
                ? 'Bấm nút "Thêm từ" ở góc trên để bắt đầu thêm từ mới hoặc nhập file Excel/CSV.'
                : 'Thử điều chỉnh bộ lọc hoặc xóa từ khóa tìm kiếm để xem các từ khác.'}
            </p>
          </div>
        ) : (
          paginatedWords.map((word) => (
            <div
              key={word.id}
              className="lib-card animate-fade-in"
            >
              {editingId === word.id ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                    <input
                      type="text"
                      className="input-field"
                      value={editForm.word}
                      onChange={(e) => setEditForm({ ...editForm, word: e.target.value })}
                      placeholder="Từ vựng"
                    />
                    <input
                      type="text"
                      className="input-field"
                      value={editForm.phonetic}
                      onChange={(e) => setEditForm({ ...editForm, phonetic: e.target.value })}
                      placeholder="Phiên âm (vd: /həˈləʊ/)"
                    />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                    <input
                      type="text"
                      className="input-field"
                      value={editForm.viMeaning}
                      onChange={(e) => setEditForm({ ...editForm, viMeaning: e.target.value })}
                      placeholder="Nghĩa tiếng Việt"
                    />
                    <input
                      type="text"
                      className="input-field"
                      value={editForm.meaning}
                      onChange={(e) => setEditForm({ ...editForm, meaning: e.target.value })}
                      placeholder="Định nghĩa tiếng Anh"
                    />
                  </div>
                  <input className="input-field" placeholder="Mẹo ghi nhớ" value={editForm.memo} onChange={e=>setEditForm({...editForm,memo:e.target.value})}/>
                  <input className="input-field" placeholder="Đáp án và dạng biến đổi đã xác nhận, cách nhau bằng dấu phẩy" value={editForm.answers} onChange={e=>setEditForm({...editForm,answers:e.target.value})}/>
                  <textarea
                    className="input-field"
                    value={editForm.collocations}
                    onChange={(e) => setEditForm({ ...editForm, collocations: e.target.value })}
                    placeholder="3 Collocations tiếng Anh (mỗi cụm 1 dòng hoặc cách nhau dấu phẩy)"
                    rows={2}
                    style={{ resize: 'vertical' }}
                  />
                  <textarea
                    className="input-field"
                    value={editForm.example}
                    onChange={(e) => setEditForm({ ...editForm, example: e.target.value })}
                    placeholder="Câu ví dụ"
                    rows={2}
                    style={{ resize: 'vertical' }}
                  />
                  <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                    <button onClick={cancelEdit} className="btn btn-outline" style={{ padding: '0.35rem 0.8rem', fontSize: '0.8rem' }}>
                      <X size={13} /> Hủy
                    </button>
                    <button
                      onClick={() => handleSave(word.id)}
                      className="btn btn-primary"
                      style={{ padding: '0.35rem 0.8rem', fontSize: '0.8rem' }}
                    >
                      <Save size={13} /> Lưu
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Top row: Word + Phonetic + Type | Ghost Actions */}
                  <div className="lib-card-top">
                    <div className="lib-word-head">
                      <h3 className="lib-word-term">{word.word}</h3>
                      {word.phonetic && (
                        <span className="lib-word-phonetic">{word.phonetic}</span>
                      )}
                      {word.wordType && (
                        <span className="lib-word-type">{word.wordType}</span>
                      )}
                    </div>

                    <div className="lib-card-actions">
                      <button
                        type="button"
                        onClick={() => onSuggest(word.word)}
                        className="lib-icon-btn lib-icon-btn-accent"
                        title="Gợi ý 5 từ liên quan"
                        aria-label={`Gợi ý 5 từ liên quan đến ${word.word}`}
                      >
                        <Network size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => startEdit(word)}
                        className="lib-icon-btn"
                        title="Sửa từ"
                        aria-label={`Sửa từ ${word.word}`}
                      >
                        <Edit2 size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(word.id)}
                        className="lib-icon-btn lib-icon-btn-danger"
                        title="Xóa từ"
                        aria-label={`Xóa từ ${word.word}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  {/* Body: Meanings, Collocations, Example */}
                  {word.viMeaning && (
                    <p className="lib-meaning-vi preserve-newlines">
                      {formatLineBreaks(word.viMeaning)}
                    </p>
                  )}

                  {word.meaning && (
                    <p className="lib-meaning-en preserve-newlines">
                      {formatLineBreaks(word.meaning)}
                    </p>
                  )}

                  {word.collocations && word.collocations.length > 0 && (
                    <div className="lib-collocations">
                      <span className="lib-collocations-label">
                        <Layers size={11} /> Collocations:
                      </span>
                      {word.collocations.map((c, i) => (
                        <span key={i} className="badge-pastel badge-pastel-green">
                          {c}
                        </span>
                      ))}
                    </div>
                  )}

                  {word.example && (
                    <p className="lib-example preserve-newlines">
                      &ldquo;{formatLineBreaks(word.example)}&rdquo;
                    </p>
                  )}

                  {/* Footer: Subtle progress toggle + understated topic tags */}
                  <div className="lib-card-footer">
                    <div className="lib-card-progress">
                      <WordProgress app={app} word={word} cards={index.get(word.id)} />
                    </div>
                    {word.tags && word.tags.length > 0 && (
                      <div className="lib-card-tags">
                        {word.tags.map((t) => (
                          <span key={t} className="lib-tag-pill">
                            #{t}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          ))
        )}
      </div>

      {/* 5. Minimalist Pagination Bar */}
      {totalPages > 1 && (
        <div className="lib-pagination">
          <span className="text-muted" style={{ fontSize: '0.78rem' }}>
            Hiển thị <strong>{startIndex + 1}-{Math.min(endIndex, totalItems)}</strong> /{' '}
            <strong>{totalItems.toLocaleString()}</strong> từ
          </span>

          <div style={{ display: 'flex', gap: '0.2rem', alignItems: 'center' }}>
            <button
              onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
              disabled={activePage === 1}
              className="btn btn-outline"
              style={{ padding: '0.25rem 0.45rem', borderRadius: '6px', fontSize: '0.75rem' }}
            >
              <ChevronLeft size={13} />
            </button>

            {getPageNumbers().map((pageNum, idx) => (
              <button
                key={idx}
                onClick={() => typeof pageNum === 'number' && setCurrentPage(pageNum)}
                disabled={pageNum === '...'}
                className={`btn ${activePage === pageNum ? 'btn-primary' : 'btn-outline'}`}
                style={{
                  padding: '0.25rem 0.55rem',
                  borderRadius: '6px',
                  fontSize: '0.75rem',
                  minWidth: '28px',
                  opacity: pageNum === '...' ? 0.6 : 1,
                }}
              >
                {pageNum}
              </button>
            ))}

            <button
              onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
              disabled={activePage === totalPages}
              className="btn btn-outline"
              style={{ padding: '0.25rem 0.45rem', borderRadius: '6px', fontSize: '0.75rem' }}
            >
              <ChevronRight size={13} />
            </button>
          </div>
        </div>
      )}

      {/* Modals */}
      {showFolderManager && (
        <FolderManagerModal
          words={words}
          folders={folders}
          addFolder={addFolder}
          updateFolder={updateFolder}
          deleteFolder={deleteFolder}
          availableTags={availableTags}
          activeFolderId={activeFolderId}
          setActiveFolderId={setActiveFolderId}
          onClose={() => setShowFolderManager(false)}
        />
      )}

      {showDataModal && (
        <DataModal index={index}
          words={words}
          filteredWords={filteredWords}
          importData={importData}
          importSnapshot={importSnapshot}
          getFullSnapshotForBackup={getFullSnapshotForBackup}
          onClose={() => setShowDataModal(false)}
        />
      )}

      {showEnrichModal && (
        <EnrichModal
          isOpen={showEnrichModal}
          onClose={() => setShowEnrichModal(false)}
          words={words}
          filteredWords={filteredWords}
          onBatchUpdate={(updated) => {
            if (batchUpdateWords) batchUpdateWords(updated);
          }}
        />
      )}
    </div>
  );
};

export default WordList;
