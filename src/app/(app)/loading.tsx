/**
 * Khung trang hiện NGAY khi bấm chuyển tab (Next prefetch sẵn phần này),
 * trong lúc server lấy dữ liệu cho trang Tiến độ / Đã lưu / Cài đặt / Bài đọc.
 */
export default function Loading() {
  return (
    <main className="pt-safe mx-auto max-w-md animate-pulse px-4 pb-32">
      <div className="mt-6 h-8 w-40 rounded-xl bg-neutral-200 dark:bg-white/10" />
      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="card h-20" />
        <div className="card h-20" />
      </div>
      <div className="card mt-4 h-48" />
      <div className="card mt-4 h-32" />
    </main>
  );
}
