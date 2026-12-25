import { Suspense, lazy, useEffect, useState } from 'react';
import { format } from 'date-fns';
import { STORAGE_KEYS, safeGetItem, safeSetItem } from './utils/storage';
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { v4 as uuid } from 'uuid';
import { closeSession, plan, start } from './utils/session';
import Dashboard from './components/Dashboard';
import './learning.css';
import { useVocab } from './hooks/useVocab';
import StudySession from './components/StudySession';
import Suggestions from './components/Suggestions';
import { Sparkles, BrainCircuit, Settings as SettingsIcon, Library, BarChart3, Loader2 } from 'lucide-react';

const Workshop = lazy(() => import('./components/Workshop'));
const WordList = lazy(() => import('./components/WordList'));
const Settings = lazy(() => import('./components/Settings'));

const localDay = () => format(new Date(), 'yyyy-MM-dd');

const TabFallback = () => (
  <div className="tab-fallback">
    <Loader2 size={28} className="spin text-gradient" />
    <span className="text-muted" style={{ fontSize: '0.9rem' }}>
      Đang tải...
    </span>
  </div>
);

const AppSkeleton = () => (
  <div className="app-skeleton animate-fade-in">
    <div className="skeleton-header">
      <div className="skeleton-block" style={{ width: 140, height: 36, borderRadius: 12 }} />
      <div className="skeleton-block" style={{ width: 200, height: 40, borderRadius: 999 }} />
    </div>
    <div className="skeleton-body">
      <div className="skeleton-block" style={{ height: 100, borderRadius: 16 }} />
      <div className="skeleton-block" style={{ height: 220, borderRadius: 16 }} />
      <div className="skeleton-block" style={{ height: 48, borderRadius: 12 }} />
    </div>
  </div>
);

function App() {
  const vocab = useVocab();
  const {
    words,
    settings,
    topics,
    folders,
    isLoading,
    addWord,
    addWords,
    addSuggestion,
    updateWord,
    batchUpdateWords,
    updateSettings,
    addTopic,
    addFolder,
    updateFolder,
    deleteFolder,
    deleteWord,
    clearAllWords,
    importData,
    importSnapshot,
    getFullSnapshotForBackup,
    profile,
    change,
    session,
    error,
    fatal,
    restore,
  } = vocab;

  const location = useLocation();
  const navigate = useNavigate();
  const currentPath = location.pathname;
  const activeTab = currentPath.substring(1) || 'study';
  const testing = session?.test && session.queue.length > 0;
  const [day, setDay] = useState(localDay);
  const [seenDay, setSeenDay] = useState(() => safeGetItem(STORAGE_KEYS.SUGGESTIONS_DAY));
  const [suggestion, setSuggestion] = useState(null);
  const showSuggestions =
    words.length > 0 && (!session || suggestion) && (suggestion !== null || seenDay !== day);

  useEffect(() => {
    const checkDay = () => {
      if (!document.hidden) setDay(localDay());
    };
    const timer = setInterval(checkDay, 60000);
    document.addEventListener('visibilitychange', checkDay);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', checkDay);
    };
  }, []);

  const closeSuggestions = () => {
    if (!suggestion) {
      safeSetItem(STORAGE_KEYS.SUGGESTIONS_DAY, day);
      setSeenDay(day);
    }
    setSuggestion(null);
  };

  function launch(options, queue) {
    const items = queue || plan(profile, Date.now(), options).queue;
    if (!items.length) return;
    if (
      session &&
      (session.queue.length || session.feedback || session.sentences.length) &&
      !window.confirm('Kết thúc phiên đang học để mở phiên mới? Kết quả đã chấm sẽ được giữ lại.')
    )
      return;
    change((p) => ({
      ...closeSession(p),
      session: {
        ...start(
          items,
          uuid(),
          options.skip ? { ...p.settings, enableSentencePractice: false } : p.settings,
        ),
        folderId: options.folder?.id,
        tag: options.tag,
      },
    }));
    navigate('/study');
  }
  const app = {
    ...vocab,
    launch,
    ai: (wordId, tool = 'memo') => navigate('/ai', { state: { wordId, tool } }),
  };
  const navItems = [
    { id: 'study', path: '/study', label: 'Học', icon: <BrainCircuit size={20} /> },
    { id: 'library', path: '/library', label: 'Thư viện', icon: <Library size={20} /> },
    {
      id: 'progress',
      path: '/progress',
      label: 'Tiến độ',
      icon: <BarChart3 size={19} />,
    },
    { id: 'ai', path: '/ai', label: 'Học với AI', icon: <Sparkles size={19} /> },
    { id: 'settings', path: '/settings', label: 'Cài đặt', icon: <SettingsIcon size={20} /> },
  ];

  if (isLoading) {
    return <AppSkeleton />;
  }

  if (fatal)
    return (
      <main className="learn">
        <p role="alert">{error}</p>
        {[
          ['original', 'Dữ liệu cũ'],
          ['daily', 'Bản sao hằng ngày'],
        ].map(([key, label]) => (
          <button key={key} onClick={() => restore(key).catch((e) => alert(e.message))}>
            {label}
          </button>
        ))}
      </main>
    );
  return (
    <>
      <header className="app-header">
        <div className="app-title">
          <div className="app-logo-icon" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <rect x="4" y="3" width="12" height="16" rx="2" />
              <path d="M8 7h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z" fill="var(--accent-primary)" />
              <line x1="11" y1="12" x2="16" y2="12" />
              <line x1="11" y1="16" x2="14" y2="16" />
            </svg>
          </div>
          <span className="app-title-text">SpacedRep</span>
        </div>

        {testing ? <strong>Kiểm tra trí nhớ</strong> : <nav className="app-nav app-nav-desktop" aria-label="Điều hướng chính">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.path)}
              className={`nav-pill ${activeTab === item.id ? 'nav-pill-active' : ''}`}
            >
              {item.icon}
              <span className="nav-label">{item.label}</span>
            </button>
          ))}
        </nav>}
      </header>

      {error && (
        <p role="alert" className="storage-warning">
          {error}
        </p>
      )}
      <main className="main-container">
        {testing && currentPath !== '/study' ? <Navigate to="/study" replace /> : <Routes>
          <Route path="/progress" element={<Dashboard app={app} />} />
          <Route
            path="/ai"
            element={
              <Suspense fallback={<TabFallback />}>
                <Workshop app={app} key={location.key} initial={location.state} />
              </Suspense>
            }
          />
          <Route path="/" element={<Navigate to="/study" replace />} />
          <Route
            path="/study"
            element={
              <div className="tab-panel tab-panel-active">
                <StudySession app={app} isActive={!showSuggestions} />
              </div>
            }
          />
          <Route
            path="/library"
            element={
              <div className="tab-panel tab-panel-active">
                <Suspense fallback={<TabFallback />}>
                  <WordList
                    app={app}
                    onSuggest={setSuggestion}
                    words={words}
                    settings={settings}
                    topics={topics}
                    folders={folders}
                    addTopic={addTopic}
                    addFolder={addFolder}
                    updateFolder={updateFolder}
                    deleteFolder={deleteFolder}
                    updateWord={updateWord}
                    batchUpdateWords={batchUpdateWords}
                    deleteWord={deleteWord}
                    addWord={addWord}
                    addWords={addWords}
                    importData={importData}
                    importSnapshot={importSnapshot}
                    getFullSnapshotForBackup={getFullSnapshotForBackup}
                  />
                </Suspense>
              </div>
            }
          />
          <Route
            path="/settings"
            element={
              <div className="tab-panel tab-panel-active">
                <Suspense fallback={<TabFallback />}>
                  <Settings
                    restore={restore}
                    words={words}
                    settings={settings}
                    updateSettings={updateSettings}

                    clearAllWords={clearAllWords}
                  />
                </Suspense>
              </div>
            }
          />
        </Routes>}
      </main>

      {showSuggestions && (
        <Suggestions
          key={suggestion || day}
          day={day}
          seed={suggestion}
          words={words}
          onAdd={addSuggestion}
          onClose={closeSuggestions}
        />
      )}

      {!testing && <nav className="app-nav-mobile" aria-label="Điều hướng di động">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => navigate(item.path)}
            className={`mobile-nav-item ${activeTab === item.id ? 'mobile-nav-active' : ''}`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>}
    </>
  );
}

export default App;
