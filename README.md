# Etheria

RPG sinh tồn 3D trên web (Three.js + TypeScript + Vite). Hiện ở **Phase 2, kèm sinh vật và kỹ năng của Phase 4**: chơi đơn, chưa có server.
Dựng từ template `vibe-webgame-template`; quy tắc kiến trúc ở `AGENTS.md`, tiến độ ở `progress.md`.

## Chạy thử
```bash
npm install
npm run dev      # http://localhost:5173
npm run verify   # typecheck, test, build, budget, chạy thử trên trình duyệt (cần Chrome/Edge)
```

## Điều khiển
WASD đi, Shift chạy, Space nhảy, C ngồi (an toàn) hoặc lăn (giao tranh), chuột xoay camera, lăn chuột zoom.
Chuột trái: đánh, khai thác bằng công cụ đang cầm, ăn/đặt vật đang cầm. E nhặt, lấy nước, ngủ.
1-5 chọn ô cầm tay, Q/R/F phép, I túi đồ, Tab nhân vật, M bản đồ, Esc/P tạm dừng.
Điện thoại: cần điều khiển trái, vuốt xoay camera, chụm zoom, các nút bên phải.

Trong màn hình **Tạm dừng → Cài đặt điều khiển**, có thể đổi phím di chuyển, nhảy,
chạy, ngồi/lăn, tương tác, túi đồ, nhân vật, bản đồ, tạm dừng, phép và ô cầm tay.
Các phím trùng nhau được tự động hoán đổi để tránh một phím kích hoạt hai hành động.

## Deploy lên Netlify từ GitHub
1. Đẩy mã nguồn lên repository GitHub của bạn.
2. Netlify: **Add new site → Import an existing project**, chọn repository.
3. Netlify đọc `netlify.toml` (lệnh `npm run build`, thư mục `dist`). Bấm **Deploy**.

Bản hiện tại chưa cần biến môi trường. Supabase và server multiplayer sẽ được hướng dẫn ở Phase 5.

## Cài đặt Supabase (tài khoản và lưu tiến trình)

1. Trong dự án Supabase, mở **SQL Editor**, dán toàn bộ `supabase/migrations/001_saves.sql` rồi bấm **Run**.
2. **Authentication → URL Configuration**: đặt **Site URL** và **Redirect URLs** là địa chỉ trang Netlify.
3. Muốn đăng ký xong vào chơi ngay (khi thử nghiệm): **Authentication → Sign In / Providers → Email**, tắt **Confirm email**.
4. `.env.production` chứa Project URL và publishable key (công khai được, dữ liệu được bảo vệ bằng RLS).
   Dùng dự án khác thì sửa file này hoặc đặt biến môi trường trên Netlify; chạy `npm run dev` thì chép `.env.example` thành `.env.local`.

## Server xác thực Etheria

Frontend gọi Edge Function:

```text
https://shatxzeigjpvouqcveqm.supabase.co/functions/v1/etheria-authoritative
```

Sau khi đăng nhập, frontend tự:
- Gửi `join` với Supabase access token.
- Gửi `move` theo khoảng thời gian thực.
- Gọi `state` để nhận người chơi khác.
- Gửi `attack` server-authoritative khi đánh người chơi khác.
- Gửi `leave` khi đăng xuất hoặc đóng trang.

Không đặt `SUPABASE_SERVICE_ROLE_KEY` trong `VITE_*`. Edge Function phải xác thực JWT và tự tính damage.

### Deploy server đầy đủ

1. Chạy `supabase/migrations/002_authoritative.sql` trong Supabase SQL Editor.
2. Deploy `supabase/functions/etheria-authoritative/index.ts`:

```powershell
npx supabase functions deploy etheria-authoritative --project-ref shatxzeigjpvouqcveqm
```

3. Trong Supabase Edge Functions secrets, đặt:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`

Không đưa `SUPABASE_SERVICE_ROLE_KEY` vào `.env.production`, `VITE_*`, frontend hoặc Git.

Không bao giờ đưa secret key hoặc `service_role` key vào mã nguồn hay biến `VITE_*`.
