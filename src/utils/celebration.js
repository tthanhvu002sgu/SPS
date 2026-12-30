const REMEMBER_MESSAGES = [
  'Trí nhớ siêu đỉnh!',
  'Nhớ chuẩn quá!',
  'Tuyệt vời!',
  'Xuất sắc luôn!',
  'Đỉnh của chóp!',
  'Phong độ quá tốt!',
];

const CORRECT_MESSAGES = [
  'Chính xác tuyệt đối!',
  'Chuẩn không cần chỉnh!',
  'Quá giỏi luôn!',
  'Tuyệt vời!',
  'Đúng rồi, tiếp tục nhé!',
  'Bén quá bạn ơi!',
];

const COMBO_MESSAGES = [
  'Đang vào guồng cực cháy!',
  'Không gì cản nổi bạn!',
  'Siêu trí nhớ đang bật!',
  'Chuỗi thắng quá ấn tượng!',
];

const SESSION_QUOTES = [
  'Mỗi phiên học hôm nay là một bước tiến vững chắc cho trí nhớ dài hạn!',
  'Kiên trì từng chút một sẽ tạo nên kết quả phi thường. Quá tự hào về bạn!',
  'Não bộ của bạn vừa được nạp thêm năng lượng mới. Nghỉ ngơi chút nhé!',
  'Bạn đã hoàn thành mục tiêu thật xuất sắc. Hẹn gặp lại ở phiên tiếp theo!',
];

function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

export function buildCelebrationPayload(type, options = {}) {
  const combo = options.combo || 0;
  if (type === 'session_complete') {
    return {
      id: Date.now() + Math.random(),
      type,
      title: options.isTest ? 'Hoàn thành bài kiểm tra!' : 'Hoàn thành phiên học!',
      subtitle: pickRandom(SESSION_QUOTES),
      stats: options.stats || null,
    };
  }
  const isCombo = combo >= 3;
  const title = isCombo
    ? pickRandom(COMBO_MESSAGES)
    : type === 'remember'
      ? pickRandom(REMEMBER_MESSAGES)
      : pickRandom(CORRECT_MESSAGES);
  const subtitle =
    type === 'remember' ? 'Bạn đã ghi nhớ từ này' : 'Câu trả lời chính xác';
  return {
    id: Date.now() + Math.random(),
    type,
    title,
    subtitle,
    combo,
  };
}
