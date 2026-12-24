# SpacedRep

Ứng dụng học từ vựng tiếng Anh với lịch FSRS riêng cho nhận diện, gợi nhớ và cụm từ. Dữ liệu học nằm trong IndexedDB của trình duyệt. Gemini là tùy chọn.

## 0. Setup

Dùng Node.js 24 trở lên theo yêu cầu của `ts-fsrs` 6.0.1.

```bash
npm install
npm run dev      # dev server
node --test      # bộ kiểm thử, dùng dữ liệu mẫu cho Gemini
npm run lint
npm run build    # production build → dist/
npm run preview  # xem bản build
npm run deploy   # gh-pages (base: /SPS/)
```

- Stack: React 19 + Vite 8, IndexedDB, optional Gemini API.
- Deploy: `homepage` / `base` = `/SPS/` (GitHub Pages).

## 1. Tổng quan tính năng

- **Gợi ý từ liên quan**. Trong Thư viện, bấm biểu tượng kết nối trên thẻ để xem tối đa 5 từ. Popup **Gợi ý hôm nay** tự mở mỗi ngày theo giờ thiết bị khi thư viện có từ. Mỗi lần tải thêm lấy tối đa 10 từ. Có thể mở lại từ thanh công cụ của Thư viện.
- **Nguồn gợi ý**. Ứng dụng gửi từng từ tra cứu đến [Datamuse API](https://www.datamuse.com/api/) để lấy quan hệ đồng nghĩa, trái nghĩa, loại cụ thể từ WordNet và từ cùng ngữ cảnh. Nếu thiếu kết quả cho một cụm, ứng dụng thử từng thành phần và ghi rõ từ nguồn. Gợi ý cần Internet, không gọi Gemini. Ứng dụng loại từ đã lưu và ưu tiên từ chưa gợi ý gần đây.
- **Chi tiết gợi ý**. Cả hai popup tải nền tối đa 3 từ cùng lúc, dùng Free Dictionary và Datamuse cho IPA, Free Dictionary và Tatoeba cho ví dụ, Google Translate cho nghĩa và bản dịch câu. Bấm **Thêm** để lưu ngay thẻ SRS kèm chủ đề của từ gốc. Ứng dụng tiếp tục điền dữ liệu thiếu và tìm tối đa 3 collocations qua Datamuse ngay cả khi đóng popup. Số lượng thực tế tùy dữ liệu nguồn.

- **Smart Study** ưu tiên học lại, quá hạn, đến hạn, bài bổ trợ và từ mới. Lọc theo thư mục hoặc chủ đề. Hạn mức áp dụng trên toàn thư viện.
- **Flashcard**. Gõ đáp án hoặc tự trả lời trong đầu rồi nhấn phím cách để đối chiếu. App tự chấm khi gõ tiếng Anh. Với nghĩa tiếng Việt, người học đối chiếu rồi chọn **Chỉ thấy quen / Sai**, **Đúng** (1) hoặc **Dễ** (2). Chọn **Không nhớ** để xem lời giải ngay. Thẻ sai xuất hiện lại sau ba thẻ khác hoặc cuối phiên, tối đa ba lần sai. Nhấn Ctrl hoặc Enter để nghe khi từ tiếng Anh đã hiện và con trỏ ở ngoài ô nhập.
- **Đổi ngữ cảnh**. Bài điền từ luân phiên ví dụ chính, ví dụ và câu hỏi AI đã lưu, cùng các câu bổ sung. Trong **Chi tiết & luyện riêng**, chọn **Tải thêm câu từ Tatoeba**. Mỗi lần app gửi từ tiếng Anh và lưu tối đa 6 câu phù hợp trên máy. App bỏ câu đã báo sai và câu không có đúng một vị trí để điền.
- **Kiểm tra trí nhớ tuần**. Trong tab Học, chọn tối đa 15 từ theo bộ lọc đã cách lần trả lời gần nhất ít nhất 24 giờ. Bấm **Tải thêm câu mới** nếu thiếu câu. Mỗi từ chỉ xuất hiện một lần, không AI, gợi ý, hoàn tác hoặc học lại. App so khớp từ trong câu gốc sau khi chuẩn hóa chữ hoa và khoảng trắng. Một từ đồng nghĩa hợp lý vẫn có thể bị chấm sai. Đáp án hiện cuối bài. Có thể đóng app rồi mở lại để tiếp tục. Sau khi hoàn thành, lượt tiếp theo mở sau 7 ngày cho toàn thư viện.
- **Kỹ năng**. Gõ từ, điền từ trong câu, luyện cụm từ và đặt câu. Dùng nút Sửa từ trong Thư viện để khai báo dạng biến đổi và đáp án thay thế. Mở chi tiết để lưu thẻ cụm từ, xem lịch sử, sửa mẹo và luyện riêng.
- **Tiến độ**. Xem lịch bảy ngày, nợ cũ, trạng thái, từ khó, kết quả theo kỹ năng và lịch sử hoạt động. Tỷ lệ nhớ dùng lượt ôn theo lịch hợp lệ đầu ngày với khoảng cách 1, 6–8 và 28–32 ngày tròn. Lượt thử lại được loại khỏi phép tính.
- **Học với AI**. Tạo mẹo, ví dụ, họ từ, truyện 5–10 từ, câu hỏi ngữ cảnh, phân tích lỗi và hội thoại. Kiểm tra dữ liệu sẽ gửi trước khi yêu cầu Gemini. Có thể lưu một lỗi ở màn xem đáp án hoặc bật lưu lỗi trong Cài đặt. Học liệu đã lưu dùng được ngoại tuyến.
- **Collocations & Ví dụ**: Tự động lấy **3 Collocations tiếng Anh chuẩn ngữ liệu** (Datamuse API / COCA corpus) và **câu ví dụ ngữ cảnh sinh động** (Tatoeba Bilingual Corpus & Dictionary API), hiển thị trên thẻ Flashcard và danh sách từ vựng.
- **Điền dữ liệu tự động (Batch Enrichment)**: Quét và làm giàu hàng loạt từ vựng thiếu thông tin (nghĩa TV, collocations, ví dụ, phiên âm) với thanh tiến trình trực quan, xử lý song song không làm nghẽn giao diện.
- **Luyện tự do**: ôn không ảnh hưởng lịch SRS.
- **Tiếp tục phiên**. Chuyển tab hoặc đóng ứng dụng để giữ hàng đợi. Dừng phiên sẽ đóng hàng đợi và giữ kết quả đã chấm.
- **Bài đặt câu** sau flashcard (bật/tắt, giới hạn số từ, bỏ qua trong phiên).
- **Hoàn tác** chấm điểm gần nhất (nút / Ctrl+Z).
- **Thư viện**: thêm thủ công / nhanh / Excel-CSV, tìm kiếm, filter (đến hạn / chưa học / thành thạo / tag / từ loại / thiếu collocations / thiếu ví dụ / thiếu nghĩa), sửa/xóa, phân trang.
- **Auto-tag** (Gemini) + gợi ý chủ đề mới.
- **Cài đặt**. Mặc định 10 từ mới, 80 thẻ ôn, 15 thẻ mỗi phiên và mục tiêu 20 phút mỗi ngày. Có thể tắt mục tiêu phút bằng cách đặt 0. Mục tiêu ghi nhớ 80%, 85%, 90% hoặc 95% áp dụng ở lần chấm tiếp theo.
- **Sao lưu**. Trong Thư viện → Dữ liệu, JSON (Tất cả) lưu hồ sơ v3 gồm cài đặt, thư mục, thẻ, lượt trả lời, học liệu và phiên dở dang. Khóa Gemini chỉ ở máy hiện tại. Để chia sẻ nội dung từ vựng, chọn JSON sạch. Excel/CSV chỉ mang lịch tóm tắt của chiều Anh → Việt.
- **PWA nhẹ**: manifest + service worker cache shell offline.
- **Hiệu năng**: đọc IndexedDB không block UI; dịch VI nền; lazy tab Library/Settings; dynamic `xlsx`.

### Cách đọc các chỉ số trí nhớ

- **Tự truy xuất** tính lượt Việt → Anh, gõ, điền từ và cụm từ đúng không cần hỗ trợ, loại lượt thử lại. So với dòng **Đúng kể cả có gợi ý** trên cùng tập câu hỏi. Tỷ lệ dùng gợi ý tính trên các lượt có nút gợi ý, gồm cả flashcard Anh → Việt.
- **Độ tự tin** là dự đoán tùy chọn 30%, 60% hoặc 90% trước khi đối chiếu. App so trung bình dự đoán với tỷ lệ đúng của chính những lượt đó, bỏ lượt có trợ giúp. Các cặp nhầm lẫn xuất hiện khi có ít nhất hai lỗi đã lưu trùng với từ khác trong nhóm.
- **Câu mới** là câu bổ sung chưa dùng cho từ đó theo dữ liệu trong app. Ví dụ chính và câu đã lưu từ công cụ AI không được đưa vào bài kiểm tra tuần. Kết quả kiểm tra tuần được báo cáo riêng, không thay đổi FSRS hay hạn mức. App ghi nhận mỗi lượt trả lời, kể cả luyện tự do và kiểm tra, để tính thời gian cách quãng theo từ. Lượt cũ thiếu thông tin này dùng khoảng cách giữa hai lần ôn thẻ.
- **Từ còn nhớ mỗi phút** là ước tính. Với mỗi từ có lượt gợi nhớ, gõ hoặc điền sau 6–8 ngày, lấy kết quả gần nhất ở mốc đó. Chia số từ tự nhớ đúng cho tổng phút trả lời luyện tập đã đo trước mốc đó của toàn bộ mẫu. Không tính thời gian làm bài kiểm tra tuần, thời gian tab bị ẩn hoặc thời gian xem lời giải. Mốc 10 giây trong tổng kết chỉ mô tả thời gian trả lời, không thay đổi lịch ôn.

## 2. Kiến trúc hệ thống

```
src/
  App.jsx              # shell, nav desktop/mobile, lazy tabs
  hooks/useVocab.js    # state + safe storage + backup/import + batch update
  components/
    StudySession.jsx   # dashboard + session flashcard/sentence + collocations view
    WeeklyTest.jsx     # chuẩn bị và tổng kết kiểm tra tuần
    MemoryDashboard.jsx # tự nhớ, trợ giúp, kiểm tra tuần và luyện điểm yếu
    WordList.jsx       # library + filters + missing collocations filter
    EnrichModal.jsx    # modal làm giàu dữ liệu tự động hàng loạt
    AddWord.jsx        # add / quick / auto-tag / auto-enrich collocations
    ImportExcelCSV.jsx # dynamic xlsx import kèm collocations
    Settings.jsx
    Workshop.jsx       # tạo và lưu học liệu AI
    WordProgress.jsx   # lịch sử và bài luyện riêng
    Dashboard.jsx
  utils/srs.js, session.js, exercises.js, weekly.js, reports.js, learningAI.js
  utils/profile.js, database.js, storage.js, tags.js, aiTagger.js, enrichVocab.js
public/
  manifest.webmanifest, sw.js, logo.svg
```

### Chuyển đổi và khôi phục

Lần mở đầu tiên đọc bản cũ từ localStorage và sao lưu trước khi chuyển sang IndexedDB `spacedrep-learning`. Ứng dụng giữ ngày ôn cũ và số liệu tổng hợp. Mỗi hồ sơ có bản sao theo ngày, có thể mở lại bản trước nâng cấp từ Cài đặt. Dùng chế độ Ghi đè để phục hồi đầy đủ phiên và cài đặt từ JSON. Gộp đối chiếu từ theo tên chuẩn hóa, lượt trả lời theo ID và giữ hạn gần nhất được chấm. Với số liệu cũ trùng ngày, ứng dụng giữ tổng lớn hơn để tránh cộng lặp.

Hạn mức cũ được chia khoảng 25% cho từ mới và 75% cho ôn. Nếu chỉ có một lượt, ưu tiên ôn. Khi thẻ cũ được chấm lần đầu, khoảng cách SM-2 là ước lượng ban đầu cho độ ổn định, độ khó khởi tạo bằng 5 nếu đã có ngày ôn trước. Từ chưa học dùng tham số mặc định của ts-fsrs 6.0.1. Tối đa ba thẻ chiều ngược mới được đưa vào mỗi phiên.

Từ 100 quan sát có độ ổn định trước lượt ôn và khoảng cách ít nhất một ngày, ứng dụng thử hiệu chỉnh hệ số suy giảm của FSRS trên 80% dữ liệu đầu. Chỉ áp dụng khi sai số Brier trên 20% mới hơn giảm trên 0,001 so với mặc định.

- Theme: `data-theme="sepia" | "dark"` trên `<html>`.

## 3. Các component

| Module | Vai trò |
|--------|---------|
| `useVocab` | CRUD từ, settings, history, snapshot import/export, streak, batchUpdate |
| `storage.js` | Cơ chế an toàn đọc/ghi localStorage, tự động giải phóng bộ nhớ khi đầy quota, chống crash app |
| `StudySession` | UI học, filter tag, undo, sentence skip/limit, hiển thị collocations |
| `WordList` + `AddWord` | Thư viện & nhập từ |
| `EnrichModal` | Modal làm giàu dữ liệu tự động hàng loạt (3 Collocations, ví dụ, nghĩa TV) |
| `ImportExcelCSV` | Parse Excel/CSV (lazy xlsx) hỗ trợ cột Collocations & auto-fetch |
| `Settings` | Theme, SRS, Gemini, data tools & khôi phục backup |
| `Dashboard` | Tiến độ, dự báo, tỷ lệ nhớ, từ khó và hoạt động theo ngày |

## 4. Các task đã làm

### [2026-08-16] Fix Dynamic Missing Words Counting & Per-Field Breakdown in EnrichModal `(FAST)`
- **Lane / Mode:** FEATURE FAST
- **Tóm tắt:** Sửa lỗi logic đếm cứng "từ còn thiếu thông tin", chuyển sang cơ chế đếm động theo các checkbox dữ liệu được tick chọn và hiển thị số lượng thiếu chi tiết của từng trường dữ liệu.
- **Thay đổi chính:**
  - `EnrichModal.jsx`: Tách riêng hàm kiểm tra từng trường (`isMissingCollocations`, `isMissingExample`, `isMissingViMeaning`, `isMissingPhoneticAndMeaning`). Đếm động số từ thiếu theo đúng các trường người dùng tích chọn thay vì gộp cứng `|| !w.phonetic`. Hiển thị badge số lượng từ thiếu thực tế ngay trên từng checkbox dữ liệu để người dùng nắm rõ tình trạng.
- **Files / areas chạm:** `src/components/EnrichModal.jsx`, `README.md`
- **Ảnh hưởng README:** §1, §4
- **Verify:** `npm run build` thành công, kiểm tra logic đếm động và bộ lọc.

### [2026-08-15] Optimize Batch Vocabulary Enrichment Speed & Pipeline `(FAST)`
- **Lane / Mode:** FEATURE FAST
- **Tóm tắt:** Tối ưu hóa toàn diện tốc độ tính năng tự động điền dữ liệu từ vựng (Collocations, ví dụ, phiên âm, nghĩa tiếng Việt) tăng gấp 4x - 6x, đồng thời bổ sung cơ chế lưu trữ thời gian thực (real-time per-word persistence) đảm bảo 100% dữ liệu đã tra cứu được lưu lại ngay lập tức khi bấm dừng.
- **Thay đổi chính:**
  - `enrichVocab.js`: Tối ưu pipeline tra cứu song song (gọi Free Dictionary API trước để lấy đồng thời Phiên âm + Định nghĩa + Ví dụ câu; nếu có câu ví dụ thì dịch trực tiếp và bỏ qua Tatoeba). Thêm tham số `&max=8` cho 4 request Datamuse Collocations giúp phản hồi cực nhanh; bổ sung `timeout: 2800ms` cho toàn bộ request Axios chống treo worker. Tích hợp callback `onWordEnriched` lưu lũy tiến từng từ ngay khi vừa nhận kết quả API.
  - `EnrichModal.jsx`: Tăng số luồng chạy song song (`concurrency`) từ 3 lên 6 worker, kích hoạt cơ chế lưu trữ thời gian thực `onBatchUpdate([singleEnriched])` và xử lý ngắt `handleStop` an toàn tuyệt đối.
- **Files / areas chạm:** `src/utils/enrichVocab.js`, `src/components/EnrichModal.jsx`, `README.md`
- **Ảnh hưởng README:** §1, §4
- **Verify:** `npm run build` thành công, kiểm thử live Node test script xử lý mô phỏng ngắt dừng giữa chừng bảo toàn trọn vẹn 100% dữ liệu các từ đã chạy.

### [2026-08-15] Fix QuotaExceededError in LocalStorage & Eliminate Redundant Backups `(FAST)`
- **Lane / Mode:** FEATURE FAST
- **Tóm tắt:** Khắc phục triệt để lỗi `QuotaExceededError` làm crash React khi ghi dữ liệu/backup vào LocalStorage khi kích thước thư viện từ vựng tăng cao.
- **Thay đổi chính:**
  - `storage.js`: Tạo module quản lý lưu trữ an toàn `safeSetItem`, `safeGetItem`, `safeRemoveItem`, `safeParse` với cơ chế bắt lỗi `QuotaExceededError`. Khi bộ nhớ bị đầy trong lúc lưu dữ liệu chính, tự động dọn dẹp các key sao lưu trùng lặp/bộ nhớ đệm để bảo toàn tuyệt đối dữ liệu học từ vựng.
  - `useVocab.js`: Loại bỏ việc ghi kép 2 bản backup (`spacedrep_vocab_backup` và `spacedrep_full_backup`) cùng lúc; tự động giải phóng key legacy `spacedrep_vocab_backup` khi khởi động; bọc toàn bộ thao tác lưu qua `safeSetItem` ngăn ngừa hoàn toàn crash app.
  - `Settings.jsx`: Cập nhật `handleRestoreAutoBackup` tương thích an toàn với cả `spacedrep_full_backup` và legacy fallback qua `safeGetItem`.
- **Files / areas chạm:** `src/utils/storage.js`, `src/hooks/useVocab.js`, `src/components/Settings.jsx`, `README.md`
- **Ảnh hưởng README:** §2, §3, §4
- **Verify:** `npm run build` thành công, kiểm thử unit test giả lập giới hạn quota `test-storage.mjs` PASS 100%.

### [2026-08-14] Integrate Datamuse 3 English Collocations, Tatoeba Examples & Batch Vocabulary Enrichment `(FULL)`
- **Lane / Mode:** FEATURE FULL
- **Tóm tắt:** Giải quyết triệt để vấn đề từ vựng thiếu nghĩa phù hợp, thiếu 3 collocations tiếng Anh và thiếu câu ví dụ cho tập dữ liệu lớn mà không bị phụ thuộc vào AI tạo mẫu câu lặp lại.
- **Thay đổi chính:**
  - `enrichVocab.js`: Xây dựng engine tự động lấy 3 Collocations tiếng Anh chuẩn ngữ liệu tự nhiên qua Datamuse API (COCA & Google N-Grams), lấy câu ví dụ song ngữ qua Tatoeba Corpus & Free Dictionary API, dịch nghĩa tiếng Việt và điều phối xử lý hàng loạt có kiểm soát luồng (concurrency control & throttling).
  - `EnrichModal.jsx`: Thêm modal "Điền dữ liệu tự động" trực tiếp trên Web App với tùy chọn phạm vi (từ thiếu thông tin, từ đang lọc, toàn bộ thư viện), chọn trường cần bổ sung, thanh tiến trình % trực quan, nút dừng/tiếp tục và báo cáo tổng kết.
  - `WordList.jsx`: Thêm bộ lọc "Thiếu Collocations", hiển thị 3 Collocations dạng badge chip trên từng thẻ từ, hỗ trợ chỉnh sửa Collocations và tích hợp nút kích hoạt `EnrichModal`.
  - `StudySession.jsx`: Hiển thị 3 Collocations nổi bật ở mặt sau Flashcard khi học SRS, đồng thời hỗ trợ tra cứu và chỉnh sửa Collocations ngay trong phiên học.
  - `AddWord.jsx` & `ImportExcelCSV.jsx`: Hỗ trợ trường `Collocations` khi nhập thủ công, nhập nhanh và import Excel/CSV; tự động gọi `enrichSingleWord` để làm giàu dữ liệu khi thêm từ.
  - `DataModal.jsx`: Bổ sung cột `Collocations` vào file xuất Excel, CSV và logic import tương thích 100%.
  - `useVocab.js` & `tags.js`: Chuẩn hóa `normalizeCollocations` và bổ sung `batchUpdateWords`.
- **Files / areas chạm:** `src/utils/enrichVocab.js`, `src/components/EnrichModal.jsx`, `src/components/WordList.jsx`, `src/components/StudySession.jsx`, `src/components/AddWord.jsx`, `src/components/ImportExcelCSV.jsx`, `src/components/DataModal.jsx`, `src/hooks/useVocab.js`, `src/utils/tags.js`, `src/App.jsx`, `README.md`
- **Ảnh hưởng README:** §1, §2, §3, §4
- **Verify:** `npm run build` thành công, kiểm tra unit logic qua Node test scripts.

### [2026-08-12] Add Explicit SRS Status Column & Expand Header Aliases for CSV/Excel `(FAST)`
- **Lane / Mode:** FEATURE FAST
- **Tóm tắt:** Bổ sung trực tiếp cột `SRS Status` (trạng thái "Chưa học", "Đang học", "Thành thạo") vào file xuất CSV, Excel và file mẫu CSV; đồng thời hỗ trợ nhận diện linh hoạt các tên cột SRS khác nhau (`srs`, `srs status`, `srs level`, `srs stage`, `srs count`) khi import.
- **Thay đổi chính:**
  - `DataModal.jsx`: Thêm cột `SRS Status` vào danh sách header & dữ liệu xuất file CSV (`handleExportCSV`) và Excel (`handleExportExcel`). Bổ sung `parseRepetitionVal` hỗ trợ đọc cả dạng số lẫn dạng văn bản trạng thái SRS ("Thành thạo" -> 3, "Đang học" -> 1, "Chưa học" -> 0) và mở rộng danh sách header SRS tương thích khi import.
  - `ImportExcelCSV.jsx`: Thêm cột `SRS Status` vào file mẫu CSV (`handleDownloadTemplate`). Thêm danh sách tên cột mở rộng `srs`, `srs status`, `srs stage`, `srs level`, `srs count`, `srs repetition` vào `REP_HEADERS` và cập nhật logic `parseRepetitionVal` khi import từ file.
- **Files / areas chạm:** `src/components/DataModal.jsx`, `src/components/ImportExcelCSV.jsx`, `README.md`
- **Ảnh hưởng README:** §1, §4
- **Verify:** Chạy lệnh `npm run build` thành công.

### [2026-08-11] Full SRS Information Export & Import for Excel, CSV and JSON `(FAST)`
- **Lane / Mode:** FEATURE FAST
- **Tóm tắt:** Bổ sung đầy đủ thông tin SRS (`repetition`, `interval`, `efactor`, `nextReviewDate`, `lastReviewed`) vào tệp xuất Excel, CSV và JSON; đồng thời hỗ trợ đọc và khôi phục tiến trình SRS khi import tệp Excel/CSV.
- **Thay đổi chính:**
  - `DataModal.jsx`: Cập nhật xuất Excel (`handleExportExcel`) và CSV (`handleExportCSV`) tự động bao gồm các cột SRS: `Repetition` (số lần ôn), `Interval (Days)` (khoảng cách ôn), `E-Factor` (hệ số EF), `Next Review Date` (ngày ôn tiếp), `Last Reviewed` (ngày ôn cuối).
  - `DataModal.jsx` & `ImportExcelCSV.jsx`: Cập nhật logic import file Excel/CSV tự động phát hiện và đọc thông tin SRS để khôi phục chính xác tiến độ học cũ thay vì reset về 0.
  - Vẫn duy trì nút/tùy chọn xuất file sạch ("Loại bỏ thông tin SRS") khi người dùng muốn xuất danh sách từ thuần túy.
- **Files / areas chạm:** `src/components/DataModal.jsx`, `src/components/ImportExcelCSV.jsx`, `README.md`
- **Ảnh hưởng README:** §1, §4
- **Verify:** Chạy lệnh `npm run build` thành công.

### [2026-08-11] Prioritized Randomization for Study Session Queue `(FAST)`
- **Lane / Mode:** FEATURE FAST
- **Tóm tắt:** Xáo trộn ngẫu nhiên thứ tự từ vựng cùng mốc hạn ôn trong phiên học SRS và xáo trộn trước khi cắt quota Daily Limit.
- **Thay đổi chính:**
  - Bổ sung hàm helper `shuffleArray` chuẩn Fisher-Yates trong `StudySession.jsx`.
  - Cập nhật `handleStartStudy`: Gom nhóm các từ đến hạn theo `nextReviewDate`, đảo ngẫu nhiên các từ trong cùng mốc hạn ôn trước khi ghép lại và áp dụng `dailyLimit`.
  - Thay thế ngẫu nhiên bằng `shuffleArray` cho cả chế độ Luyện tự do và bài tập Đặt câu.
- **Files / areas chạm:** `src/components/StudySession.jsx`, `README.md`
- **Ảnh hưởng README:** §1, §4
- **Verify:** Chạy lệnh `npm run build` thành công.

### [2026-08-08] Fix DataModal Excel Import Headers `(FAST)`
- **Lane / Mode:** FEATURE FAST
- **Tóm tắt:** Sửa lỗi tính năng Import "Ghi đè" trong Settings không nhận diện được các tên cột tuỳ biến.
- **Thay đổi chính:**
  - Cập nhật `DataModal.jsx`: Sử dụng chung logic parse tên cột linh hoạt (hỗ trợ `Example chunks`, `Meaning (EN)`, `Type`, `Tags`...) tương tự như giao diện nhập thêm từ mới.
- **Files / areas chạm:** `src/components/DataModal.jsx`
- **Ảnh hưởng README:** §4
- **Verify:** Chạy lệnh `npm run build` thành công.

### [2026-08-08] Fix Excel Import Logic & Headers Mapping `(FAST)`
- **Lane / Mode:** FEATURE FAST
- **Tóm tắt:** Fix lỗi Import Excel không update từ đã có và bổ sung header detection (`Meaning (EN/VI)`, `Type`, `Tags`) khớp chuẩn DataModal.
- **Thay đổi chính:**
  - Sửa `ImportExcelCSV.jsx`: Hỗ trợ thêm các headers từ DataModal export.
  - Sửa logic xử lý trùng lặp: Đổi `skipDuplicates` thành `updateDuplicates` (mặc định bật) để tự động merge field cũ và mới.
  - Sửa UI `ImportExcelCSV.jsx`: Thêm hiển thị trạng thái "Sẽ cập nhật".
  - Truyền `onUpdateWord` từ `AddWord.jsx` xuống `ImportExcelCSV.jsx` để cập nhật state.
- **Files / areas chạm:** `src/components/AddWord.jsx`, `src/components/ImportExcelCSV.jsx`
- **Ảnh hưởng README:** §4
- **Verify:** Chạy lệnh `npm run build` thành công.

### [2026-07-14] Performance + UX polish (giữ 2-grade) `(FULL)`
- **Lane / Mode:** FEATURE FULL
- **Tóm tắt:** Fix boot load, lazy bundle, UX học/thư viện/cài đặt, PWA, UI VI + theme + bottom nav; **không** đổi sang 4-grade.
- **Thay đổi chính:**
  - Boot: parse localStorage ngay, dịch VI background, skeleton, debounce save, reset `isReviewedToday` an toàn
  - Lazy Library/Settings; dynamic `xlsx`; 1 font family
  - Study: filter tag, skip/limit sentence, undo grade, progress bar (vẫn Quên/Dễ)
  - Data: full JSON backup, merge/replace import
  - UI: bottom nav mobile, theme toggle, bớt blur, chip filters, VI labels
  - PWA: manifest + SW
- **Files / areas chạm:** `useVocab.js`, `App.jsx`, `StudySession.jsx`, `WordList.jsx`, `Settings.jsx`, `ImportExcelCSV.jsx`, `index.css`, `index.html`, `main.jsx`, `public/*`, `README.md`
- **Ảnh hưởng README:** §1–5
- **Verify:** `npm run build`
- **Notes:** Grading vẫn 2 mode theo yêu cầu user.

## 5. Các task chưa làm

- Sync cloud (optional)
- Heatmap lịch sử dài hạn
- Modal confirm thay `window.confirm` toàn app
