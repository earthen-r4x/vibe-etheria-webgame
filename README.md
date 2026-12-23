 
# Etheria V6

**Etheria** là dự án game RPG 3D sinh tồn, định hướng thế giới mở, PvE, PvP và Multiplayer. Được phát triển hoàn toàn bởi AI.

## 1. Công nghệ

| Thành phần | Công nghệ |
|---|---|
| Frontend | TypeScript, Vite |
| 3D Engine | Three.js |
| Backend API | Supabase Edge Functions |
| Database | Supabase PostgreSQL |
| Authentication | Supabase Auth |
| Hosting Frontend | Netlify |
| Runtime Edge Functions | Supabase Edge Runtime |

## 2. Yêu cầu hệ thống

- Windows 10/11
- Node.js
- npm
- Supabase CLI
- Tài khoản Supabase
- Git (khuyến nghị)

Kiểm tra môi trường:

```powershell
node --version
npm --version
supabase --version
```

## 3. Cài đặt dự án

Clone repository:

```powershell
git clone YOUR_REPOSITORY_URL
```

Di chuyển vào thư mục:

```powershell
cd etheria-v6-source
```

Cài đặt dependencies:

```powershell
npm install
```

Chạy môi trường phát triển:

```powershell
npm run dev
```

Build production:

```powershell
npm run build
```

## 4. Cấu hình Supabase

### Đăng nhập

```powershell
supabase login
```

Mở trình duyệt và hoàn tất xác thực bằng mã verification code.

### Khởi tạo Supabase

Nếu dự án chưa có thư mục Supabase:

```powershell
supabase init
```

Cấu trúc thư mục:

```text
etheria-v6-source/
├── src/
├── public/
├── supabase/
│   ├── config.toml
│   └── functions/
├── package.json
└── README.md
```

### Liên kết Supabase Project

```powershell
supabase link --project-ref YOUR_PROJECT_REF
```

Project Reference ID được lấy tại:

Supabase Dashboard → Project Settings → General.

## 5. Supabase Edge Functions

Edge Functions xử lý các API nghiệp vụ của Etheria.

### Tạo Function

Ví dụ tạo Function `hello-world`:

```powershell
supabase functions new hello-world
```

Đường dẫn:

```text
supabase/functions/hello-world/index.ts
```

### Ví dụ Function

```typescript
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "jsr:@supabase/server@^1";

interface ReqPayload {
  name: string;
}

export default {
  fetch: withSupabase(
    { auth: ["publishable", "secret"] },
    async (req, ctx) => {
      const { name }: ReqPayload = await req.json();

      return Response.json({
        message:
          ctx.authMode === "secret"
            ? `Hello ${name} admin!`
            : `Hello ${name}!`,
      });
    },
  ),
};
```

### Deploy Function

```powershell
supabase functions deploy hello-world
```

Endpoint:

```text
https://YOUR_PROJECT_REF.supabase.co/functions/v1/hello-world
```

## 6. Kiểm tra API

### Sử dụng PowerShell

```powershell
$headers = @{
    "Authorization" = "Bearer YOUR_PUBLISHABLE_KEY"
    "Content-Type" = "application/json"
}

$body = @{
    name = "Etheria"
} | ConvertTo-Json

Invoke-RestMethod `
    -Uri "https://YOUR_PROJECT_REF.supabase.co/functions/v1/hello-world" `
    -Method POST `
    -Headers $headers `
    -Body $body
```

Kết quả mong đợi:

```json
{
  "message": "Hello Etheria!"
}
```

### Sử dụng cURL trên Windows

Lưu ý: Dùng `curl.exe` thay vì `curl` trong PowerShell.

```powershell
curl.exe -X POST "https://YOUR_PROJECT_REF.supabase.co/functions/v1/hello-world" `
-H "Authorization: Bearer YOUR_PUBLISHABLE_KEY" `
-H "Content-Type: application/json" `
--data-raw '{"name":"Etheria"}'
```

## 7. API dự kiến cho Etheria

| Function | Chức năng |
|---|---|
| `hello-world` | Kiểm tra API |
| `player` | Hồ sơ nhân vật |
| `character` | Cấp độ và chỉ số |
| `inventory` | Quản lý túi đồ |
| `equipment` | Trang bị |
| `quest` | Nhiệm vụ |
| `guild` | Bang hội |
| `shop` | Cửa hàng |
| `admin` | Quản trị |

Đây là danh sách định hướng, không có nghĩa tất cả Function đã được triển khai.

## 8. Kiến trúc Multiplayer

```text
              ETHERIA CLIENT
              Three.js + Vite
                     |
          +----------+----------+
          |                     |
     Supabase API           Game Server
          |                     |
    Edge Functions          WebSocket
          |                     |
    PostgreSQL             Multiplayer
          |                 World Sync
          |
    Player Persistence
```

Supabase phụ trách:

- Đăng nhập và xác thực.
- Hồ sơ nhân vật.
- Túi đồ và trang bị.
- Nhiệm vụ và tiến trình.
- Dữ liệu tài khoản.

Game Server phụ trách:

- Đồng bộ vị trí người chơi.
- Multiplayer thời gian thực.
- PvP và PvE.
- AI và trạng thái thế giới.
- Kiểm tra tính hợp lệ của hành động.

Không nên sử dụng Edge Functions làm vòng lặp đồng bộ game liên tục 60 FPS.

## 9. Bảo mật

- Không đưa `sb_secret_...` vào frontend.
- Không đưa service role key vào GitHub.
- Sử dụng Supabase Auth để xác thực người chơi.
- Thiết lập Row Level Security (RLS) cho dữ liệu người chơi.
- Không tin tưởng dữ liệu chỉ do client gửi lên.
- Kiểm tra quyền truy cập tại backend.
- Không cho client tự quyết định kết quả sát thương PvP.

## 10. Deploy Frontend lên Netlify

Build:

```powershell
npm run build
```

Cấu hình Netlify:

| Thuộc tính | Giá trị |
|---|---|
| Build command | `npm run build` |
| Publish directory | `dist` |
| Node version | `22` |

Các biến môi trường cần thiết phải được cấu hình trong Netlify nếu dự án sử dụng chúng.

## 11. Troubleshooting

### Không nhận diện Supabase CLI

```powershell
supabase --version
```

Nếu không nhận diện, kiểm tra lại quá trình cài đặt CLI và PATH.

### Lỗi 401 Unauthorized

Kiểm tra:

- Publishable key.
- Authorization header.
- Cấu hình xác thực của Edge Function.

### Lỗi 404 Not Found

Kiểm tra:

- Function đã được deploy chưa.
- Tên Function có chính xác không.
- Endpoint có đúng Project Reference không.

### Lỗi PowerShell với curl

Sử dụng:

```powershell
curl.exe
```

Thay vì:

```powershell
curl
```

## 12. Development Status

| Hạng mục | Trạng thái |
|---|---|
| Three.js frontend | Vẫn còn một số bug |
| Vite build | Cần kiểm tra trên môi trường thực tế |
| Supabase CLI | Đã thiết lập |
| Supabase Edge Functions | Đã tích hợp |
| Player API | Đã triển khai |
| Database persistence | Đã triển khai |
| Multiplayer server | Chạy ổn định nhưng ping hơi cao |
| PvP server-authoritative | Chưa có ai để test |

---

**Etheria V6 — Build your world. Survive your fate.** 
