# English Reflex — Ý tưởng & Kiến trúc dự án

> Web app cá nhân (1 người dùng) giúp "đánh thức lại" phản xạ tiếng Anh trong 30 ngày, làm bước đệm cho IELTS 6.0 (cuối năm sau).
> Thiết bị chính: iPhone 13 (PWA + Web Push). Hạ tầng: Vercel.

---

## 0. Cập nhật (21/12/2026): chuyển sang mô hình "Feed thay Facebook"

Trải nghiệm chính là **một feed dọc lướt như Facebook**. Mỗi bài đăng là một thẻ học tương tác ngay tại chỗ, không còn màn hình "Hôm nay" với nút "Bắt đầu". Các mục bên dưới vẫn đúng về triết lý, nội dung và SRS. Những gì thay đổi so với bản đầu:

| Phần | Bản đã triển khai |
|---|---|
| Màn hình chính | Feed vô hạn **có điểm dừng**. Thanh "stories" phía trên: vòng tiến độ, 🔁 số thẻ ôn, 🆕 số từ mới, 🔥 chuỗi ngày |
| Loại thẻ | `new` (từ mới), `flip` (lật thẻ tự chấm), `choice` (chọn nghĩa), `cloze` (điền từ), `listen` (nghe & chọn), `scramble` (xếp chữ), `sentence` (ghép câu), `match` (ghép cặp), `fact` (Did you know?), `snippet` (mẩu đọc → bài đầy đủ), `milestone` (đạt mục tiêu 🎉), `end` (hết feed) |
| Sinh feed | `src/lib/feed.ts → buildFeed(seen)`: mỗi lô khoảng 8 thẻ. Ưu tiên ôn đến hạn, rồi từ mới (mỗi từ có quiz ngay sau), rồi thẻ nhẹ xen giữa. Dạng quiz khó dần theo "hộp" SRS. Đạt mục tiêu thì hiện thẻ 🎉, sau đó là chế độ ôn thêm (tối đa 30 thẻ), rồi thẻ 🌙 kết thúc |
| SRS | Leitner 1-2-4-7-14-30 ngày (`src/lib/srs.ts`). Ngày học đổi lúc 4h sáng giờ VN. Quiz tự chấm theo đúng/sai và tốc độ |
| Cảm giác "chơi" | Âm thanh WebAudio, combo 🔥 ×3/×5/×10, pháo giấy, hiệu ứng pop/shake, ❤️ lưu, phản ứng 👍🤯😂 |
| DB | Neon trên Vercel, PGlite khi chạy local (không cần cài gì). SQL thuần, không dùng ORM. Nội dung tự đồng bộ từ `content/` khi hash thay đổi |
| Nội dung hiện có | Tuần 1–2: 70 mục, 6 bài đọc, 18 fun fact |

Hướng dẫn chạy và deploy: xem `README.md`.

## 1. Ý tưởng

### 1.1 Vấn đề
Người dùng trình độ ~B1 (viết/đọc B2, nghe A2, nói B1) nhưng lâu không dùng nên **phản xạ chậm**: biết từ nhưng không "bật ra" kịp. Vấn đề không phải thiếu kiến thức mà là thiếu **tần suất tiếp xúc nhẹ nhàng, đều đặn**.

### 1.2 Giải pháp
Một web app thay thế thời gian lướt Facebook/TikTok bằng **10–15 phút/ngày** gồm các mini-game trí não nhẹ nhàng, lành mạnh, có cảm giác "thỏa mãn nhỏ" như chơi cờ caro hay xếp hình.

### 1.3 Triết lý thiết kế ("dĩ bất biến ứng vạn biến")
| Nguyên tắc | Cụ thể |
|---|---|
| **Ít nhưng chắc** | ~5 từ/cụm mới mỗi ngày, tổng ~150 mục trong 30 ngày. Không ôm đồm |
| **Lặp lại ngắt quãng (SRS)** | Mỗi mục được ôn đúng lúc sắp quên; mục nào chắc thì giãn ra |
| **Phản xạ > ghi nhớ thụ động** | Có đồng hồ nhẹ, trả lời nhanh → ưu tiên nhớ ra trong vài giây |
| **Không áp lực** | Không phạt, không "mất streak" gắt (có 1 "freeze" mỗi tuần), không bảng xếp hạng |
| **Vui** | Haptic, âm thanh, hiệu ứng combo, vòng tiến độ ngày, pháo giấy khi hoàn thành |
| **Xong là dừng** | Phiên học có đích rõ ràng ("Hôm nay xong rồi 🎉") — khác với feed vô tận |

### 1.4 Phạm vi nội dung
1. **Từ vựng** – từ thông dụng B1→B2, ưu tiên chủ đề IELTS-friendly (lifestyle, travel, food, tech, work, environment…).
2. **Phrasal verbs** (*set up, come across, put off…*).
3. **Collocations** (*make a decision, heavy traffic…*).
4. **Mẫu câu** (sentence patterns) dùng cho speaking/writing (*I'd rather…, It depends on…*).
5. **Bài đọc ngắn** (150–250 từ): kỹ thuật/IT, lifestyle, du lịch, khám phá thế giới, ẩm thực. Từ mục tiêu của ngày được **làm nổi trong bài đọc** để gặp lại trong ngữ cảnh.
6. **Nghe** – dùng TTS của trình duyệt (Web Speech API) để đọc từ/câu/bài đọc; luyện dictation (nghe → gõ) cho điểm yếu listening A2.

### 1.5 Các hoạt động / mini-game
| Game | Kỹ năng | Cảm giác |
|---|---|---|
| **Flashcard nhanh** (tự chấm: Quên / Khó / Được / Dễ) | Nhớ nghĩa | Vuốt thẻ như Tinder |
| **Điền từ** (cloze – điền vào câu có chỗ trống) | Ngữ cảnh, collocation | Nhẹ nhàng như sudoku |
| **Xếp chữ** (letter tiles / word scramble) | Chính tả | Giống xếp hình, Wordle |
| **Ghép cặp** (từ ↔ nghĩa / phrasal verb ↔ ví dụ) | Phản xạ nhanh | Giống memory card |
| **Sắp xếp câu** (kéo thả từ thành câu đúng) | Ngữ pháp, mẫu câu | Giống ghép hình |
| **Nghe – gõ** (dictation) | Listening | Thư giãn, lặp được |
| **Đọc & chạm từ** (bài đọc, chạm từ để xem nghĩa, thêm vào SRS) | Đọc, từ mới trong ngữ cảnh | Như đọc báo |
| **Quick-fire 60s** (cuối tuần) | Phản xạ tổng hợp | Thử thách vui |

### 1.6 Vòng lặp một ngày (≈ 10–15 phút)
```
Push notification (giờ rảnh, vd 20:00)
        │
        ▼
 Mở app (PWA) → Màn hình "Hôm nay"
        │
        ├─ 1. Ôn lại (due reviews, tối đa ~20 thẻ)   ← SRS
        ├─ 2. Học mới (5 mục + ví dụ + nghe)
        ├─ 3. Mini-game củng cố (2–3 game xoay vòng)
        └─ 4. Bài đọc ngắn (có từ của ngày)
        │
        ▼
 Hoàn thành → pháo giấy, streak +1, hẹn mai
```
Mỗi bước **bỏ qua được**; mục tiêu tối thiểu của ngày = bước 1 (ôn lại) để giữ streak.

### 1.7 Lộ trình 30 ngày
| Tuần | Trọng tâm |
|---|---|
| **1 – Khởi động** | Từ cực thông dụng, làm quen thói quen; dictation ngắn |
| **2 – Mở rộng** | Collocation + phrasal verbs; bài đọc lifestyle/food |
| **3 – Phản xạ** | Mẫu câu, sentence builder, bài đọc travel/tech; tăng tốc độ game |
| **4 – Củng cố** | Ôn tổng hợp, quick-fire, bài đọc dài hơn; đánh giá tiến bộ |

Sau 30 ngày: ~150 mục mới, đã ôn lặp 4–6 lần; có thể mở rộng nội dung IELTS (Academic word list, writing templates…) trên cùng nền tảng.

---

## 2. Kiến trúc

Vì **1 người dùng, thử nghiệm 30 ngày** → chọn kiến trúc **monolith tối giản**, ít dịch vụ nhất có thể.

### 2.1 Tổng quan
```
┌──────────────────────── iPhone 13 (Safari → "Thêm vào MH chính" = PWA) ───────────────────────┐
│  Next.js UI (React)  ·  Service Worker (push + cache offline)  ·  Web Speech API (TTS)       │
└───────────────▲───────────────────────────────────────────────────────────┬───────────────────┘
                │ HTTPS                                                     │ Web Push (APNs qua Apple)
┌───────────────┴────────────────── Vercel ─────────────────────────────────┴───────────────────┐
│  Next.js (App Router)                                                                         │
│   ├─ Pages / Server Components   (Hôm nay, Học, Game, Đọc, Tiến độ)                           │
│   ├─ Route Handlers /api/*       (lấy phiên học, ghi kết quả, đăng ký push)                   │
│   └─ Cron Job (vercel.json)  →  /api/cron/daily  →  gửi web-push                              │
└───────────────┬───────────────────────────────────────────────────────────────────────────────┘
                │ SQL
        ┌───────▼────────┐        Nội dung (từ vựng, bài đọc) do Claude Code sinh ra
        │ Postgres (Neon │ ◄──── dạng JSON/Markdown trong repo ──► script seed vào DB
        │ qua Vercel)    │
        └────────────────┘
```

### 2.2 Công nghệ đề xuất
| Lớp | Lựa chọn | Lý do |
|---|---|---|
| Framework | **Next.js 15 (App Router) + TypeScript** | 1 codebase cho UI + API, deploy Vercel 1 click |
| UI | **Tailwind CSS** + **Framer Motion** (animation) + `canvas-confetti` | Nhanh, đẹp, hiệu ứng "thỏa mãn" |
| Kéo thả | `@dnd-kit/core` | Sentence builder, xếp chữ, hoạt động tốt trên touch |
| DB | **Neon Postgres** (Vercel Marketplace) + **Drizzle ORM** | Free tier đủ; dễ migrate; type-safe |
| SRS | `ts-fsrs` (FSRS) *hoặc* SM-2 tự viết ~60 dòng | FSRS chính xác hơn; SM-2 đơn giản hơn – xem 2.5 |
| Push | `web-push` (VAPID) + Service Worker | Chuẩn W3C, không cần Firebase |
| Cron | **Vercel Cron** | Gọi `/api/cron/daily` mỗi ngày |
| Audio | **Web Speech API** (`speechSynthesis`) | Miễn phí, offline, không cần file mp3 |
| Auth | **Mật khẩu/passcode đơn** trong env + cookie httpOnly có ký | 1 người dùng, không cần OAuth |
| Test | Vitest cho logic SRS + chọn phiên học | Phần dễ sai nhất |

### 2.3 Điểm bắt buộc lưu ý cho iPhone (quan trọng)
- **Web Push trên iOS chỉ hoạt động khi iOS ≥ 16.4 và app đã "Thêm vào Màn hình chính" (PWA)**, rồi bấm cấp quyền thông báo *từ trong PWA* (phải do thao tác người dùng, không tự bật).
- Cần `manifest.webmanifest` (`display: "standalone"`, icon 180×180) + Service Worker.
- Thông báo iOS **không đảm bảo đúng từng phút**; chấp nhận sai số vài phút.
- **Vercel Hobby chỉ cho cron chạy 1 lần/ngày và có thể lệch trong vòng ~1 giờ**. Chấp nhận được cho nhắc hằng ngày. Nếu cần chính xác giờ → dùng cron-job.org (miễn phí) gọi endpoint có secret, hoặc nâng Pro.
- Giờ nhắc lưu trong DB (`settings.reminder_time`, múi giờ `Asia/Ho_Chi_Minh`). Cron chạy mỗi ngày tại 1 mốc cố định, hoặc (nếu dùng cron ngoài mỗi 15 phút) so khớp với giờ người dùng chọn.
- Nội dung nhắc nên **có giá trị**, vd: *"Hôm nay có 12 thẻ cần ôn + 5 từ mới 🌱 (~10 phút)"*, không chỉ "Hãy học đi!".

### 2.4 Mô hình dữ liệu (rút gọn)
```
items            -- mỗi "đơn vị học"
  id, type (word | phrasal | collocation | pattern), text, pos, ipa,
  meaning_vi, meaning_en, example_en, example_vi, topic, level (B1|B2),
  cloze_text, distractors (jsonb), day_index (ngày dự kiến giới thiệu), tags

reading_passages
  id, title, topic, level, body_md, word_count, target_item_ids (int[]), source

user_item_state   -- trạng thái SRS (1 dòng / item)
  item_id (PK), state (new|learning|review|relearning),
  due_at, stability, difficulty, reps, lapses, last_review_at

review_logs       -- lịch sử, để thống kê & tinh chỉnh
  id, item_id, mode (flashcard|cloze|scramble|match|dictation…),
  grade (1-4), response_ms, correct, reviewed_at

daily_progress
  date (PK), new_done, reviews_done, minutes, xp, goal_met

settings  (1 dòng)
  reminder_time, timezone, new_per_day (default 5), max_reviews (default 20),
  streak_freezes_left, tts_voice, tts_rate

push_subscriptions
  endpoint (PK), p256dh, auth, created_at
```

### 2.5 Thuật toán chọn nội dung & SRS
**Chọn phiên học mỗi ngày** (`buildDailySession()`):
1. `due` = item có `due_at <= now`, sắp theo độ trễ, **cắt tối đa N (20)**; phần dư dời sang ngày mai (tránh nợ chồng chất gây áp lực).
2. `new` = lấy tiếp **5 item mới** theo `day_index`/thứ tự; nếu hôm qua ôn bị quá nhiều lỗi (lapses cao) → giảm còn 3.
3. Game củng cố: chọn dạng game phù hợp với `type` + độ chín của item (vừa học → flashcard/ghép cặp; đã chín → cloze/dictation/sentence builder, khó hơn = sâu hơn).
4. Bài đọc: chọn bài có nhiều `target_item_ids` trùng với item học trong 2–3 ngày gần nhất.

**SRS** — 2 phương án, đề xuất bắt đầu bằng cách đơn giản:
- *Đơn giản (khuyên dùng cho MVP):* Leitner/SM-2 rút gọn, khoảng cách 1 → 2 → 4 → 7 → 14 → 30 ngày; trả lời sai thì về bậc 1; "Khó" thì giữ nguyên bậc.
- *Nâng cấp:* `ts-fsrs` — chỉ cần thay `schedule()`, schema đã có sẵn `stability/difficulty`.

Điểm "phản xạ": nếu `response_ms` < ngưỡng (vd 3s) và đúng → tự gợi ý grade "Dễ"; chậm >8s dù đúng → "Khó".

### 2.6 Pipeline nội dung (Claude Code → DB)
```
Claude Code sinh nội dung  ──►  content/*.json, content/readings/*.md   (commit vào repo, review được)
                                         │
                                  npm run db:seed (validate bằng Zod)
                                         ▼
                                      Postgres
```
- Claude sinh theo **lô** (vd 30 từ/lần) với schema cố định, có kiểm tra Zod (đủ ví dụ, đủ distractor, không trùng).
- Bài đọc: Claude viết (150–250 từ, B1→B2, có bôi đậm từ mục tiêu) và gắn `target_item_ids`.
- **Không cần bên thứ 3 ở MVP** (tránh bản quyền, API key, phụ thuộc). Có thể thêm sau: Free Dictionary API (IPA/audio), Wikipedia/Simple English để tham khảo chủ đề.
- Nội dung nằm trong repo → có lịch sử, sửa lỗi dễ, không phụ thuộc runtime.

### 2.7 Cấu trúc thư mục
```
app-english/
├─ docs/PROJECT.md
├─ content/
│   ├─ items/week1.json … week4.json
│   └─ readings/*.md
├─ public/  manifest.webmanifest · sw.js · icons/
├─ src/
│   ├─ app/
│   │   ├─ (app)/today/ · learn/ · review/ · games/[type]/ · read/[id]/ · progress/ · settings/
│   │   ├─ login/
│   │   └─ api/ session/ · review/ · push/subscribe/ · cron/daily/
│   ├─ components/ (Flashcard, ClozeGame, TileScramble, MatchPairs, SentenceBuilder, Dictation, Reader, StreakRing, Confetti)
│   ├─ lib/ srs.ts · session.ts · push.ts · tts.ts · auth.ts · haptics.ts
│   └─ db/ schema.ts · client.ts · seed.ts
├─ drizzle/  (migrations)
├─ vercel.json   (crons)
└─ .env.example  (DATABASE_URL, VAPID_*, APP_PASSCODE, CRON_SECRET)
```

### 2.8 Bảo mật (mức vừa đủ)
- Passcode duy nhất + cookie httpOnly/secure; mọi `/api/*` kiểm tra cookie.
- `/api/cron/*` yêu cầu header `Authorization: Bearer CRON_SECRET`.
- Khoá VAPID & DB URL chỉ nằm trong env của Vercel; không commit.

### 2.9 Thiết kế giao diện
- **Mobile-first** (iPhone 13: 390×844), thao tác 1 tay, nút lớn ở nửa dưới màn hình, tôn trọng safe-area.
- Bảng màu dịu (nền kem/xanh nhạt), 1 màu nhấn; font dễ đọc; **dark mode** theo hệ thống.
- Micro-feedback: rung nhẹ khi đúng (`navigator.vibrate` không có trên iOS → dùng hiệu ứng thị giác/âm thanh thay thế), nảy/co giãn khi chọn đúng, lắc nhẹ khi sai (không đỏ gắt), combo ×2 ×3, vòng tiến độ ngày đầy dần.
- Một màn hình "Hôm nay" duy nhất, 1 nút chính "Bắt đầu" — không gây quá tải lựa chọn.

---

## 3. Lộ trình triển khai (xây app)

| Giai đoạn | Việc | Kết quả |
|---|---|---|
| **M0 (0.5 ngày)** | Khởi tạo Next.js + Tailwind + Drizzle + deploy Vercel + auth passcode | Site chạy được trên iPhone |
| **M1 (1–2 ngày)** | Schema, seed tuần 1 (~35 mục), SRS đơn giản, màn "Hôm nay" + Flashcard | **Dùng được hằng ngày từ đây** |
| **M2 (1–2 ngày)** | PWA + Web Push + Vercel Cron + trang cài đặt giờ nhắc | Nhắc hằng ngày hoạt động |
| **M3 (2–3 ngày)** | Cloze, Xếp chữ, Ghép cặp, Dictation (TTS) + hiệu ứng | Có cảm giác "chơi" |
| **M4 (1–2 ngày)** | Bài đọc + chạm từ + tiến độ/streak | Đủ bộ tính năng 30 ngày |
| **M5 (liên tục)** | Claude sinh nội dung tuần 2–4 trong lúc đang dùng; chỉnh theo trải nghiệm | Nội dung đủ 30 ngày |

> Ưu tiên: **dùng sớm** (hết M1 là học được) rồi cải tiến — để thói quen hình thành càng sớm càng tốt.

## 4. Đo hiệu quả sau 30 ngày
- Tỉ lệ nhớ đúng ở lần ôn thứ 3+ (≥ 85%).
- `response_ms` trung bình giảm so với tuần 1 (chỉ số phản xạ).
- Số ngày hoàn thành mục tối thiểu / 30 (mục tiêu ≥ 24).
- Tự đánh giá: thử nói/viết 3 câu dùng từ mới mỗi tuần.

## 5. Rủi ro & cách giảm
| Rủi ro | Giảm thiểu |
|---|---|
| Push iOS không tới / bị tắt | Hướng dẫn cài PWA đúng; trang kiểm tra "Gửi thử thông báo"; fallback: đặt báo thức lặp trên iPhone |
| Vercel Cron Hobby lệch giờ | Chấp nhận ±1h hoặc dùng cron-job.org |
| Chán, bỏ ngày | Phiên ngắn, streak freeze, nội dung đa dạng, không phạt |
| Nội dung AI sai/gượng | Zod validate + duyệt lô nhỏ trước khi seed; nút "báo lỗi mục này" |
| Quá tải ôn tập | Trần 20 thẻ/ngày, dồn dư sang hôm sau |
| Scope phình to | Giữ MVP = M0–M2; game & bài đọc làm dần |

## 6. Hướng mở rộng (sau 30 ngày → IELTS 6.0)
Academic Word List, mẫu câu Writing Task 1/2, shadowing/speaking có ghi âm, listening với audio thật, bài đọc dạng IELTS, thống kê điểm yếu theo kỹ năng.
