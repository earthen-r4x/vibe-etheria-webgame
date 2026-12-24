# Tiến độ Etheria

## Phase 1 — Nền tảng (xong, 2026-12-22)
- [x] Thế giới 3D 400x400 m: địa hình, hồ, rừng, núi tuyết, tàn tích
- [x] Camera góc nhìn thứ ba: xoay, zoom, tránh xuyên địa hình/vật cản
- [x] Di chuyển, chạy, nhảy, né, chém (chỉ hoạt ảnh), thể lực, rơi mất máu
- [x] Ngày đêm, bầu trời mây, bóng đổ, bloom, cỏ lay theo gió
- [x] HUD và cài đặt tiếng Việt, bản đồ, điều khiển cảm ứng
- [x] netlify.toml + SPA fallback

## Phase 2 — Sinh tồn (xong, 2026-12-22)
- [x] Chặt cây, khai thác đá, 8 loại quặng, Ether, quả mọng, cát, nước hồ
- [x] Đói, khát, thân nhiệt, trạng thái; chết và hồi sinh
- [x] Túi đồ, 16 công thức chế tạo, lửa trại, lều (ngủ), lò nung

## Cập nhật theo phản hồi + phần đầu Phase 4 (xong, 2026-12-22)
- [x] Ô vật phẩm 5 + 10 (+10 ba lô), trang bị mũ/áo/quần/giày
- [x] Cầm công cụ và chuột trái để khai thác; nhặt nguyên liệu trên đất
- [x] 4 khu vực hiếm cho mithril, adamantium, orichalcum, Ether
- [x] Ngồi/lăn, cấp độ, điểm kỹ năng, 3 phép
- [x] Thỏ, hươu, lợn rừng, sói, zombie (ban đêm) với AI né, đỡ, phản công

## Tài khoản, lưu tiến trình, xây căn cứ (xong, 2026-12-23)
- [x] Đăng ký/đăng nhập Supabase, tự lưu, từ chối ghi đè từ thiết bị cũ; SQL + RLS
- [x] Tường gỗ/đá, cửa, sàn, tháp cung; quái phá công trình chắn đường
- [x] Ba lô 5 cấp (+5 ô mỗi cấp, tối đa +25)

## Giao diện biểu tượng (xong, 2026-12-23)
- [x] HUD, nút cảm ứng, gợi ý, thông báo, ô trang bị dùng biểu tượng; bố cục cho điện thoại ngang

## Âm thanh khai thác (2026-12-23)
- [x] Âm thanh do chủ dự án cung cấp: chặt cây, cây đổ, cuốc đá, đá vỡ (src/assets/sfx)

## Còn tồn tại
- Chạy thử với dự án Supabase và hoạt động tốt
- Bản lưu do client gửi lên, chưa chống gian lận; chơi khách thì mất khi tải lại
- Tắt tab đột ngột có thể mất tối đa 30 giây tiến trình
- Model là khối tạm; chưa thử trên thiết bị thật, chưa thử màn hình dọc
- Cân bằng chiến đấu và giá nâng ba lô cần người chơi thử
- Chưa có: sóc, gà, gấu, rắn, hang động, khóa mục tiêu
- Chưa có: mái, pháo/Tesla/cối, máy phát, quyền tổ đội

## Tiếp theo
Phần còn lại của Phase 3 (sa mạc, vùng độc, thời tiết, rương), sau đó boss rồi nhiều người chơi.

## Phase 7 — Sinh tồn nâng cao và thao tác đồ (xong, 2026-12-23)
- [x] Bản đồ 800×800 m, biên và bản đồ nhỏ đồng bộ
- [x] Quái tăng 35% máu/sát thương, 8% tốc độ
- [x] Bơi dưới nước, giữ độ cao dưới mặt nước
- [x] Kéo ô ra ngoài túi để rơi vật phẩm 3D; kéo ô sang ô khác để di chuyển/chồng
- [x] Chết mất toàn bộ đồ/trang bị; bia mộ tại chỗ chết, mở để lấy lại
- [x] 8 công thức mới: dây thừng, đuốc, bộ sửa chữa, nồi nấu, bộ lọc nước, áo choàng, giáo sắt, thuốc hồi phục
- [x] Hover/long-press hiện chi tiết vật phẩm đầy đủ
- [x] Giao diện panel/túi responsive cho PC và mobile
- [x] `npm run verify` đạt mã thoát 0

## Phase 8 — Giao diện tạm dừng và đồ họa (xong, 2026-12-23)
- [x] Panel tạm dừng được thiết kế lại cho Esc/nút Tạm dừng
- [x] Preset đồ họa Thấp/Vừa/Cao/Siêu cao và Tùy chỉnh
- [x] Nút Cài đặt tùy chỉnh mở panel riêng, không trùng màn hình đồ họa preset
- [x] Cài đặt thực tế: phân giải, tầm nhìn, bóng đổ, texture, khử răng cưa, cỏ, hậu kỳ và bloom
- [x] Chỉ sắt/bạc có nug rơi lộ thiên; vàng, kim cương, than, mithril, adamantium, orichalcum và Ether chỉ được đào
- [x] `npm run verify` đạt mã thoát 0

## Phase 9 — Âm thanh môi trường (xong, 2026-12-23)
- [x] Tích hợp `src/assets/environment/bird_music.mp3` làm tiếng chim ban ngày
- [x] Tích hợp `src/assets/environment/raining.mp3` làm ambient mưa, tăng âm lượng ban đêm
- [x] Ambient dùng Web Audio loop, tương thích unlock mobile/iOS và nút bật/tắt âm thanh
- [x] `npm run verify` đạt mã thoát 0

## Phase 10 — Đồ họa, thế giới và combat nâng cao (xong, 2026-12-23)
- [x] Khử răng cưa WebGL/SMAA và nút cài đặt tùy chỉnh
- [x] Âm nhặt vật phẩm bằng chuông hai nốt nhẹ
- [x] Animation bơi, bị đau và máu
- [x] Bản đồ 1200×1200 m với 8 khu quặng hiếm/cực hiếm có ngưỡng giáp
- [x] Khu quặng hiếm/cực hiếm mở cho mọi trang bị; độ khó đến từ địa hình và quái
- [x] Bộ xương cung thủ, nhện và projectile quái
- [x] Mặt trời/mặt trăng 3D, bóng cỏ và texture nước mới
- [x] C khi chạy/lăn, C khi đi/ngồi, tự đứng sau 1 giây khi di chuyển
- [x] `npm run verify` đạt mã thoát 0; 43 unit tests

## Phase 11 — Core slice: thời tiết, biome và khám phá (xong, 2026-12-23)
- [x] Weather deterministically theo seed/thời gian; mưa ảnh hưởng nhiệt độ core
- [x] Sa mạc và vùng độc, vùng độc tích lũy poison và gây sát thương
- [x] Ancient Guardian với 3 giai đoạn HP, tăng tốc độ/sát thương theo phase
- [x] Rương mở một lần và bẫy kích hoạt một lần, có lưu tiến trình
- [x] Quest tracker 3 nhiệm vụ (sa mạc → rương → boss), lưu trong save
- [x] Không triển khai multiplayer/server-authoritative; không đổi backend
- [x] `npm run typecheck`, `npm test`, `npm run build` đạt mã thoát 0

## Phase 12 — Multiplayer server-authoritative (xong, 2026-12-23)
- [x] Nối Supabase access token vào Edge Function `etheria-authoritative`
- [x] Join/leave theo tài khoản, move theo thời gian thực
- [x] Poll state và render người chơi khác
- [x] Attack chỉ gửi target/weapon/request_id; server xác thực damage và HP
- [x] Không đưa service_role key vào frontend
- [x] `npm run verify` đạt mã thoát 0; 49 unit tests

## Phase 13 — Cài đặt điều khiển (xong, 2026-12-23)
- [x] Tách Cài đặt đồ họa và Cài đặt điều khiển
- [x] Remap di chuyển, nhảy, chạy, ngồi/lăn, tương tác, menu, phép và hotbar
- [x] Phím trùng được hoán đổi tự động
- [x] Cấu hình được lưu và áp dụng ngay
- [x] E2E xác nhận đổi E thành F rồi dùng F để nhặt
- [x] Giữ đầy đủ cài đặt đồ họa: phân giải, tầm nhìn, bóng đổ, texture, SMAA, cỏ, hậu kỳ và bloom

## Phase 14 — Multiplayer đầy đủ (đã deploy server, 2026-12-23)
- [x] Edge Function server-authoritative cho join/move/state/attack/leave
- [x] Chat room, party, guild, room browser và reconnect
- [x] Character, inventory, stats, world entities và player buildings
- [x] RPC move/attack, duplicate request guard, cooldown và range validation
- [x] RLS + service_role server-only + migration SQL
- [x] Frontend multiplayer panel, chat, party, guild, room
- [x] Unit test server client và E2E mở multiplayer panel
- [x] Deploy migration 002 và Edge Function `etheria-authoritative`
- [x] Test production join, state, move, leave và server-authoritative attack

## Phase 15 — Joystick mobile tự do (xong, 2026-12-23)
- [x] Joystick chỉ kích hoạt cho pointerType touch
- [x] Chạm nửa trái tạo joystick tại vị trí chạm
- [x] Không còn neo cố định ở một góc
- [x] Knob giới hạn trong vòng và reset khi thả
- [x] E2E mobile xác nhận vị trí và trạng thái active

## Phase 16 — Icon dây thừng (xong, 2026-12-23)
- [x] Vẽ lại dây thừng thành cuộn dây với vòng xoắn và đoạn dây tự do
- [x] Tách khỏi icon lá/cỏ
- [x] Unit test xác nhận item rope dùng icon riêng

## Phase 17 — Font tiêu đề fantasy (xong, 2026-12-23)
- [x] Đổi h1/h2 sang Cinzel
- [x] Giữ fallback Palatino/Book Antiqua
- [x] Font UI nội dung vẫn dùng hệ thống
- [x] Tải font bằng display=swap

## Phase 18 — Poppins/Roboto (xong, 2026-12-23)
- [x] Dùng đúng Google Fonts @import Poppins + Roboto
- [x] Poppins làm font UI và tiêu đề
- [x] Bỏ link Cinzel cũ

## Phase 19 — Thông số runtime (xong, 2026-12-23)
- [x] FPS và frame time realtime
- [x] Ping và packet loss server
- [x] Trạng thái server
- [x] Checkbox bật/tắt trong Cài đặt đồ họa


## Phase 13 — Sửa lỗi điện thoại, multiplayer và thanh chat (2026-12-23)
- [x] Vùng cần điều khiển không còn che thanh vật phẩm và các nút
- [x] Máy chủ chỉ được trừ máu (PvP), không ghi đè máu/thể lực; gục ngã xong vào lại được
- [x] Token hết hạn được làm mới; vũ khí máy chủ không biết được quy đổi
- [x] `003_move_jumps.sql`: tải bản lưu ở xa không còn bị kẹt vị trí (cần chạy trên Supabase)
- [x] Thanh chat trên màn hình chơi; bỏ tổ đội và bang hội (bảng cũ trong database vẫn giữ)
- [x] Hiện rương, bẫy, mưa, nhiệm vụ; tiếng mưa chỉ khi mưa; bia mộ không mất đồ; save cũ giữ rương

Còn tồn tại: chưa thử với máy chủ Supabase thật; đồ đạc và PvE vẫn tính ở máy người chơi nên chưa chống gian lận hoàn toàn.


## Phase 14 — Vị trí người chơi khác và tên (2026-12-24)
- [x] Chuyển sang dự án Supabase ở Singapore
- [x] Báo lỗi khi không vào được máy chủ và tự thử lại
- [x] Vị trí gửi thẳng giữa người chơi qua Realtime Broadcast (10 lần/giây), chuyển động được làm mượt; polling vẫn dự phòng và máy chủ vẫn quyết định PvP
- [x] Đặt và đổi tên người chơi trong bảng Tài khoản

Còn tồn tại: kênh Broadcast công khai, mới dùng để hiển thị; chưa thử Realtime trên máy chủ thật.


## Phase 15 — Tỉ lệ giao diện (2026-12-24)
- [x] Cài đặt → Tỉ lệ giao diện 70–140% cho HUD, bảng và nút cảm ứng; được lưu lại
- [x] Màn hình nhỏ tự giới hạn mức phóng to để các nút không đè nhau


## Phase 16 — Rời phòng, đồng bộ hoạt ảnh, chat (2026-12-24)
- [x] Về menu, đóng trang hoặc AFK 10 phút thì rời phòng; người im lặng quá 90 giây (mất mạng, tắt máy) bị ẩn
- [x] Đồng bộ đi/chạy/nhảy/bơi/lăn/đánh/ngồi, đồ cầm và trang bị của người khác
- [x] Tin nhắn chat ẩn sau 30 giây (database vẫn giữ)


## Phase 17 — Thế giới chung của phòng (2026-12-24)
- [x] Phòng riêng dùng chung công trình và cây, đá đã khai thác; ban đầu lấy từ người mở phòng
- [x] Khách không mất công trình của mình; rời phòng thì trở lại như cũ
- [x] Nhận bản sửa chuyển phòng và kiểm tra cấu hình Supabase từ bản v11 của người dùng

Còn tồn tại: phòng world không dùng chung; quái, rương, thời gian chưa đồng bộ; ai ở trong phòng cũng sửa được thế giới phòng.
