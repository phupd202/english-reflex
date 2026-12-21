# English Reflex 🌱

Web app cá nhân giúp lấy lại phản xạ tiếng Anh bằng cách **lướt feed như Facebook**: mỗi "bài đăng" là một thẻ học tương tác (từ mới, chọn nghĩa, điền từ, xếp chữ, ghép câu, nghe, ghép cặp, fun fact, mẩu đọc). Lặp lại ngắt quãng, có điểm dừng, nhắc mỗi ngày qua thông báo trên iPhone.

Ý tưởng & kiến trúc: [docs/PROJECT.md](docs/PROJECT.md)

## Chạy trên máy

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # test thuật toán SRS
```

Không cần cài database: khi không có `DATABASE_URL`, app dùng **PGlite** (Postgres nhúng), dữ liệu nằm trong `.data/`. Xoá thư mục này để làm lại từ đầu.

## Deploy lên Vercel + cài trên iPhone (≈ 15 phút)

1. **Đẩy code lên GitHub** (repo private), rồi vào vercel.com → *Add New Project* → chọn repo.
2. **Database**: trong project Vercel → *Storage* → *Create* → **Neon (Postgres)** → Connect. Vercel tự thêm `DATABASE_URL`. Bảng và nội dung học được tạo tự động ở lần chạy đầu.
3. **Tạo khoá thông báo** trên máy: `npm run vapid` → được Public Key và Private Key.
4. **Environment Variables** (Settings → Environment Variables):

   | Tên | Giá trị |
   |---|---|
   | `APP_PASSCODE` | mật khẩu đăng nhập bạn tự đặt |
   | `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Public Key ở bước 3 |
   | `VAPID_PRIVATE_KEY` | Private Key ở bước 3 |
   | `VAPID_SUBJECT` | `mailto:<email của bạn>` |
   | `CRON_SECRET` | chuỗi ngẫu nhiên bất kỳ (≥ 16 ký tự) |

5. **Redeploy**. Cron trong `vercel.json` sẽ gửi nhắc lúc **20:00 giờ VN** mỗi ngày. Gói Hobby có thể lệch tối đa khoảng 1 giờ.
6. **Trên iPhone (iOS 16.4 trở lên)**: mở link bằng **Safari** → nút *Chia sẻ* → **Thêm vào MH chính** → mở app từ biểu tượng *Reflex* → đăng nhập → *Cài đặt* → **Bật thông báo** → *Gửi thông báo thử*.

   > iOS chỉ cho Web Push khi app đã được thêm vào Màn hình chính và mở từ đó.

### Muốn nhắc đúng giờ tự chọn?
Dùng cron-job.org (miễn phí): tạo job **mỗi giờ** gọi
`GET https://<app>.vercel.app/api/cron/daily?hourly=1` với header `Authorization: Bearer <CRON_SECRET>`.
Thông báo chỉ được gửi vào giờ bạn chọn trong *Cài đặt*. Khi đó có thể xoá phần `crons` trong `vercel.json`.

## Thêm nội dung (nhờ Claude Code)

Nội dung nằm trong `content/` và được kiểm tra bằng Zod khi chạy:

- `content/items/weekN.json`: 5 mục/ngày (từ vựng, phrasal verb, collocation, mẫu câu). Sau khi tạo tuần mới, thêm `import` vào `src/lib/content.ts`.
- `content/passages.json`: bài đọc 150–250 từ, từ mục tiêu viết dạng `**word**` và có trong `glossary`.
- `content/facts.json`: các thẻ "Did you know?".

Deploy lại là DB tự cập nhật (so sánh hash nội dung). Tiến độ học không bị mất.

Ví dụ prompt: *"Tạo content/items/week3.json (ngày 15–21) theo đúng schema của week2.json, chủ đề: health, shopping, jobs, culture, weather, social media, IELTS speaking part 1; kèm 2 bài đọc mới."*

## Cấu trúc

```
content/            nội dung học (JSON)
src/lib/            db (Neon/PGlite) · content sync · srs · feed generator · events · push · auth
src/components/     Feed, StatsBar, cards/ (các loại thẻ)
src/app/(app)/      Feed (/), read/[key], saved, progress, settings
src/app/api/        feed · events · read · settings · push · cron · login/logout
public/sw.js        service worker (nhận push)
```
