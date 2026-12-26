import { createClient } from "npm:@supabase/supabase-js@2";

type Json = Record<string, unknown>;

const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY");
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
if (!SUPABASE_URL) throw new Error("SUPABASE_URL is required");
if (!SUPABASE_ANON_KEY) throw new Error("SUPABASE_ANON_KEY is required");
if (!SUPABASE_SERVICE_ROLE_KEY) throw new Error("SUPABASE_SERVICE_ROLE_KEY is required");

const allowedOrigins = new Set([
  "https://jolly-cascaron-e8b188.netlify.app",
  "http://localhost:5173",
]);
const weapons: Record<string, number> = {
  wood_spear: 16,
  iron_sword: 28,
  mithril_sword: 40,
  orichalcum_blade: 58,
  bare_hands: 5,
};
const serviceClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const authClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

function responseHeaders(req: Request): Headers {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Vary": "Origin",
  });
  const origin = req.headers.get("Origin");
  if (origin && allowedOrigins.has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "authorization, apikey, content-type, x-client-info");
    headers.set("Access-Control-Max-Age", "86400");
  }
  return headers;
}

function json(req: Request, status: number, body: Json): Response {
  return new Response(JSON.stringify(body), { status, headers: responseHeaders(req) });
}

function fail(req: Request, status: number, code: string, message: string, action?: string): Response {
  return json(req, status, {
    ok: false,
    ...(action ? { action } : {}),
    serverTime: Date.now(),
    error: { code, message },
  });
}

function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function validRoom(value: unknown): value is string {
  return typeof value === "string" && value.length >= 1 && value.length <= 64;
}
function finiteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}
function validUuid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
function allowedKeys(body: Json, keys: string[]): boolean {
  return Object.keys(body).every((key) => keys.includes(key));
}
function validName(value: unknown, max = 24): value is string {
  return typeof value === "string" && value.trim().length >= 1 && value.trim().length <= max;
}
function validText(value: unknown, max: number): value is string {
  return typeof value === "string" && value.trim().length >= 1 && value.trim().length <= max;
}

async function inRoom(userId: string, roomId: string): Promise<boolean> {
  const { data } = await serviceClient.from("etheria_players").select("user_id")
    .eq("user_id", userId).eq("room_id", roomId).maybeSingle();
  return !!data;
}

function errorFromRpc(req: Request, action: string, result: unknown): Response | null {
  if (!isObject(result) || typeof result.error_code !== "string") return null;
  const code = result.error_code;
  const messages: Record<string, string> = {
    NOT_IN_ROOM: "Người chơi không ở trong phòng này",
    TOO_FAR: "Di chuyển vượt quá giới hạn mỗi yêu cầu",
    COOLDOWN: "Chưa thể đánh tiếp",
    TARGET_NOT_FOUND: "Không tìm thấy mục tiêu trong phòng",
    TARGET_DEAD: "Mục tiêu đã bị hạ",
    REQUEST_ID_REUSED: "request_id đã được dùng cho một yêu cầu khác",
  };
  const status = code === "COOLDOWN" ? 429 : code === "REQUEST_ID_REUSED" ? 409 : code === "NOT_IN_ROOM" ? 403 : 400;
  return fail(req, status, code, messages[code] ?? "Không thể xử lý yêu cầu", action);
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: responseHeaders(req) });
  }
  if (req.method === "GET") {
    return json(req, 200, { ok: true, service: "etheria-authoritative" });
  }
  if (req.method !== "POST") {
    return fail(req, 405, "METHOD_NOT_ALLOWED", "Chỉ chấp nhận POST JSON");
  }
  if (req.headers.get("Origin") && !allowedOrigins.has(req.headers.get("Origin")!)) {
    return fail(req, 403, "ORIGIN_NOT_ALLOWED", "Origin không được phép");
  }
  if (!(req.headers.get("Content-Type") ?? "").toLowerCase().includes("application/json")) {
    return fail(req, 400, "INVALID_CONTENT_TYPE", "Content-Type phải là application/json");
  }

  const authorization = req.headers.get("Authorization") ?? "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) return fail(req, 401, "UNAUTHORIZED", "JWT không hợp lệ hoặc đã hết hạn");
  const token = match[1].trim();
  const { data: authData, error: authError } = await authClient.auth.getClaims(token);
  const userId = authData?.claims?.sub;
  if (authError || !userId) {
    return fail(req, 401, "UNAUTHORIZED", "JWT không hợp lệ hoặc đã hết hạn");
  }

  let rawBody: string;
  try {
    rawBody = await req.text();
  } catch {
    return fail(req, 400, "INVALID_JSON", "Payload JSON không hợp lệ");
  }
  // A room's whole world is saved in one request; everything else stays small.
  if (rawBody.length > 131_072) return fail(req, 400, "PAYLOAD_TOO_LARGE", "Payload quá lớn");

  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return fail(req, 400, "INVALID_JSON", "Payload JSON không hợp lệ");
  }
  if (!isObject(body) || typeof body.action !== "string") {
    return fail(req, 400, "INVALID_PAYLOAD", "Payload phải có action hợp lệ");
  }
  const action = body.action;
  if (action !== "entity_upsert" && rawBody.length > 16_384) {
    return fail(req, 400, "PAYLOAD_TOO_LARGE", "Payload quá lớn");
  }
  const serverTime = Date.now();

  try {
    if (action === "join") {
      if (!allowedKeys(body, ["action", "room_id", "name"]) || !validRoom(body.room_id) ||
        typeof body.name !== "string" || body.name.trim().length < 1 || body.name.trim().length > 24) {
        return fail(req, 400, "INVALID_PAYLOAD", "room_id hoặc name không hợp lệ", action);
      }
      const roomId = body.room_id;
      const name = body.name.trim();
      const { data, error } = await serviceClient.from("etheria_players").upsert({
        user_id: userId, room_id: roomId, name, updated_at: new Date().toISOString(),
      }, { onConflict: "user_id" }).select("user_id,room_id,name,x,z,facing,hp,stamina,updated_at").single();
      if (error || !data) return fail(req, 500, "INTERNAL_ERROR", "Không thể tham gia phòng", action);
      return json(req, 200, { ok: true, action, serverTime, data: { player: data } });
    }

    if (action === "move") {
      if (!allowedKeys(body, ["action", "room_id", "x", "z", "facing"]) || !validRoom(body.room_id) ||
        !finiteNumber(body.x) || !finiteNumber(body.z) || !finiteNumber(body.facing)) {
        return fail(req, 400, "INVALID_PAYLOAD", "Tọa độ hoặc room_id không hợp lệ", action);
      }
      if (Math.abs(body.x) > 600 || Math.abs(body.z) > 600) {
        return fail(req, 400, "OUT_OF_BOUNDS", "Tọa độ phải nằm trong biên ±600", action);
      }
      const { data, error } = await serviceClient.rpc("etheria_move", {
        p_user_id: userId, p_room_id: body.room_id,
        p_x: body.x, p_z: body.z, p_facing: body.facing,
      });
      if (error) return fail(req, 500, "INTERNAL_ERROR", "Không thể cập nhật vị trí", action);
      const rpcError = errorFromRpc(req, action, data);
      if (rpcError) return rpcError;
      return json(req, 200, { ok: true, action, serverTime, data: { player: data } });
    }

    if (action === "attack") {
      if (!allowedKeys(body, ["action", "room_id", "target_id", "weapon", "request_id"]) ||
        !validRoom(body.room_id) || !validUuid(body.target_id) || typeof body.weapon !== "string" ||
        !(body.weapon in weapons) || typeof body.request_id !== "string" ||
        body.request_id.length < 1 || body.request_id.length > 128) {
        return fail(req, 400, "INVALID_PAYLOAD", "Thông tin attack không hợp lệ", action);
      }
      const { data, error } = await serviceClient.rpc("etheria_attack", {
        p_attacker_id: userId, p_room_id: body.room_id,
        p_target_id: body.target_id, p_weapon: body.weapon,
        p_request_id: body.request_id, p_damage: weapons[body.weapon],
      });
      if (error) return fail(req, 500, "INTERNAL_ERROR", "Không thể xử lý đòn đánh", action);
      const rpcError = errorFromRpc(req, action, data);
      if (rpcError) return rpcError;
      return json(req, 200, { ok: true, action, serverTime, data });
    }

    if (action === "state") {
      if (!allowedKeys(body, ["action", "room_id"]) || !validRoom(body.room_id)) {
        return fail(req, 400, "INVALID_PAYLOAD", "room_id không hợp lệ", action);
      }
      const { data, error } = await serviceClient.from("etheria_players")
        .select("user_id,room_id,name,x,z,facing,hp,stamina,updated_at")
        .eq("room_id", body.room_id).order("updated_at", { ascending: false }).limit(100);
      if (error) return fail(req, 500, "INTERNAL_ERROR", "Không thể đọc trạng thái phòng", action);
      if (!data?.some((p) => p.user_id === userId)) {
        return fail(req, 403, "NOT_IN_ROOM", "Người chơi không ở trong phòng này", action);
      }
      return json(req, 200, { ok: true, action, serverTime, data: { players: data } });
    }

    if (action === "leave") {
      if (!allowedKeys(body, ["action", "room_id"]) || !validRoom(body.room_id)) {
        return fail(req, 400, "INVALID_PAYLOAD", "room_id không hợp lệ", action);
      }
      const { data, error } = await serviceClient.from("etheria_players").delete()
        .eq("user_id", userId).eq("room_id", body.room_id).select("user_id").maybeSingle();
      if (error) return fail(req, 500, "INTERNAL_ERROR", "Không thể rời phòng", action);
      if (!data) return fail(req, 403, "NOT_IN_ROOM", "Không có quyền xóa người chơi này", action);
      return json(req, 200, { ok: true, action, serverTime, data: { left: true } });
    }

    if (action === "chat_send") {
      if (!allowedKeys(body, ["action", "room_id", "message"]) || !validRoom(body.room_id) ||
        !validText(body.message, 500)) {
        return fail(req, 400, "INVALID_PAYLOAD", "Tin nhắn không hợp lệ", action);
      }
      if (!(await inRoom(userId, body.room_id))) return fail(req, 403, "NOT_IN_ROOM", "Không ở trong phòng", action);
      const { data: latest } = await serviceClient.from("etheria_chat_messages").select("created_at")
        .eq("room_id", body.room_id).eq("user_id", userId)
        .order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (latest && Date.now() - new Date(latest.created_at).getTime() < 1000) {
        return fail(req, 429, "CHAT_RATE_LIMIT", "Gửi tin nhắn quá nhanh", action);
      }
      const { data: player } = await serviceClient.from("etheria_players").select("name")
        .eq("user_id", userId).eq("room_id", body.room_id).maybeSingle();
      const { error } = await serviceClient.from("etheria_chat_messages").insert({
        room_id: body.room_id, user_id: userId, name: player?.name ?? "Player", message: body.message.trim(),
      });
      if (error) return fail(req, 500, "INTERNAL_ERROR", "Không thể gửi tin nhắn", action);
      return json(req, 200, { ok: true, action, serverTime, data: { sent: true } });
    }

    if (action === "chat_state") {
      if (!allowedKeys(body, ["action", "room_id"]) || !validRoom(body.room_id)) {
        return fail(req, 400, "INVALID_PAYLOAD", "room_id không hợp lệ", action);
      }
      const { data, error } = await serviceClient.from("etheria_chat_messages")
        .select("id,user_id,name,message,created_at").eq("room_id", body.room_id)
        .order("created_at", { ascending: false }).limit(100);
      if (error) return fail(req, 500, "INTERNAL_ERROR", "Không thể đọc chat", action);
      return json(req, 200, { ok: true, action, serverTime, data: { messages: data ?? [] } });
    }

    // ============================================================
    // entity_upsert / entity_state — CAS version
    // ============================================================
    if (action === "entity_upsert" || action === "entity_state") {
      if (!validRoom(body.room_id)) return fail(req, 400, "INVALID_PAYLOAD", "room_id không hợp lệ", action);
      if (!(await inRoom(userId, body.room_id))) return fail(req, 403, "NOT_IN_ROOM", "Không ở trong phòng", action);

      const readAll = () => serviceClient.from("etheria_world_entities")
        .select("*").eq("room_id", body.room_id).limit(500);

      if (action === "entity_upsert") {
        if (!validText(body.id, 64) || !validText(body.kind, 32) ||
          !finiteNumber(body.x) || !finiteNumber(body.z) || !finiteNumber(body.hp)) {
          return fail(req, 400, "INVALID_PAYLOAD", "Entity không hợp lệ", action);
        }

        const baseRev = finiteNumber(body.baseRev) ? Math.max(0, Math.trunc(body.baseRev)) : 0;
        const nextRev = baseRev + 1;
        const updatePayload = {
          kind: body.kind,
          x: Math.max(-600, Math.min(600, body.x)),
          z: Math.max(-600, Math.min(600, body.z)),
          hp: Math.max(0, Math.trunc(body.hp)),
          state: isObject(body.state) ? body.state : {},
          revision: nextRev,
        };

        const { data: updated, error: updateError } = await serviceClient
          .from("etheria_world_entities")
          .update(updatePayload)
          .eq("id", body.id)
          .eq("room_id", body.room_id)
          .eq("revision", baseRev)
          .select("id");

        if (updateError) {
          return fail(req, 500, "INTERNAL_ERROR", "Không thể lưu entity", action);
        }

        if (!updated || updated.length === 0) {
          const { data: existing } = await serviceClient
            .from("etheria_world_entities")
            .select("revision")
            .eq("id", body.id).eq("room_id", body.room_id)
            .maybeSingle();

          if (existing) {
            const currentRev = Number(existing.revision) || 0;
            const { data: fresh } = await readAll();
            return json(req, 409, {
              ok: false, action, serverTime,
              error: { code: "REV_CONFLICT", message: "Thế giới đã thay đổi, hãy tải lại" },
              data: { entities: fresh ?? [], revision: currentRev },
            });
          }

          if (baseRev !== 0) {
            return json(req, 409, {
              ok: false, action, serverTime,
              error: { code: "REV_CONFLICT", message: "Entity chưa tồn tại nhưng baseRev khác 0" },
              data: { entities: [], revision: 0 },
            });
          }

          const { error: insertError } = await serviceClient
            .from("etheria_world_entities")
            .insert({ id: body.id, room_id: body.room_id, ...updatePayload, revision: 1 });

          if (insertError) {
            if ((insertError as { code?: string }).code === "23505") {
              const { data: fresh } = await readAll();
              const row = fresh?.find((e) => e.id === body.id);
              const actualRev = Number(row?.revision) || 1;
              return json(req, 409, {
                ok: false, action, serverTime,
                error: { code: "REV_CONFLICT", message: "Có người vừa tạo entity" },
                data: { entities: fresh ?? [], revision: actualRev },
              });
            }
            return fail(req, 500, "INTERNAL_ERROR", "Không thể tạo entity", action);
          }
        }

        const { data, error } = await readAll();
        if (error) return fail(req, 500, "INTERNAL_ERROR", "Không thể đọc entities", action);
        return json(req, 200, {
          ok: true, action, serverTime,
          data: { entities: data ?? [], revision: nextRev },
        });
      }

      const { data, error } = await readAll();
      if (error) return fail(req, 500, "INTERNAL_ERROR", "Không thể đọc entities", action);
      return json(req, 200, { ok: true, action, serverTime, data: { entities: data ?? [] } });
    }

    if (action === "building_upsert" || action === "building_state") {
      if (!validRoom(body.room_id)) return fail(req, 400, "INVALID_PAYLOAD", "room_id không hợp lệ", action);
      if (!(await inRoom(userId, body.room_id))) return fail(req, 403, "NOT_IN_ROOM", "Không ở trong phòng", action);
      if (action === "building_upsert") {
        if (!validText(body.id, 64) || !validText(body.kind, 32) ||
          !finiteNumber(body.x) || !finiteNumber(body.z) || !finiteNumber(body.hp)) {
          return fail(req, 400, "INVALID_PAYLOAD", "Building không hợp lệ", action);
        }
        await serviceClient.from("etheria_player_buildings").upsert({
          id: body.id, room_id: body.room_id, owner_id: userId, kind: body.kind,
          x: Math.max(-600, Math.min(600, body.x)),
          z: Math.max(-600, Math.min(600, body.z)),
          rotation: finiteNumber(body.rotation) ? body.rotation : 0,
          hp: Math.max(0, Math.trunc(body.hp)),
          state: isObject(body.state) ? body.state : {},
          revision: finiteNumber(body.revision) ? Math.trunc(body.revision) : 1,
        });
      }
      const { data, error } = await serviceClient.from("etheria_player_buildings")
        .select("*").eq("room_id", body.room_id).limit(500);
      if (error) return fail(req, 500, "INTERNAL_ERROR", "Không thể đọc buildings", action);
      return json(req, 200, { ok: true, action, serverTime, data: { buildings: data ?? [] } });
    }

    if (action === "character_upsert" || action === "character_state") {
      if (action === "character_upsert") {
        await serviceClient.from("etheria_characters").upsert({
          user_id: userId,
          name: validName(body.name) ? body.name.trim() : "Player",
          level: finiteNumber(body.level) ? Math.max(1, Math.trunc(body.level)) : 1,
          xp: finiteNumber(body.xp) ? Math.max(0, Math.trunc(body.xp)) : 0,
          stats: isObject(body.stats) ? body.stats : {},
          inventory: isObject(body.inventory) ? body.inventory : {},
          equipment: isObject(body.equipment) ? body.equipment : {},
        });
      }
      const { data, error } = await serviceClient.from("etheria_characters")
        .select("*").eq("user_id", userId).maybeSingle();
      if (error) return fail(req, 500, "INTERNAL_ERROR", "Không thể đọc character", action);
      return json(req, 200, { ok: true, action, serverTime, data: { character: data ?? null } });
    }

    if (action === "inventory_upsert" || action === "inventory_state") {
      if (action === "inventory_upsert") {
        await serviceClient.from("etheria_inventories").upsert({
          user_id: userId, slots: Array.isArray(body.slots) ? body.slots : [],
          equipment: isObject(body.equipment) ? body.equipment : {},
          revision: finiteNumber(body.revision) ? Math.trunc(body.revision) : 1,
        });
      }
      const { data, error } = await serviceClient.from("etheria_inventories")
        .select("*").eq("user_id", userId).maybeSingle();
      if (error) return fail(req, 500, "INTERNAL_ERROR", "Không thể đọc inventory", action);
      return json(req, 200, { ok: true, action, serverTime, data: { inventory: data ?? null } });
    }

    if (action === "stats_upsert" || action === "stats_state") {
      if (action === "stats_upsert") {
        await serviceClient.from("etheria_player_stats").upsert({
          user_id: userId,
          level: finiteNumber(body.level) ? Math.max(1, Math.trunc(body.level)) : 1,
          xp: finiteNumber(body.xp) ? Math.max(0, Math.trunc(body.xp)) : 0,
          points: finiteNumber(body.points) ? Math.max(0, Math.trunc(body.points)) : 0,
          stats: isObject(body.stats) ? body.stats : {},
          spells: isObject(body.spells) ? body.spells : {},
        });
      }
      const { data, error } = await serviceClient.from("etheria_player_stats")
        .select("*").eq("user_id", userId).maybeSingle();
      if (error) return fail(req, 500, "INTERNAL_ERROR", "Không thể đọc stats", action);
      return json(req, 200, { ok: true, action, serverTime, data: { stats: data ?? null } });
    }

    if (action === "room_create" || action === "room_state") {
      if (action === "room_create") {
        if (!validRoom(body.room_id)) return fail(req, 400, "INVALID_PAYLOAD", "room_id không hợp lệ", action);
        const { data, error } = await serviceClient.from("etheria_game_sessions").insert({
          room_id: body.room_id, host_id: userId, status: "open",
        }).select("id,room_id,status,created_at").single();
        if (error) return fail(req, 500, "INTERNAL_ERROR", "Không thể tạo phòng", action);
        return json(req, 200, { ok: true, action, serverTime, data: { room: data } });
      }
      const { data, error } = await serviceClient.from("etheria_game_sessions")
        .select("id,room_id,status,created_at,host_id").eq("status", "open")
        .order("created_at", { ascending: true }).limit(500);
      if (error) return fail(req, 500, "INTERNAL_ERROR", "Không thể đọc phòng", action);
      // Whoever opened a name first owns it. Other players' ids are not sent out.
      const owners = new Map<string, string>();
      for (const r of data ?? []) if (!owners.has(r.room_id)) owners.set(r.room_id, r.host_id);
      const rooms = (data ?? []).map(({ host_id: _host, ...room }) => ({ ...room, mine: owners.get(room.room_id) === userId }));
      return json(req, 200, { ok: true, action, serverTime, data: { rooms } });
    }

    if (action === "room_delete" || action === "room_rename") {
      const room = body.room_id;
      if (!validRoom(room) || room === "world") return fail(req, 400, "INVALID_PAYLOAD", "Phòng không hợp lệ", action);
      const { data: first, error: ownerError } = await serviceClient.from("etheria_game_sessions")
        .select("host_id").eq("room_id", room).eq("status", "open")
        .order("created_at", { ascending: true }).limit(1).maybeSingle();
      if (ownerError) return fail(req, 500, "INTERNAL_ERROR", "Không thể đọc phòng", action);
      if (first?.host_id !== userId) return fail(req, 403, "NOT_OWNER", "Chỉ chủ phòng được sửa phòng", action);
      const failed = () => fail(req, 500, "INTERNAL_ERROR", "Không thể cập nhật phòng", action);
      const oldWorld = `w:${room}`.slice(0, 64);

      if (action === "room_delete") {
        for (const table of ["etheria_world_entities", "etheria_chat_messages", "etheria_players", "etheria_game_sessions"]) {
          const { error } = await serviceClient.from(table).delete().eq("room_id", room);
          if (error) return failed();
        }
        return json(req, 200, { ok: true, action, serverTime, data: { deleted: true } });
      }

      const next = body.new_room_id;
      if (!validRoom(next) || next === "world") return fail(req, 400, "INVALID_PAYLOAD", "Tên mới không hợp lệ", action);
      const { data: taken, error: takenError } = await serviceClient.from("etheria_game_sessions")
        .select("id").eq("room_id", next).eq("status", "open").limit(1).maybeSingle();
      if (takenError) return failed();
      if (taken) return fail(req, 409, "ROOM_EXISTS", "Tên phòng này đã có", action);
      // The world's id contains the room name, so it is copied and the old one removed.
      const { data: world, error: worldError } = await serviceClient.from("etheria_world_entities")
        .select("*").eq("id", oldWorld).eq("room_id", room).maybeSingle();
      if (worldError) return failed();
      if (world) {
        const { error } = await serviceClient.from("etheria_world_entities")
          .upsert({ ...world, id: `w:${next}`.slice(0, 64), room_id: next });
        if (error) return failed();
      }
      for (const table of ["etheria_game_sessions", "etheria_chat_messages"]) {
        const { error } = await serviceClient.from(table).update({ room_id: next }).eq("room_id", room);
        if (error) return failed();
      }
      // Everyone still under the old name is sent out; the owner follows to the new one.
      for (const table of ["etheria_world_entities", "etheria_players"]) {
        const { error } = await serviceClient.from(table).delete().eq("room_id", room);
        if (error) return failed();
      }
      return json(req, 200, { ok: true, action, serverTime, data: { renamed: true } });
    }

    return fail(req, 400, "UNKNOWN_ACTION", "Action không được hỗ trợ", action);
  } catch {
    return fail(req, 500, "INTERNAL_ERROR", "Đã xảy ra lỗi nội bộ", action);
  }
});