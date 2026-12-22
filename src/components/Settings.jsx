import React from 'react';
import { Settings as SettingsIcon, Save, RotateCcw, Trash2, Palette, BookOpen } from 'lucide-react';

const Settings = ({ words, settings, updateSettings, restore, clearAllWords }) => {
  const [localSettings, setLocalSettings] = React.useState(settings);
  const [saved, setSaved] = React.useState(false);
  const [dataMessage, setDataMessage] = React.useState('');

  const handleDeleteAll = () => {
    if (words.length === 0) {
      alert('Không có từ vựng nào để xóa.');
      return;
    }
    const confirmDelete = window.confirm(
      `CẢNH BÁO: Xóa toàn bộ ${words.length} từ vựng?\n\n` +
        'Bạn vẫn có thể khôi phục từ bản sao lưu tự động hoặc file JSON đã export.',
    );
    if (confirmDelete) {
      clearAllWords();
      setDataMessage('Đã xóa toàn bộ từ vựng.');
      setTimeout(() => setDataMessage(''), 3000);
    }
  };

  const [voices, setVoices] = React.useState([]);

  React.useEffect(() => {
    const fetchVoices = () => {
      const allVoices = window.speechSynthesis.getVoices();
      const enVoices = allVoices.filter((v) => v.lang.startsWith('en'));
      setVoices(enVoices.length > 0 ? enVoices : allVoices);
    };

    if (!window.speechSynthesis) return;
    fetchVoices();
    if (window.speechSynthesis.onvoiceschanged !== undefined) {
      window.speechSynthesis.onvoiceschanged = fetchVoices;
      return () => {
        window.speechSynthesis.onvoiceschanged = null;
      };
    }
  }, []);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    let nextVal = value;
    if (type === 'number') nextVal = Number(value);
    if (type === 'checkbox') nextVal = checked;
    setLocalSettings((prev) => ({ ...prev, [name]: nextVal }));
    setSaved(false);
  };

  const handleSave = () => {
    updateSettings({ ...localSettings, upgraded: false });
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div
      style={{
        height: '100%',
        overflowY: 'auto',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '1rem',
        paddingBottom: '2rem',
      }}
    >
      <div className="glass-panel" style={{ width: '100%', maxWidth: '540px' }}>
        <h2
          style={{
            marginBottom: '1.25rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            fontSize: '1.1rem',
          }}
        >
          <SettingsIcon size={20} className="text-gradient" /> Cài đặt
        </h2>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {settings.upgraded && (
            <p>Hạn mức cũ được chia thành từ mới và thẻ ôn. Bạn có thể chỉnh lại bên dưới.</p>
          )}
          <div className="learn-fields">
            {Object.entries({
              newLimit: 'Từ mới mỗi ngày',
              reviewLimit: 'Thẻ ôn mỗi ngày',
              sessionSize: 'Số thẻ mỗi phiên',
              minutes: 'Phút mỗi ngày (0 để tắt)',
            }).map(([name, label]) => (
              <label key={name}>
                {label}
                <input
                  type="number"
                  name={name}
                  className="input-field"
                  value={localSettings[name]}
                  min={name === 'sessionSize' ? 1 : 0}
                  onChange={handleChange}
                />
              </label>
            ))}
          </div>
          {!localSettings.newLimit && localSettings.reviewLimit === 1 && (
            <p>Khi không có thẻ đến hạn, có thể học một từ mới.</p>
          )}
          <label>
            <input
              type="checkbox"
              name="reduceNew"
              checked={localSettings.reduceNew}
              onChange={handleChange}
            />{' '}
            Tạm dừng từ mới khi nợ ôn vượt hạn mức còn lại
          </label>
          <label>
            Mục tiêu ghi nhớ FSRS
            <select
              className="input-field"
              name="retention"
              value={localSettings.retention}
              onChange={(e) => setLocalSettings({ ...localSettings, retention: Number(e.target.value) })}
            >
              {[80, 85, 90, 95].map((n) => (
                <option key={n} value={n / 100}>
                  {n}%
                </option>
              ))}
            </select>
          </label>
          <p className="text-muted">
            Mục tiêu cao hơn thường cần ôn nhiều hơn. Thay đổi áp dụng từ lần chấm tiếp theo.
          </p>
          <label>
            <input
              type="checkbox"
              name="saveErrors"
              checked={localSettings.saveErrors}
              onChange={handleChange}
            />{' '}
            Lưu câu trả lời sai trên máy và trong JSON để chọn phân tích với AI
          </label>

          <div>
            <label
              style={{ display: 'block', marginBottom: '0.35rem', fontWeight: 600, fontSize: '0.9rem' }}
            >
              Giọng phát âm
            </label>
            <p className="text-muted" style={{ fontSize: '0.8rem', marginBottom: '0.5rem' }}>
              Giọng đọc từ khi bấm loa / phím Ctrl hoặc Enter.
            </p>
            <select
              name="voiceURI"
              className="input-field"
              value={localSettings.voiceURI || ''}
              onChange={handleChange}
            >
              <option value="">Mặc định hệ thống</option>
              {voices.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                marginBottom: '0.35rem',
                fontWeight: 600,
                fontSize: '0.9rem',
              }}
            >
              <Palette size={16} /> Giao diện
            </label>
            <p className="text-muted" style={{ fontSize: '0.8rem', marginBottom: '0.5rem' }}>
              Chọn theme sáng (Sepia) hoặc tối (Dark).
            </p>
            <select
              name="theme"
              className="input-field"
              value={localSettings.theme || 'sepia'}
              onChange={handleChange}
            >
              <option value="sepia">Sepia (sáng, dễ đọc)</option>
              <option value="dark">Dark (tối)</option>
            </select>
          </div>

          <div>
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                marginBottom: '0.35rem',
                fontWeight: 600,
                fontSize: '0.9rem',
              }}
            >
              <BookOpen size={16} /> Bài tập đặt câu sau flashcard
            </label>
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                fontSize: '0.85rem',
                marginBottom: '0.5rem',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                name="enableSentencePractice"
                checked={localSettings.enableSentencePractice !== false}
                onChange={handleChange}
                style={{ width: 16, height: 16, accentColor: 'var(--accent-primary)' }}
              />
              Bật bài đặt câu sau khi ôn xong (có thể bỏ qua trong phiên)
            </label>
            <p className="text-muted" style={{ fontSize: '0.8rem', marginBottom: '0.5rem' }}>
              Số từ tối đa làm bài đặt câu mỗi phiên (0 = tất cả từ đã nhớ).
            </p>
            <input
              type="number"
              name="maxSentenceWords"
              className="input-field"
              value={localSettings.maxSentenceWords ?? 5}
              onChange={handleChange}
              min="0"
              max="100"
            />
          </div>

          <div>
            <label
              style={{ display: 'block', marginBottom: '0.35rem', fontWeight: 600, fontSize: '0.9rem' }}
            >
              Gemini API Key
            </label>
            <p className="text-muted" style={{ fontSize: '0.8rem', marginBottom: '0.5rem' }}>
              Dùng chấm bài đặt câu & auto-tag. Lấy key miễn phí tại{' '}
              <a
                href="https://aistudio.google.com/app/apikey"
                target="_blank"
                rel="noreferrer"
                style={{ color: 'var(--accent-primary)' }}
              >
                Google AI Studio
              </a>
              . Key chỉ lưu trên máy bạn.
            </p>
            <input
              type="password"
              name="geminiApiKey"
              className="input-field"
              value={localSettings.geminiApiKey || ''}
              onChange={handleChange}
              placeholder="AIzaSy..."
              autoComplete="off"
            />
          </div>

          <div>
            <label
              style={{ display: 'block', marginBottom: '0.35rem', fontWeight: 600, fontSize: '0.9rem' }}
            >
              Mô hình Gemini
            </label>
            <p className="text-muted" style={{ fontSize: '0.8rem', marginBottom: '0.5rem' }}>
              Model dùng cho chấm câu / gắn tag.
            </p>
            <select
              name="geminiModel"
              className="input-field"
              value={localSettings.geminiModel || 'gemini-2.5-flash-lite'}
              onChange={handleChange}
            >
              <option value="gemini-3.5-flash">Gemini 3.5 Flash</option>
              <option value="gemini-3.1-flash-lite">Gemini 3.1 Flash-Lite</option>
              <option value="gemini-3.1-pro-preview">Gemini 3.1 Pro (Preview)</option>
              <option value="gemini-2.5-flash">Gemini 2.5 Flash</option>
              <option value="gemini-2.5-flash-lite">Gemini 2.5 Flash-Lite (mặc định)</option>
            </select>
          </div>

          <button onClick={handleSave} className="btn btn-primary" style={{ marginTop: '0.5rem' }}>
            <Save size={16} /> Lưu cài đặt
          </button>

          {saved && (
            <div
              style={{
                color: 'var(--accent-success)',
                padding: '0.5rem',
                background: 'rgba(16,185,129,0.1)',
                borderRadius: '8px',
                textAlign: 'center',
                fontSize: '0.85rem',
              }}
            >
              Đã lưu cài đặt!
            </div>
          )}
        </div>
      </div>

      <div className="glass-panel" style={{ width: '100%', maxWidth: '540px' }}>
        <h2
          style={{
            marginBottom: '1.25rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            fontSize: '1.1rem',
          }}
        >
          <Save size={20} className="text-gradient" /> Quản lý dữ liệu
        </h2>

        <p className="text-muted" style={{ fontSize: '0.85rem', marginBottom: '1rem' }}>
          App tự backup mỗi ngày. (Tính năng Export/Import đã được chuyển sang tab Thư Viện).
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <button
            onClick={() => restore('daily').catch((e) => alert(e.message))}
            className="btn btn-outline"
            style={{
              justifyContent: 'center',
              color: 'var(--accent-warning)',
              borderColor: 'rgba(245,158,11,0.3)',
            }}
          >
            <RotateCcw size={16} /> Khôi phục bản tự động
          </button>

          <button
            className="btn btn-outline"
            onClick={() => restore('original').catch((e) => alert(e.message))}
          >
            Mở lại dữ liệu trước nâng cấp
          </button>
          <button
            onClick={handleDeleteAll}
            className="btn btn-outline"
            style={{
              justifyContent: 'center',
              color: 'var(--accent-danger)',
              borderColor: 'rgba(239, 68, 68, 0.3)',
              marginTop: '0.5rem',
            }}
          >
            <Trash2 size={16} /> Xóa toàn bộ từ vựng
          </button>

          {dataMessage && (
            <div
              style={{
                color: 'var(--accent-success)',
                padding: '0.5rem',
                background: 'rgba(16,185,129,0.1)',
                borderRadius: '8px',
                textAlign: 'center',
                fontSize: '0.85rem',
                marginTop: '0.5rem',
              }}
            >
              {dataMessage}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Settings;
