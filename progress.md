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


## Phase 20 — Sửa lỗi điện thoại, multiplayer và thanh chat (xong, 2026-12-23)
- [x] Vùng cần điều khiển không còn che thanh vật phẩm và các nút
- [x] Máy chủ chỉ được trừ máu (PvP), không ghi đè máu/thể lực; gục ngã xong vào lại được
- [x] Token hết hạn được làm mới; vũ khí máy chủ không biết được quy đổi
- [x] `003_move_jumps.sql`: tải bản lưu ở xa không còn bị kẹt vị trí (cần chạy trên Supabase)
- [x] Thanh chat trên màn hình chơi; bỏ tổ đội và bang hội (bảng cũ trong database vẫn giữ)
- [x] Hiện rương, bẫy, mưa, nhiệm vụ; tiếng mưa chỉ khi mưa; bia mộ không mất đồ; save cũ giữ rương

## Phase 21 — Vị trí người chơi khác và tên (xong, 2026-12-24)
- [x] Chuyển sang dự án Supabase ở Singapore
- [x] Báo lỗi khi không vào được máy chủ và tự thử lại
- [x] Vị trí gửi thẳng giữa người chơi qua Realtime Broadcast (10 lần/giây), chuyển động được làm mượt; polling vẫn dự phòng và máy chủ vẫn quyết định PvP
- [x] Đặt và đổi tên người chơi trong bảng Tài khoản

## Phase 22 — Tỉ lệ giao diện (xong, 2026-12-24)
- [x] Cài đặt → Tỉ lệ giao diện 70–140% cho HUD, bảng và nút cảm ứng; được lưu lại
- [x] Màn hình nhỏ tự giới hạn mức phóng to để các nút không đè nhau

## Phase 23 — Rời phòng, đồng bộ hoạt ảnh, chat (xong, 2026-12-24)
- [x] Về menu, đóng trang hoặc AFK 10 phút thì rời phòng; người im lặng quá 90 giây (mất mạng, tắt máy) bị ẩn
- [x] Đồng bộ đi/chạy/nhảy/bơi/lăn/đánh/ngồi, đồ cầm và trang bị của người khác
- [x] Tin nhắn chat ẩn sau 30 giây (database vẫn giữ)

## Phase 24 — Thế giới chung của phòng (xong, 2026-12-24)
- [x] Phòng riêng dùng chung công trình và cây, đá đã khai thác; ban đầu lấy từ người mở phòng
- [x] Khách không mất công trình của mình; rời phòng thì trở lại như cũ
- [x] Nhận bản sửa chuyển phòng và kiểm tra cấu hình Supabase từ bản v11 của người dùng

## Phase 25 — Đồng bộ thế giới qua database, CAS chống ghi đè (xong, 2026-12-24)
- [x] Server `entity_upsert` dùng CAS: `WHERE id = ? AND room_id = ? AND revision = baseRev`; trả `409 REV_CONFLICT` kèm `{ entities, revision }` khi xung đột
- [x] Client gửi `baseRev` và đọc `revision` từ response; nhận 409 thì gọi `reloadAndReplayFrom` để hoà giải với thay đổi local chưa lưu
- [x] `structureKey` lượng tử hoá theo grid 0.5 m cho piece và 1 cm cho còn lại (khớp `snapPlacement`), chống lệch key do float
- [x] `loadWorld` so cả `revision` lẫn content diff; nhánh `by === self` bỏ
- [x] `receive` nhận `WorldOps` trước khi kiểm tra `known`; ops tới khi `world === null` được buffer và áp sau khi `loadWorld`
- [x] `loadWorld` poll mỗi 2 giây bất kể `worldDirty`, chỉ bỏ qua full-load khi có thay đổi cấu trúc chưa lưu
- [x] `exportSave()` không spread `sharedWorld()` nữa → `clock.at` (Date.now) không lọt vào save, round-trip JSON pass
- [x] `npm run verify` đạt mã thoát 0; 72/72 unit test

## Phase 26 — Đồng hồ thế giới, thời tiết và thời gian chung (xong, 2026-12-24)
- [x] `WorldClock` (`timeOfDay`, `day`, `at`) đưa vào `RoomWorld`; `resolveClock` ngoại suy theo `Date.now() - at` để hai client vào lúc khác nhau vẫn cùng giờ
- [x] `rainIntensity` đưa vào `RoomWorld`; `simulation` cập nhật từ `weather.intensity` ở `init`, `update`, `loadSave`
- [x] `enterRoomWorld` áp `resolveClock(world.clock)`, tính lại `weather` và ưu tiên `world.rainIntensity` nếu có
- [x] `syncClockFrom` (ngưỡng 3 phút game ≈ 0.05 h) và `syncRainFrom` kéo lại khi lệch nhiều; poll mỗi 2 giây
- [x] Phòng `world` cũng nạp lại từ DB mỗi lần vào phòng; không còn dòng `if (roomId === 'world') return` trong `syncWorld`
- [x] Hai tab cùng phòng sau ~2 giây khớp giờ trong ≤ 1 phút game, cùng mưa/nắng, cùng ánh sáng

## Phase 27 — Tối ưu cỏ và render (xong, 2026-12-25)
- [x] Cỏ chia chunk 8×8 m, mỗi chunk một `InstancedMesh` riêng; di chuyển chỉ tạo/huỷ ~9 chunk ở biên thay vì dựng lại 12–20k blade
- [x] `frustumCulled = true` theo bounding sphere từng chunk; `castShadow = false` cho cỏ
- [x] `MeshLambertMaterial` thay cho `MeshStandardMaterial`, vertex color gradient gốc→ngọn, blade cong nhiều đốt thon nhọn
- [x] Bụi cỏ (clumping) 4–8 blade cùng tông màu; gió 2 tầng; nghiêng nhẹ ±0.1 rad
- [x] Chunk toàn đá/tuyết/nước bỏ qua từ góc chunk, không sample từng blade
- [x] `disposeWorld` gọi `Grass.dispose()` thay vì `disposeTree(grass.mesh)` — tránh dispose lặp lại cùng geometry/material
- [x] `renderer.applySettings` đổi bóng đổ/antialias không đổi logic chất lượng; cỏ vẫn dùng `GRASS[base] * grassDensity`
- [x] FPS trong game sau tối ưu ổn định hơn khi di chuyển

## Phase 28 — Đồng bộ sinh vật host-authoritative (xong, 2026-12-25)
- [x] Host là người có `id` nhỏ nhất trong phòng; `isCreatureHost` và `simulation.setCreatureAuthority(isHost)` tự cập nhật khi `state()` poll xong
- [x] Host chạy `creatures.update(dt, creatureTargets)` với tất cả người chơi trong phòng (mục tiêu gần nhất)
- [x] Host phát `CreatureSnap[]` qua P2P mỗi 200 ms (`CREATURE_SYNC_MS`); `CreatureNetEvent` (strike, shots) đẩy ngay
- [x] Non-host không chạy AI; `applySnapshot` lưu target, `interpolate(dt)` nội suy tuyến tính mỗi frame
- [x] Nội suy tuyến tính đúng điểm đến sau 200 ms; nếu snapshot đến trễ thì ngoại suy tối đa 100 ms; teleport (respawn, xuất hiện lần đầu, cách > 30 m) snap tức thời
- [x] `serverTick(0.1)` chạy trên host khi local `paused` hoặc `dead` → sinh vật không đứng yên cho cả phòng khi host ấn ESC
- [x] Non-host gửi `creatureHit` lên host khi đánh trúng; host `hitById` áp dụng và phát lại snapshot chuẩn
- [x] `applySyncedStrike` kiểm tra `targetId` (chỉ nhận đòn đánh vào chính mình), khoảng cách và `dodgeTimer`

## Phase 29 — Đồng bộ bia mộ, đồ rơi và trạng thái chết (xong, 2026-12-25)
- [x] `GravePacket` (`gravePut` / `graveRemove`) qua P2P; `remoteGraves` lưu trên client; `getSnapshot().grave` trả bia ưu tiên của mình, không có thì bia gần nhất
- [x] `DroppedItem.uid` (`<netId>:<id>`) định danh xuyên client; `dropPut` / `dropRemove` qua P2P; `remoteDrops` map trên client
- [x] `nearbyDrop` gộp cả đồ local và đồ remote; `interact` nhặt đồ remote thì phát `dropRemove`
- [x] `exportSave()` không lưu `uid` → round-trip JSON test vẫn pass
- [x] `DeathPacket` (`died` / `revived`) qua P2P; `deadRemoteIds` ẩn avatar người chết; `markRemoteDead/Alive` lọc khỏi `remotePlayers` và `creatureTargets`
- [x] `remoteTarget` bỏ qua người chơi đã chết (không thể chém xác)
- [x] Khi người chơi chết: `buryBelongings` phát `gravePut`, `deathOutbox` phát `died`; khi hồi sinh: `start()` phát `revived`
- [x] `setAuthoritativeState` và `moveRemote` lọc `deadRemoteIds` để poll không kéo avatar chết trở lại

## Phase 30 — Dọn dẹp và hoàn thiện (xong, 2026-12-25)
- [x] Thêm `[Dd]esktop.ini` vào `.gitignore`; hướng dẫn `git rm --cached` cho file đã track trước đó
- [x] Đưa `CREATURE_SYNC_MS` sang `creatures.ts` để `simulation` dùng chung, tránh hai hằng số lệch nhau
- [x] `serve` Edge Function `entity_upsert`/`entity_state` dùng CAS atomic (`WHERE revision = baseRev`), insert lần đầu trả `revision = 1`, race insert → 409
- [x] `npm run verify` đạt mã thoát 0; 72/72 unit test xanh

## Còn tồn tại
- Chạy thử với dự án Supabase thật ở Singapore (đã deploy nhưng chưa có stress test nhiều người)
- Bản lưu do client gửi lên, chưa chống gian lận; chơi khách thì mất khi tải lại
- Tắt tab đột ngột có thể mất tối đa ~30 giây tiến trình (chu kỳ autosave)
- Model là khối tạm; chưa thử trên thiết bị thật, chưa thử màn hình dọc
- Cân bằng chiến đấu và giá nâng ba lô cần người chơi thử
- Rương và bẫy vẫn là state cục bộ, chưa đồng bộ giữa các máy
- Chưa có chuyển host tự động khi host rời phòng giữa chừng (chọn lại khi `state()` poll xong, có thể trễ ~500 ms)
- Bia mộ không lưu DB: người vào phòng sau khi đã có người chết sẽ không thấy bia cũ
- Đồ rơi không lưu DB: tương tự bia mộ, chỉ đồng bộ trong phiên chơi
- Sinh vật không lưu DB: khi phòng vắng rồi vào lại, quái sinh lại theo seed
- Phòng `world` đang chia sẻ thế giới qua DB; UI mô tả cũ ("mỗi người một bản") có thể gây nhầm lẫn cho người chơi mới
- Chưa có: sóc, gà, gấu, rắn, hang động, khóa mục tiêu
- Chưa có: mái, pháo/Tesla/cối, máy phát, quyền tổ đội

## Tiếp theo
- Đồng bộ rương và bẫy qua P2P (cùng cơ chế với bia mộ và đồ rơi)
- Chuyển host tức thời khi host rời (bỏ phụ thuộc vào poll 500 ms)
- Lưu bia mộ và đồ rơi vào `RoomWorld` để người vào muộn cũng thấy
- Stress test 4+ người cùng phòng, đo payload `entity_upsert`
- Thử trên thiết bị thật (iOS Safari, Android Chrome) và màn hình dọc
- Hoàn thiện Phase 4 còn lại: mái, pháo/Tesla/cối, máy phát, quyền tổ đội

## Phase 31 — Xóa và đổi tên phòng (2026-12-25)
- [x] Chủ phòng (người mở tên phòng đầu tiên) đổi tên hoặc xóa được phòng; không áp dụng cho `world`
- [x] Đổi tên chuyển theo thế giới phòng và chat; người khác trong phòng được đưa về `world` kèm thông báo
- [x] `entity_upsert` nhận tới 128 KB (các action khác giữ 16 KB), xử lý mục tồn đọng về giới hạn payload
- [ ] Cần deploy lại Edge Function `etheria-authoritative`

## Phase 32 — Toàn màn hình (2026-12-26)
- [x] Cài đặt → Toàn màn hình; ô tự bỏ chọn khi thoát bằng Esc; bị mờ trên trình duyệt không hỗ trợ (ví dụ Safari trên iPhone)
- [x] Không lưu lại: trình duyệt chỉ cho bật toàn màn hình sau một thao tác của người chơi
