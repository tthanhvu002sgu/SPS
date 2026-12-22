# Vocab · Kế hoạch phát triển tính năng học và ôn từ vựng

**Trạng thái** — Đã triển khai M0–M6 và kiểm tra trên bản build cục bộ.

**Kiểm chứng** — 31 bài kiểm thử qua `node --test`, `npm run lint` và `npm run build` thành công. Đã thử trên Chrome máy tính và màn hình cảm ứng mô phỏng 390 × 844, bao gồm tải lại ngoại tuyến sau hoàn tác. Đã thử gộp hai lần bản v2 và khôi phục JSON v3 trên hồ sơ trống. Bảy công cụ AI được thử bằng phản hồi Gemini mô phỏng, chưa gửi yêu cầu bằng khóa thật.

**Thông số thử nghiệm** — Dùng `ts-fsrs` 6.0.1, mở tối đa ba thẻ chiều ngược mới mỗi phiên. Từ 100 quan sát hợp lệ, thử hiệu chỉnh hệ số suy giảm trên 80% lượt đầu và giữ mặc định nếu sai số Brier trên 20% lượt mới nhất không giảm trên 0,001. Xem [hướng dẫn sử dụng](README.md) và [kiểm thử học tập](tests/learning.test.js), [kiểm thử AI](tests/learningAI.test.js).

**Mục tiêu** — Người học mở app, biết hôm nay cần ôn gì, gặp lại từ vừa quên ngay trong phiên và luyện đến khi có thể tự dùng từ trong câu.

## 1. Phạm vi đã chọn

Mã trong bảng giữ nguyên theo danh sách đề xuất ban đầu. Các con số về số thẻ, ngưỡng và hạn mức là mặc định đề xuất để thử nghiệm.

| Mục | Phạm vi triển khai | Mốc |
| --- | --- | --- |
| 1.1 | Học lại trong phiên, hai lựa chọn đánh giá trên thẻ | M1 |
| 1.2 | Thay SM-2 bằng FSRS, chọn mục tiêu ghi nhớ, chuẩn bị dữ liệu cá nhân hóa | M2 |
| 1.3 | Theo dõi từ mới, đang học, đang ôn, nhớ lâu, học lại | M2 |
| 1.4 | Phát hiện từ khó nhớ và mở phiên luyện riêng | M2 |
| 1.5 | Tách hạn mức, giảm từ mới khi tồn đọng, chia phiên | M1 |
| 2.1 | Nhận diện, gợi nhớ, gõ từ, đặt câu và tiến độ theo kỹ năng | M3 |
| 2.2 | Điền từ vào câu, gợi ý và phản hồi lỗi | M3 |
| 2.4 | Luyện cụm từ và lưu thành thẻ riêng | M3 |
| 3.1 | Smart Study tự lập phiên học | M4 |
| 3.2 | Chọn dạng bài theo mức thành thạo | M4 |
| 4 | Lịch sử từng lượt, dự báo, thống kê khả năng ghi nhớ | M0, M5 |
| 5 | Bảy công cụ AI hỗ trợ học từ | M6 |

**Ngoài phạm vi** — Không làm bài phân biệt cặp từ dễ nhầm (2.3), nghe chép chính tả (2.5), đo thời gian phản hồi hoặc chấm theo tốc độ (3.3), hiển thị lịch ôn trên nút đánh giá (3.4). Giữ phát âm hiện có. Các phần 2.1, 3, 4 và 5 cũng tuân theo các loại trừ này.

## 2. Những điểm cần thay đổi trong app

| Nơi xử lý hiện tại | Điều cần lưu ý khi triển khai |
| --- | --- |
| [StudySession.jsx](src/components/StudySession.jsx) | Sau khi chấm, thẻ đầu bị bỏ khỏi hàng đợi. Tách điều phối phiên khỏi giao diện để quản lý học lại, chuyển dạng bài và hoàn tác. |
| [srs.js](src/utils/srs.js) | SM-2 đặt lịch theo ngày, đánh dấu đã ôn hôm nay cho cả lượt quên. Tách lịch dài hạn khỏi thứ tự xuất hiện trong phiên. |
| [useVocab.js](src/hooks/useVocab.js) và [storage.js](src/utils/storage.js) | Lịch sử tổng hợp theo ngày chưa cho biết từng lần trả lời. Cần lưu từng lượt và nâng cấp định dạng sao lưu. |
| [Settings.jsx](src/components/Settings.jsx) | Thay giới hạn chung và hệ số nhân khoảng cách bằng thiết lập hạn mức riêng và mục tiêu ghi nhớ. |
| [Dashboard.jsx](src/components/Dashboard.jsx) và [WordList.jsx](src/components/WordList.jsx) | Dùng chung quy tắc xác định thẻ đến hạn với màn học. Kiểm tra cả bộ lọc thư mục và tag. |

## 3. Kế hoạch theo mốc

### M0 · Lưu lịch sử và bảo vệ tiến độ

- [x] Thêm phiên bản cấu trúc dữ liệu. Sao lưu trước khi chuyển đổi, kiểm tra kết quả trước khi dùng dữ liệu mới. Nếu lỗi, cho phép mở lại dữ liệu cũ.
- [x] Tách **từ** (nội dung), **thẻ** (đơn vị có lịch ôn) và **lượt trả lời** (một sự kiện). Một từ có thể có nhiều thẻ.
- [x] Ghi một sự kiện cho mỗi lần trả lời đã xác nhận. Mỗi sự kiện có ID duy nhất để tránh ghi trùng khi nhấn hai lần.
- [x] Tách ôn theo lịch và luyện tự do. Luyện tự do có lịch sử riêng, không đổi hạn mức, lịch ôn hay tỷ lệ nhớ dài hạn.
- [x] Hoàn tác phải khôi phục cả lịch, hàng đợi, hạn mức, lỗi và thống kê. Nếu cùng một từ đã xuất hiện trước đó trong ngày, vẫn giữ lượt trước.
- [x] Cập nhật xuất, nhập, gộp và khôi phục dữ liệu. Không đưa khóa API vào lịch sử hay bản xuất chia sẻ. Kiểm tra dung lượng lưu trữ và báo lỗi nếu không lưu được.

| Dữ liệu | Trường tối thiểu đề xuất |
| --- | --- |
| Thẻ | `cardId`, `wordId`, chiều học, loại thẻ, trạng thái bộ lập lịch, hạn ôn, số lần quên dài hạn |
| Lượt trả lời | `eventId`, `sessionId`, `cardId`, `wordId`, mốc trả lời, ngày địa phương, chế độ, dạng bài, kết quả, mức đánh giá, có dùng gợi ý, hạn cũ và hạn mới, phiên bản thuật toán |
| Phiên học | Thẻ còn lại, thứ tự và điều kiện học lại, số lần thử, thẻ đã tính hạn mức, dữ liệu cần cho hoàn tác |

Mốc trả lời dùng để tính khoảng cách giữa các lần ôn. Không lưu thời điểm bắt đầu trả lời hay thời lượng phản hồi. Giữ lịch sử tổng hợp cũ để xem hoạt động và chuỗi ngày học. Không suy diễn từng đáp án từ số liệu tổng hợp.

**Nghiệm thu** — Nhập một bản sao lưu cũ hai lần ở chế độ gộp không nhân đôi dữ liệu. Thử sai → đúng → hoàn tác → tải lại, kết quả còn đúng một lượt sai và thẻ vẫn chờ học lại.

### M1 · Học lại trong phiên và hạn mức hằng ngày

#### 1.1 · Cách chấm thẻ

**Điểm cần xác nhận khi làm giao diện** — Code hiện tại dùng Quên (phím 1, giá trị 0) và Dễ (phím 2, giá trị 3). Theo yêu cầu, kế hoạch dùng đúng hai mức **Good** và **Easy**. Đề xuất đặt thao tác “Không nhớ” ở mặt trước để báo quên mà không thêm nút chấm thứ ba ở mặt sau.

| Thao tác đề xuất | Xử lý |
| --- | --- |
| Tự nhớ ra, lật thẻ bằng phím cách hoặc chạm | Hiện đáp án và đúng hai nút Good (1), Easy (2). Lật thẻ chưa ghi điểm. |
| Good | Đã tự nhớ được. Ghi kết quả Good. |
| Easy | Nhớ dễ dàng. Ghi kết quả Easy. |
| Chọn “Không nhớ” trước khi lật hoặc nộp đáp án sai | Ghi một lượt quên, hiện lời giải, đưa vào hàng học lại. Chỉ cho tiếp tục sau khi xem lời giải để tránh chấm hai lần. |
| Trả lời đúng bài có đáp án | Mặc định Good nếu không tự chấm. Nếu đã dùng gợi ý tiết lộ đáp án, chuyển sang học lại và ghi rõ lý do. |

- [x] Ánh xạ kết quả theo tên qua bộ chuyển đổi của từng thuật toán. Lượt quên dùng `Again` nội bộ. Không đổi ý nghĩa điểm 0 cũ thành Good. Không thêm Hard hoặc Again vào nhóm nút chấm.
- [x] Cập nhật cả nhãn, phím tắt và hướng dẫn khi đổi ý nghĩa phím 1. Không chấm khi người học đang nhập văn bản.

#### Quy tắc học lại

- [x] Khi quên, cho xem đáp án và ví dụ rồi đưa thẻ trở lại sau 3–5 thẻ khác. Ví dụ sai A → B → C → D → thử lại A. Chỉ giữ một bản chờ cho mỗi thẻ.
- [x] Nếu còn ít hơn 3 thẻ, cho học hết số còn lại rồi ôn lại ở cuối phiên. Nếu chỉ có một thẻ, cho người học chủ động thử lại sau khi xem lời giải.
- [x] Sau 3 lần sai cùng thẻ trong phiên, chuyển sang danh sách cần củng cố. Kết thúc phiên bình thường, giữ trạng thái cần ôn cho phiên sau. Không tự ghi nhận đã nhớ.
- [x] Lưu hàng đợi khi thoát. Một lượt quên không bị chặn bởi `isReviewedToday`, bộ lọc ngày hay hạn mức đã dùng hết.
- [x] Tách số thẻ hoàn tất, số lượt thử và số thẻ còn cần học lại. Chỉ đưa từ đã trả lời đúng vào phần đặt câu cuối phiên, mỗi từ tối đa một lần.

#### 1.5 · Cài đặt khối lượng học

| Thiết lập | Giá trị đề xuất cho người dùng mới |
| --- | --- |
| Từ mới/ngày | 10 |
| Thẻ ôn/ngày | 80 |
| Độ dài phiên | 15 thẻ, cộng lượt học lại |
| Mục tiêu học | 20 phút/ngày, tùy chọn |
| Tự giảm từ mới khi tồn đọng | Bật |

- [x] Đếm từ mới theo `wordId` khi giới thiệu lần đầu, thẻ ôn theo `cardId` ở lượt ôn đầu ngày. Các lượt học lại trong ngày không trừ thêm. Đổi thư mục hoặc tag không đặt lại hạn mức.
- [x] Với tài khoản cũ, giữ tổng ngân sách `dailyLimit` ban đầu bằng cách chia khoảng 25% cho từ mới, phần còn lại cho ôn. Cho xem và chỉnh hai giá trị khi nâng cấp. Nếu ngân sách chỉ có 1, ưu tiên ôn và cho học mới khi không có thẻ đến hạn.
- [x] Khi số thẻ quá hạn vượt ngân sách ôn còn lại, tạm dừng thêm từ mới. Khi không còn tồn đọng, khôi phục hạn mức đã đặt. Hiện rõ số thẻ còn nợ dù đã chạm giới hạn.
- [x] Mục tiêu phút dùng để định hướng phiên học, có thể dùng đồng hồ tổng phiên tùy chọn. Không suy ra điểm từng thẻ từ thời gian.

**Nghiệm thu** — Với 5 thẻ A–E, sai A, học B–D rồi làm đúng A, chỉ tính A một lần vào hạn mức. Kiểm tra thêm phiên 1 thẻ, sai liên tục, đổi bộ lọc, qua nửa đêm, thoát giữa phiên và hoàn tác.

### M2 · FSRS, trạng thái và từ khó nhớ

#### 1.2 · Chuyển thuật toán

- [x] Đánh giá [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) trên bản build Vite. Chốt phiên bản, bọc thư viện trong module lập lịch, truyền thời điểm ôn thực tế để có thể kiểm thử với đồng hồ cố định.
- [x] Cho chọn mục tiêu ghi nhớ 80%, 85%, **90% mặc định** hoặc 95%. Giải thích tác động đến lượng ôn. Khi đổi, áp dụng từ lần chấm tiếp theo. Ngừng nhân thêm `intervalMultiplier` của SM-2.
- [x] Lưu độ khó, độ ổn định trí nhớ, thời điểm ôn gần nhất và hạn tiếp theo cho từng thẻ. Tính xác suất nhớ khi cần. Phân biệt hạn theo thời điểm trong ngày và hạn theo ngày địa phương.
- [x] Để hàng đợi M1 quyết định thứ tự thử lại ngắn trong phiên. Cấu hình bước học ngắn của thư viện tương thích, tránh hai nguồn cùng thêm một thẻ. Mỗi lượt chấm hợp lệ chỉ cập nhật bộ lập lịch một lần.
- [x] Từ cũ giữ nguyên nội dung, ngày ôn kế tiếp và lịch sử. Với dữ liệu chỉ có SM-2, dùng hạn cũ đến lượt ôn thực tiếp theo rồi khởi tạo FSRS theo quy tắc chuyển đổi đã kiểm thử. Lưu nguồn dữ liệu cũ để phân biệt với lịch sử quan sát được.
- [x] Khởi đầu với tham số mặc định. Khi có đủ lịch sử thực, thử tối ưu tham số cá nhân và so sánh sai số dự báo trên các lượt mới hơn chưa dùng để tối ưu. Giữ mặc định nếu chưa chứng minh được cải thiện.

#### 1.3 · Trạng thái hiển thị

| Nhãn | Quy tắc đề xuất |
| --- | --- |
| Mới | Chưa học |
| Đang học | Đã bắt đầu, còn trong bước học ban đầu |
| Đang ôn | Đã chuyển sang ôn định kỳ, khoảng cách dưới 21 ngày |
| Nhớ lâu | Đang ôn định kỳ với khoảng cách ít nhất 21 ngày |
| Học lại | Đã từng ôn định kỳ và vừa quên, còn cần củng cố |

“Nhớ lâu” là nhãn thống kê. Hiển thị theo thẻ khi lọc chi tiết. Khi tổng hợp theo từ, dùng trạng thái yếu nhất trong các chiều đã kích hoạt, ưu tiên Học lại → Mới → Đang học → Đang ôn → Nhớ lâu. Thẻ cụm từ lưu riêng không làm tăng số từ gốc.

#### 1.4 · Từ khó nhớ

- [x] Gắn cờ khi một thẻ bị quên ở 5 lượt ôn định kỳ khác nhau. Các lần sai nối tiếp trong cùng đợt học lại chỉ tính một lần.
- [x] Hiện số lần quên, chiều học yếu và lịch sử. Cho luyện riêng, đổi ví dụ, thêm mẹo ghi nhớ thủ công hoặc dùng AI ở M6.
- [x] Sau 3 lần ôn định kỳ đúng liên tiếp, bỏ cờ đang cần hỗ trợ và giữ lịch sử. Nếu tái phát, tính đợt mới từ khi bỏ cờ.

**Nghiệm thu** — Thử thẻ mới, đúng liên tiếp, quên sau nhiều tháng, ôn trễ, chuyển ngày, thay mục tiêu ghi nhớ và khôi phục bản cũ. Kiểm tra không dồn toàn bộ từ cũ về hôm nay và không tính sai liên tục trong phiên thành 5 lần quên dài hạn.

### M3 · Luyện từ theo kỹ năng

#### 2.1 · Hai chiều học và bài gõ từ

- [x] Tách lịch Anh → Việt (nhận diện) và Việt → Anh (gợi nhớ). Vì lịch sử cũ thiếu chiều học, mặc định gắn lịch cũ cho Anh → Việt và mở dần chiều ngược khi từ đã qua bước học đầu. Tránh làm tăng đột ngột số thẻ đến hạn.
- [x] Gõ từ tiếng Anh từ nghĩa tiếng Việt. Chuẩn hóa khoảng trắng, chữ hoa và chữ thường. Hỗ trợ đáp án thay thế đã xác nhận. Chỉ rõ phần sai chính tả, ví dụ `acheive` → `achieve`.
- [x] Hiển thị tiến độ riêng cho nhận diện, gợi nhớ, chính tả, sử dụng trong câu và cụm từ. Ghi dạng bài để thống kê, tránh tạo thêm một lịch cho mọi biến thể câu hỏi.
- [x] Tận dụng phần đặt câu và giới hạn số từ hiện có. Phân biệt tự đánh giá, kết quả có đáp án và nhận xét AI. Không tự hạ lịch ôn từ nhận xét AI.

#### 2.2 · Điền từ vào câu

- [x] Dùng câu ví dụ của từ, che đúng từ hoặc dạng biến đổi đã xác nhận. Ví dụ “She worked hard to ___ her goals.” → “achieve”. Không che chuỗi ký tự nằm trong một từ khác.
- [x] Tăng dần độ khó bằng cách ẩn chữ cái đầu, sau đó ẩn nghĩa tiếng Việt. Lưu cờ dùng gợi ý để phân biệt nhớ độc lập và nhớ có hỗ trợ.
- [x] Nếu thiếu câu hợp lệ, có nhiều đáp án chưa xác định hoặc câu làm lộ đáp án, chuyển sang bài gõ từ hoặc flashcard. Cho báo lỗi và loại câu sai khỏi thống kê.

#### 2.4 · Cụm từ

- [x] Dùng dữ liệu `collocations` sẵn có để tạo bài chọn hoặc nhập phần thiếu, ví dụ “___ a decision” → “make”.
- [x] Cho xem nghĩa, câu ví dụ, lưu thành thẻ cụm từ có lịch riêng và liên kết về từ gốc. Chặn lưu trùng sau khi chuẩn hóa.
- [x] Khi làm bài, chỉ cập nhật lịch thẻ được hỏi. Nếu cụm chưa có thẻ riêng, ghi nhận là lượt luyện kỹ năng.

**Nghiệm thu** — Nhớ nghĩa nhưng gõ sai không làm mất tiến độ nhận diện. Kiểm tra câu thiếu dữ liệu, từ có nhiều nghĩa, đáp án thay thế, lưu trùng cụm và phím tắt khi con trỏ đang ở ô nhập.

### M4 · Phiên học thông minh

#### 3.1 · Chọn nội dung

- [x] Trước khi bắt đầu, hiển thị số thẻ học lại, quá hạn, đến hạn, bài bổ trợ và từ mới. Mỗi thẻ chỉ thuộc một nhóm. Cho xem số còn chờ ngoài phiên.
- [x] Áp dụng bộ lọc thư mục, tag và hạn mức. Xếp thẻ học lại đủ điều kiện trước, sau đó đến thẻ quá hạn, thẻ đến hạn, bài bổ trợ kỹ năng yếu và từ mới. Trong nhóm ôn, ưu tiên xác suất nhớ thấp hơn, rồi hạn cũ hơn.
- [x] Tránh hiện hai chiều của cùng một từ liền nhau để không lộ đáp án. Khi hết bài đến hạn, cho chọn luyện tự do hoặc kết thúc.
- [x] Cuối phiên tóm tắt số từ đã học, số lượt cần trợ giúp, từ còn yếu và đề xuất phiên tiếp theo.

#### 3.2 · Chọn dạng bài

| Tín hiệu | Dạng bài ưu tiên |
| --- | --- |
| Từ mới | Flashcard, phát âm và ví dụ |
| Nhận diện được nghĩa | Đảo chiều, gõ từ có gợi ý |
| Đã tự gợi nhớ được | Gõ từ không gợi ý, điền từ vào câu |
| Dùng đúng trong câu | Cụm từ, đặt câu, hội thoại tùy chọn |
| Sai liên tiếp | Giảm độ khó, xem ví dụ, thử lại sau các thẻ khác |

- [x] Thử quy tắc tăng một mức sau 2 lượt đúng độc lập ở hai phiên khác nhau, giảm một mức sau 2 lượt sai liên tiếp. Chỉ chọn bài phù hợp chiều đang ôn và dữ liệu sẵn có. Người học có thể tự chọn dạng bài trong luyện tự do.

**Nghiệm thu** — Kiểm tra với tài khoản mới, tài khoản tồn đọng nhiều, thư mục ít thẻ và từ thiếu ví dụ. Phiên vẫn chạy được khi không có mạng hoặc khóa AI. Tổng trước phiên khớp hàng đợi ban đầu.

### M5 · Dashboard và lịch sử từng từ (mục 4)

- [x] **Dự báo 7 ngày** — Đếm thẻ theo ngày đến hạn hiện tại. Tách nợ cũ, hạn mức và số thẻ vượt ngân sách. Ghi rõ dự báo thay đổi sau khi học.
- [x] **Tỷ lệ nhớ sau 1, 7, 30 ngày** — Tính theo khoảng cách thực tế từ lần ôn trước. Dùng nhóm 1 ngày, 6–8 ngày, 28–32 ngày và hiện rõ khoảng đo. Tử số là lượt nhớ độc lập, mẫu số là lượt kiểm tra hợp lệ đầu tiên của thẻ trong ngày trong nhóm. Loại luyện tự do, thử lại, lượt hoàn tác và dữ liệu cũ thiếu chi tiết.
- [x] **Thống kê kỹ năng** — Hiện tỷ lệ đúng kèm số lượt, phân biệt tự chấm và tự động kiểm tra. Nếu chưa có mẫu, hiện “Chưa đủ dữ liệu”. Không thay tỷ lệ thực tế bằng xác suất FSRS.
- [x] **Tiến độ** — Số từ theo 5 trạng thái, từ khó nhớ, số từ lần đầu đạt Nhớ lâu trong tháng và chuỗi ngày học.
- [x] **Chi tiết từ** — Dòng thời gian gồm ngày, chiều học, dạng bài, kết quả, gợi ý, khoảng cách và hạn tiếp theo. Cho lọc theo kỹ năng và mở phiên luyện riêng.

**Nghiệm thu** — Với 10 lượt hợp lệ ở nhóm 7 ngày, 8 lượt nhớ độc lập, 2 sai rồi thử lại đúng, báo cáo vẫn là 8/10. Kiểm tra ngày không có dữ liệu, lượt hoàn tác và sự nhất quán giữa Dashboard, danh sách và phiên học.

### M6 · Bảy công cụ AI (mục 5)

Tận dụng cấu hình Gemini và luồng kiểm tra đặt câu hiện có. Ưu tiên công cụ phục vụ trực tiếp từ khó nhớ và các bài tập thiếu dữ liệu.

| Đợt | Công cụ | Đầu vào và kết quả cần nghiệm thu |
| --- | --- | --- |
| 1 | Mẹo ghi nhớ | Từ và nghĩa đang học → mẹo liên tưởng ngắn bằng tiếng Việt. Cho sửa, lưu hoặc tạo lại từ màn từ khó nhớ. |
| 1 | Ví dụ cá nhân hóa | Từ, nghĩa và chủ đề người học chọn → câu phù hợp trình độ, có bản dịch. Chỉ thay câu cũ khi người học lưu. |
| 1 | Họ từ | Từ gốc → các dạng có thật, kèm từ loại, nghĩa và ví dụ. Cho chọn từng mục để thêm, kiểm tra trùng. |
| 2 | Truyện ngắn | Chọn 5–10 từ → truyện có đánh dấu từ mục tiêu. Liệt kê từ còn thiếu, cho chuyển các câu hợp lệ thành bài điền từ. |
| 2 | Câu hỏi theo ngữ cảnh | Từ và nghĩa → câu mới, đáp án hợp lệ, giải thích. Kiểm tra đáp án xuất hiện đúng vị trí trước khi tạo bài. |
| 3 | Phân tích lỗi | Các lượt sai đã chọn → nhóm lỗi chính tả, ngữ pháp hoặc cách dùng, kèm ví dụ và bài luyện đề xuất. Không tự sửa điểm. |
| 3 | Hội thoại | Chủ đề, trình độ và từ mục tiêu → hội thoại bằng văn bản. Cuối phiên nêu từ đã dùng, từ còn thiếu và câu sửa giữ từ mục tiêu. |

- [x] Chỉ gọi AI khi người học yêu cầu. Cho xem nội dung gửi đi, giới hạn ở dữ liệu cần cho bài đang làm. Phân tích lỗi dùng phần trả lời sai người học đồng ý lưu hoặc chọn trong phiên.
- [x] Kiểm tra cấu trúc kết quả, xử lý dữ liệu thiếu, mất mạng, hết hạn mức và lỗi API. Cho thử lại, bỏ qua hoặc dùng bài có sẵn. Lưu nội dung đã duyệt để tái sử dụng.
- [x] Hiển thị nội dung AI dưới dạng gợi ý có thể chỉnh sửa. Không tự thay nội dung gốc, tạo thẻ hoặc đổi lịch chỉ vì AI đưa ra nhận xét.

**Nghiệm thu** — Thử cả bảy luồng với dữ liệu mẫu, kết quả sai định dạng và chế độ không có khóa API. Khi tạo truyện rồi làm bài điền từ, chỉ lần nộp đáp án hợp lệ mới được ghi nhận.

## 4. Thứ tự phát hành và kiểm tra cuối

| Bản | Mốc | Kết quả người học có thể kiểm tra |
| --- | --- | --- |
| 1 | M0 → M1 | Có thể quên, học lại, hoàn tác, thoát rồi tiếp tục mà không mất thẻ. |
| 2 | M2 | Dùng FSRS với dữ liệu cũ, theo dõi trạng thái và nhận diện từ khó nhớ. |
| 3 | M3 → M4 | Học hai chiều và luyện theo ngữ cảnh trong phiên tự chọn bài. |
| 4 | M5 | Xem lịch sắp tới, tỷ lệ nhớ và lý do một từ cần ôn thêm. |
| 5 | M6 theo ba đợt | Tạo và tái sử dụng học liệu AI, luyện hội thoại và xem lại lỗi. |

**Kiểm tra trước mỗi bản**

- [x] Viết test cho phần thay đổi trong [tests/](tests/). Dùng dữ liệu mẫu và thời điểm cố định với thuật toán, hạn mức, hàng đợi và báo cáo.
- [x] Chạy `node --test`, `npm run lint`, `npm run build`. Ghi riêng lỗi có sẵn nếu có.
- [x] Kiểm tra bàn phím, cảm ứng, giao diện điện thoại, chế độ ngoại tuyến và tải lại giữa phiên.
- [x] Thử nhập bản sao lưu cũ, xuất bản mới rồi khôi phục trên hồ sơ trống. Đối chiếu số từ, số thẻ, ngày đến hạn, lịch sử và cài đặt.

**Công việc bắt đầu** — Chuẩn bị bộ dữ liệu kiểm thử gồm một từ mới, một từ quá hạn, một từ vừa quên và một từ đã nhớ lâu. Dùng cùng bộ này để kiểm tra chuyển đổi dữ liệu, học lại, hoàn tác và báo cáo qua các mốc.
