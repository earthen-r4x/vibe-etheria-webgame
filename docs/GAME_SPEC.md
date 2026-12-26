# Game Spec: Etheria

RPG sinh tồn 3D góc nhìn thứ ba. Engine: Three.js (WebGL2). Đích: Netlify.

## Slice 1 — Phase 1: Nền tảng
- **Thế giới** 400x400 m, sinh tất định theo seed: đồng cỏ, rừng, hồ nước, núi đá, đỉnh tuyết, tàn tích.
- **Di chuyển**: đi 4 m/s, chạy 7.5 m/s (tốn 12 thể lực/s), nhảy, né (20 thể lực, 0.35 s).
- Hết thể lực: không chạy/né được cho tới khi hồi lại 25.
- Rơi với vận tốc > 13 m/s thì mất máu; hết máu thì chết và hồi sinh.
- **Va chạm**: cây, đá, cột; không lội sâu quá 1.1 m; không leo dốc quá đứng.
- **Camera**: xoay 360 độ, zoom 3-14 m, không xuyên địa hình/vật cản.
- **Ngày đêm**: 1 ngày = 12 phút.
- **Nghiệm thu**: `npm run verify` mã thoát 0, không lỗi console; PC và cảm ứng.

## Slice 2 — Phase 2: Sinh tồn và chế tạo
- **Thu thập** (E): mỗi 0.7 s một nhát; di chuyển thì hủy; tài nguyên mọc lại sau 180 s.
- **Công cụ**: cuốc đá cho than, sắt, Ether; cuốc sắt cho bạc, vàng, kim cương, mithril; cuốc mithril cho adamantium, orichalcum.
- **Đói** -0.08/s, **khát** -0.12/s (gấp đôi khi quá nóng). Về 0 thì mất máu. Khát dưới 15 thì thể lực tối đa còn 50.
- **Thân nhiệt** theo giờ, độ cao, nước, lửa, lều, áo choàng; dưới 35°C mất máu.
- **Chế tạo** có thời gian; một số công thức cần đứng cạnh lửa trại hoặc lò nung. Lửa cháy 300 s.
- **Nghiệm thu**: test đơn vị + E2E thu thập → chế tạo → đặt lửa → nấu → ăn.

## Slice 3 — Ô đồ, công cụ, sinh vật, kỹ năng (thay quy tắc thu thập của Slice 2)
- 5 ô cầm tay + 10 ô túi; ba lô 5 cấp, mỗi cấp +5 ô (tối đa +25). Nâng cấp khi đang đeo cấp liền trước, nguyên liệu hiếm dần. Trang bị: mũ, áo, quần, giày, ba lô.
- Cành cây, đá cuội, cỏ sợi, quả, quặng lộ thiên: nhặt bằng E. Quặng càng hiếm càng ít.
- Cây, đá, mạch quặng: phải cầm đúng công cụ và đánh bằng chuột trái.
- Mithril, adamantium, orichalcum, Ether: chỉ có trong 4 khu vực hiếm có canh giữ.
- C: lăn (miễn sát thương) khi đang giao tranh, ngồi nghỉ khi an toàn.
- Sinh vật phải khó đánh: báo trước đòn, né, đỡ, phản combo, bỏ chạy; sơ hở lúc hụt đòn.
- Lên cấp nhận 2 điểm: 6 chỉ số hoặc 3 phép (cầu lửa, hồi phục, sóng băng).

## Slice 4 — Tài khoản và lưu tiến trình (Supabase)
- Chơi khách vẫn được; đăng nhập email/mật khẩu để lưu trên máy chủ (không dùng localStorage làm dữ liệu game).
- Tài khoản mới nhận tiến trình đang chơi; tài khoản đã có bản lưu thì bản lưu thay thế tiến trình khách.
- Tự lưu mỗi 30 s, khi tạm dừng, chết, ẩn tab. Lỗi tải thì không bao giờ ghi đè. Hai thiết bị cùng ghi thì thiết bị cũ bị từ chối (revision).
- RLS: mỗi người chỉ đọc/ghi bản lưu của mình. Dữ liệu do client gửi lên, chưa chống gian lận (cần máy chủ ở Phase 5).

## Slice 5 — Xây căn cứ và tháp cung
- Tường gỗ, tường đá, cửa, sàn, tháp cung; đặt theo lưới, xoay theo hướng nhìn (90°).
- Tường, cửa đóng, tháp chặn đường người và quái; quái đang săn sẽ phá công trình chắn đường.
- Cửa mở/đóng bằng E. Cầm rìu hoặc cuốc đánh công trình 3 lần để thu lại (nguyên vẹn thì được trả lại vật phẩm).
- Tháp cung bắn quái hung dữ trong 14 m, mỗi 1.2 s.

## Slice 6 — Giao diện bằng biểu tượng
- Chỉ số, nút menu, nút cảm ứng, gợi ý tương tác, thông báo nhặt đồ dùng biểu tượng; nhãn chữ giữ trong `aria-label`/`title`.
- Điện thoại: nút Đánh lớn dưới ngón cái (hiện vật đang cầm), các nút khác xếp vòng cung.
- Nghiệm thu: ở khung 826x288 không thành phần HUD nào chồng nhau.

## Slice 7 — Cơ chế sinh tồn nâng cao và giao diện thao tác
- **Bản đồ**: mở rộng thế giới từ 400×400 m lên 800×800 m. Cửa sông, rừng và vùng hiếm được sinh theo cùng seed; người chơi không thể đi quá biên.
- **Khó hơn**: quái có +35% máu, +35% sát thương và +8% tốc độ; điều chỉnh áp dụng cho quái sinh ra mới, quái đang tồn tại và zombie ban đêm.
- **Bơi**: khi nền sâu hơn 0.3 m dưới mực nước, người chơi có trạng thái bơi, được di chuyển ngang và giữ độ cao dưới mặt nước; không bị coi là đứng trên mặt đất.
- **Rơi đồ**: kéo một ô trong túi ra ngoài panel là vứt; vật phẩm rơi tại chân người chơi, có vật thể 3D và có thể nhặt lại. Kéo ô sang ô khác thì đổi/chồng ô như trước.
- **Bia mộ**: chết làm mất toàn bộ ô đồ và trang bị, tạo bia mộ tại vị trí chết. Đi tới bia mộ và mở tương tác để khôi phục nguyên toàn bộ vật phẩm/trang bị; chỉ có một bia mộ đang hoạt động.
- **Chế tạo**: thêm tối thiểu 8 vật phẩm có công thức mới (dây thừng, đuốc, bộ sửa chữa, nồi nấu, bộ lọc nước, áo choàng giữ ấm, giáo sắt, thuốc hồi phục).
- **Chi tiết vật phẩm**: di chuột vào ô hoặc giữ ô trên mobile hiện tên, độ hiếm, loại, số xếp chồng và toàn bộ chỉ số/hiệu ứng.
- **Giao diện**: bố cục túi, nút hành động và panel có trạng thái rõ hơn; các thao tác phải dùng được bằng chuột lẫn touch.
- **Nghiệm thu**: test đơn vị xác nhận kích thước bản đồ, scale quái, bơi, rơi đồ, bia mộ; `npm run verify` mã thoát 0, không lỗi console, chạy thử PC/mobile.

## Slice 8 — Tạm dừng, đồ họa và khai thác quặng
- **Tạm dừng**: Esc hoặc nút Tạm dừng mở panel mới có tiếp tục, cài đặt đồ họa, bật/tắt âm thanh và về menu; bố cục rõ trên PC/mobile.
- **Đồ họa**: có preset Thấp/Vừa/Cao/Siêu cao và Tùy chỉnh; điều chỉnh tỷ lệ phân giải, tầm nhìn, bóng đổ, texture, khử răng cưa, mật độ cỏ, hậu kỳ và bloom.
- **Quặng**: sắt/bạc vẫn có thể rơi lộ thiên; vàng, kim cương, than, mithril, adamantium, orichalcum và Ether chỉ có trong mạch và phải đào bằng cuốc phù hợp.
- **Nghiệm thu**: `npm run verify` mã thoát 0; test xác nhận chỉ `nug_iron`/`nug_silver` xuất hiện rời, các quặng còn lại không có pickup.

## Slice 9 — Âm thanh môi trường
- **Tiếng chim**: phát vòng lặp ban ngày với âm lượng thấp, tự dừng khi vào ban đêm.
- **Tiếng mưa**: phát vòng lặp liên tục; âm lượng tăng vào ban đêm.
- **Nút âm thanh**: tắt/bật dừng hoặc khôi phục toàn bộ ambient; âm thanh được mở sau thao tác đầu tiên để tương thích mobile/iOS.
- **Tài nguyên**: `src/assets/environment/bird_music.mp3` và `src/assets/environment/raining.mp3` được đóng gói vào build.
- **Nghiệm thu**: `npm run verify` mã thoát 0, browser playtest không lỗi console.

## Slice 10 — Đồ họa, thế giới và combat nâng cao
- **Khử răng cưa**: bật/tắt khử răng cưa thực sự bằng WebGL antialias và SMAA; cài đặt tùy chỉnh có nút riêng.
- **Âm nhặt**: dùng chuông hai nốt nhẹ, không dùng preset synth hiện tại.
- **Bơi**: nhân vật có animation chèo tay/chân, thân nghiêng và bồng bềnh.
- **Bản đồ**: mở rộng lên 1200×1200 m; thêm 8 khu quặng hiếm/cực hiếm, không yêu cầu trang bị mạnh để vào.
- **Quái**: thêm bộ xương bắn cung và nhện; có animation windup, hit, recover; projectile của quái có thể trúng người chơi.
- **Hiệu ứng**: người chơi bị đánh có animation bị đau và hiệu ứng máu; quái bị đánh có hit-flash/recover.
- **Mặt trời/mặt trăng**: vật thể 3D hiển thị rõ theo chu kỳ ngày đêm.
- **Cỏ**: Ultra có bóng đổ trên cỏ.
- **Nước**: texture màu và normal map nước được tái tạo theo seed, không có sọc lặp rõ.
- **Lăn/ngồi**: C khi chạy hoặc đang giao tranh lăn; C khi đi bình thường ngồi; nếu vẫn di chuyển sau 1 giây thì đứng lên.
- **Nghiệm thu**: test đơn vị cho kích thước map, ngưỡng quặng, quái mới; `npm run verify` mã thoát 0.

## Slice 11 — Multiplayer server-authoritative
- **Xác thực**: dùng Supabase access token trong header `Authorization`.
- **Endpoint**: `https://irfzvojtefigtwtoawjy.supabase.co/functions/v1/etheria-authoritative`.
- **Join**: sau đăng nhập, frontend gửi `join` và nhận player ID server.
- **Movement**: frontend gửi `move` giới hạn theo thời gian; server là nguồn vị trí cuối.
- **State**: polling `state` nhận danh sách player và đồng bộ remote players.
- **Vị trí trực tiếp**: client phát `{id,x,z,facing}` qua Supabase Realtime Broadcast kênh `etheria-motion:<room>`; chỉ nhận id đang có trong phòng và cách vị trí máy chủ không quá 15 m. PvP vẫn dùng vị trí trên máy chủ.
- **Tên**: lưu trong `user_metadata.display_name`, gửi khi `join`; mặc định không lấy từ email.
- **Combat**: khi đánh player khác, frontend chỉ gửi target/weapon/request_id; server tính damage/HP/cooldown.
- **Leave**: đăng xuất hoặc đóng trang gửi `leave`.
- **Nghiệm thu**: unit test request `join`/`attack`, `npm run verify` mã thoát 0.

## Slice 12 — Cài đặt điều khiển
- **Tách màn hình**: Cài đặt đồ họa và Cài đặt điều khiển là hai panel riêng.
- **Remap**: đổi phím di chuyển, nhảy, chạy, ngồi/lăn, tương tác, túi đồ, nhân vật, bản đồ, tạm dừng, phép và ô cầm tay.
- **Xung đột**: khi chọn một phím đã dùng, hai hành động được hoán đổi thay vì chạy cùng lúc.
- **Lưu**: bindings được lưu trong SafeStorage và áp dụng ngay khi đóng panel.
- **Nghiệm thu**: E2E đổi E thành F rồi dùng F để nhặt vật phẩm; unit test validate key binding.

## Slice 13 — Multiplayer server-authoritative hoàn chỉnh
- **Authentication**: Supabase JWT là nguồn identity; client không gửi `user_id`.
- **Rooms**: `join`, `leave`, `state` theo `room_id`; tối đa 100 player/room.
- **Movement**: server clamp biên 1200×1200, tốc độ tối đa 7.5 m/s, chặn NaN/Infinity.
- **Combat**: server tính damage, cooldown, distance, target/room, HP; `request_id` chống duplicate.
- **Chat**: `chat_send`/`chat_state`, 500 ký tự, rate limit 1 message/s.
- **World state**: `entity_state`, `entity_upsert`, `building_upsert` server-authoritative.
- **Reconnect**: `join` upsert lại player; server trả `session_id`, `revision`.
- **Security**: RLS, service_role chỉ trong Edge Function, không trả secret/stack trace.
- **Nghiệm thu**: unit test contract + `npm run verify`; deploy Edge Function và migration trước production.

## Slice 14 — Joystick mobile tự do
- **Mobile only**: chỉ kích hoạt joystick khi pointerType === 'touch'.
- **Vị trí**: joystick không neo cố định; chạm vào nửa trái màn hình để tạo joystick tại vị trí chạm.
- **Giới hạn**: knob chỉ di chuyển trong vòng joystick, reset khi thả.
- **PC**: không hiển thị hoặc thay đổi điều khiển chuột/phím.
- **Nghiệm thu**: E2E mobile xác nhận joystick xuất hiện tại tọa độ chạm và biến mất khi thả.

## Slice 15 — Icon dây thừng
- **Hình dạng**: cuộn dây tròn với hai vòng xoắn, đoạn dây tự do và nút thắt.
- **Khác biệt**: không dùng icon lá/cỏ; icon có stroke riêng, rõ ở kích thước 52×52.
- **Nghiệm thu**: item `rope` có icon `rope`; `npm run verify` mã thoát 0.

## Slice 16 — Font tiêu đề fantasy
- **Font**: tiêu đề h1/h2 dùng Cinzel, fallback Palatino/Book Antiqua.
- **UI**: font hệ thống vẫn dùng cho nội dung để giữ độ dễ đọc.
- **Tải**: dùng `display=swap`, không chặn game khi font không tải.
- **Nghiệm thu**: `npm run verify` mã thoát 0, không lỗi console.

## Slice 17 — Poppins/Roboto
- **Import**: dùng đúng Google Fonts `@import` Poppins + Roboto.
- **UI**: Poppins làm font chính cho giao diện và tiêu đề.
- **Fallback**: Roboto, system-ui và sans-serif.
- **Nghiệm thu**: `npm run verify` mã thoát 0.

## Slice 18 — Thông số runtime
- **FPS**: đo từ frame time trung bình 120 frame.
- **Frame time**: hiển thị ms/frame.
- **Ping**: đo thời gian round-trip `state` server.
- **Loss**: tỷ lệ request server thất bại.
- **Server**: trạng thái kết nối.
- **Bật/tắt**: checkbox `Hiện thông số runtime` trong Cài đặt đồ họa.
- **Nghiệm thu**: unit test stats + `npm run verify` mã thoát 0.

## Slice 11 — Core slice: thời tiết, biome và khám phá
- **Thời tiết**: trạng thái mưa/tĩnh lặng được sinh deterministically theo seed và thời gian; mưa làm giảm nhiệt độ tác động.
- **Biome**: thêm sa mạc khô và vùng độc; vùng độc tích lũy độc tính và gây sát thương theo thời gian.
- **Boss**: thêm Ancient Guardian với 3 giai đoạn HP, sát thương/tốc độ tăng theo giai đoạn và phần thưởng khi đánh bại.
- **Rương/bẫy**: rương có thể mở một lần để nhận vật phẩm; bẫy chỉ kích hoạt một lần, gây sát thương và độc.
- **Quest tracker**: 3 nhiệm vụ core (đến sa mạc, mở rương, đánh bại boss) được theo dõi trong snapshot và lưu tiến trình.
- **Phạm vi**: chỉ gameplay core, không thêm multiplayer/server-authoritative; renderer/HUD chỉ hiển thị dữ liệu đã có nếu không cần thay đổi kiến trúc.
- **Nghiệm thu**: test unit xác nhận weather determinism, biome, poison, boss phase, chest/trap và quest progression; `npm run verify` mã thoát 0.


## Slice 12 — Thanh chat và đồng bộ máu
- **Chat**: thanh chat trên màn hình chơi, mở bằng Enter hoặc chạm; khi gõ không điều khiển nhân vật. Bỏ tổ đội và bang hội.
- **Máu**: client giữ máu/thể lực; chỉ áp phần máu máy chủ trừ do PvP.
- **Âm mưa**: chỉ phát khi trời đang mưa (thay cho quy tắc phát liên tục ở Slice 9).

## Tỉ lệ giao diện

- `uiScale` 0.7–1.4 (mặc định 1), áp dụng bằng CSS `zoom` cho `#ui-root`; phóng to bị giới hạn ở `max(1, cạnh ngắn / 340)`.

## Hiện diện và hoạt ảnh

- Chỉ ở trong phòng khi đã vào thế giới; về menu/đóng trang gửi `leave` (keepalive). AFK 10 phút: về menu.
- Heartbeat `move` mỗi 20 giây; client ẩn người có `updated_at` cũ hơn 90 giây.
- Broadcast kèm `pose` (motion, sitting, y, đòn đánh/lăn/bị đau, đồ cầm, trang bị), được kiểm tra khi nhận.
- Chat hiển thị 30 giây.


## Thế giới của phòng

- Phòng khác `world`: `{structures, depleted}` lưu ở `etheria_world_entities` id `w:<room>`, thay đổi gửi qua kênh Broadcast; đọc lại mỗi 5 giây.
- Thế giới cá nhân được cất riêng khi ở trong phòng và là thứ được lưu vào save.


## Quản lý phòng

- `room_delete` / `room_rename`: chỉ chủ phòng, không áp dụng cho `world`. Đổi tên chuyển theo thế giới và chat; người khác trong phòng được đưa về `world`.

## Toàn màn hình

- Công tắc trong Cài đặt dùng Fullscreen API trên `document.documentElement`; trạng thái theo `fullscreenchange`, không lưu.
