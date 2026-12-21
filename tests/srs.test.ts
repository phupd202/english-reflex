import { describe, expect, it } from "vitest";
import { autoGrade, learningDay, schedule, startOfLearningDay } from "../src/lib/srs";

const at = (iso: string) => new Date(iso);

describe("schedule (Leitner)", () => {
  const now = at("2026-12-21T13:00:00Z"); // 20:00 giờ VN

  it("trả lời đúng → lên 1 hộp, hạn là 4h sáng ngày hôm sau (giờ VN)", () => {
    const r = schedule({ box: 0, reps: 0, lapses: 0 }, 3, now);
    expect(r.box).toBe(1);
    expect(r.dueAt.toISOString()).toBe("2026-12-21T21:00:00.000Z"); // 04:00 ngày 22/12 giờ VN
  });

  it("'Dễ' nhảy 2 hộp", () => {
    expect(schedule({ box: 1, reps: 1, lapses: 0 }, 4, now).box).toBe(3);
  });

  it("'Quên' về hộp 1, gặp lại sau 10 phút, tăng lapses", () => {
    const r = schedule({ box: 4, reps: 5, lapses: 0 }, 1, now);
    expect(r.box).toBe(1);
    expect(r.lapses).toBe(1);
    expect(r.dueAt.getTime() - now.getTime()).toBe(10 * 60_000);
  });

  it("không vượt hộp tối đa", () => {
    expect(schedule({ box: 6, reps: 9, lapses: 0 }, 4, now).box).toBe(6);
  });
});

describe("ngày học (đổi ngày lúc 4h sáng giờ VN)", () => {
  it("1h sáng vẫn tính là hôm trước", () => {
    expect(learningDay(at("2026-12-21T18:00:00Z"))).toBe("2026-12-21"); // 01:00 22/12 VN
  });
  it("5h sáng là ngày mới", () => {
    expect(learningDay(at("2026-12-21T22:00:00Z"))).toBe("2026-12-22"); // 05:00 22/12 VN
  });
  it("startOfLearningDay = 04:00 giờ VN", () => {
    expect(startOfLearningDay(at("2026-12-21T13:00:00Z")).toISOString()).toBe("2026-12-20T21:00:00.000Z");
  });
});

describe("autoGrade", () => {
  it("sai → 1, đúng chậm → 2, đúng → 3", () => {
    expect(autoGrade(false, 1000)).toBe(1);
    expect(autoGrade(true, 15000)).toBe(2);
    expect(autoGrade(true, 2000)).toBe(3);
  });
});
