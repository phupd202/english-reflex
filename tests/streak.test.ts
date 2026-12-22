import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../src/lib/db", () => ({ q: vi.fn(), q1: vi.fn() }));

const { streakFrom } = await import("../src/lib/feed");

describe("streakFrom", () => {
  it("đếm liên tiếp tới hôm nay", () => {
    expect(streakFrom(["2026-12-22", "2026-12-21", "2026-12-20"], "2026-12-22")).toBe(3);
  });
  it("hôm nay chưa xong vẫn giữ chuỗi tới hôm qua", () => {
    expect(streakFrom(["2026-12-21", "2026-12-20"], "2026-12-22")).toBe(2);
  });
  it("đứt chuỗi khi thiếu 1 ngày", () => {
    expect(streakFrom(["2026-12-22", "2026-12-20"], "2026-12-22")).toBe(1);
  });
  it("không có ngày nào", () => {
    expect(streakFrom([], "2026-12-22")).toBe(0);
  });
});
