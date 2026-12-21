/**
 * Lặp lại ngắt quãng kiểu Leitner (đơn giản, dễ đoán):
 * box 0 = vừa giới thiệu; box 1..6 → ôn lại sau 1, 2, 4, 7, 14, 30 ngày.
 *
 * Grade: 1 = Quên, 2 = Khó, 3 = Được, 4 = Dễ
 */
export const INTERVAL_DAYS = [0, 1, 2, 4, 7, 14, 30] as const;
export const MAX_BOX = INTERVAL_DAYS.length - 1;

export type Grade = 1 | 2 | 3 | 4;

export interface SrsState {
  box: number;
  reps: number;
  lapses: number;
}

const MIN = 60_000;
const DAY = 24 * 60 * MIN;

export function schedule(prev: SrsState, grade: Grade, now = new Date()) {
  let box = prev.box;
  let lapses = prev.lapses;
  let dueMs: number;

  if (grade === 1) {
    // Quên: về box 1, gặp lại sau ~10 phút (trong cùng buổi lướt) rồi ngày mai
    lapses += prev.box >= 1 ? 1 : 0;
    box = 1;
    dueMs = 10 * MIN;
  } else if (grade === 2) {
    box = Math.max(1, box);
    dueMs = Math.max(1, Math.floor(INTERVAL_DAYS[box] / 2)) * DAY;
  } else {
    box = Math.min(MAX_BOX, box + (grade === 4 ? 2 : 1));
    dueMs = INTERVAL_DAYS[box] * DAY;
  }

  // Ôn theo ngày: dồn hạn về 4h sáng để "ngày mai" là ngày mai, không phải đúng 24h sau
  let due = new Date(now.getTime() + dueMs);
  if (dueMs >= DAY) due = startOfLearningDay(due);

  return { box, reps: prev.reps + 1, lapses, dueAt: due };
}

/** Tự chấm điểm cho các mini-game dựa vào đúng/sai và tốc độ phản xạ. */
export function autoGrade(correct: boolean, ms: number): Grade {
  if (!correct) return 1;
  if (ms > 12_000) return 2;
  return 3;
}

/** Mốc 4h sáng (giờ VN, UTC+7) của ngày chứa `d`: thức khuya tới 1–2h sáng vẫn tính là hôm trước. */
export function startOfLearningDay(d: Date) {
  const VN = 7 * 60 * MIN;
  const shift = 4 * 60 * MIN;
  const local = d.getTime() + VN - shift;
  const dayStart = Math.floor(local / DAY) * DAY;
  return new Date(dayStart - VN + shift);
}

/** Ngày học hiện tại dạng YYYY-MM-DD (theo giờ VN, đổi ngày lúc 4h sáng). */
export function learningDay(d = new Date()) {
  const s = startOfLearningDay(d);
  return new Date(s.getTime() + 7 * 60 * MIN).toISOString().slice(0, 10);
}
