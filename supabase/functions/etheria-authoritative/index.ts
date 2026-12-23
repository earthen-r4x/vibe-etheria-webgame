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
  const authClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  if (authError || !authData.user) {
    return fail(req, 401, "UNAUTHORIZED", "JWT không hợp lệ hoặc đã hết hạn");
  }
  const userId = authData.user.id;

  let rawBody: string;
  try {
    rawBody = await req.text();
  } catch {
    return fail(req, 400, "INVALID_JSON", "Payload JSON không hợp lệ");
  }
  if (rawBody.length > 16_384) return fail(req, 400, "PAYLOAD_TOO_LARGE", "Payload quá lớn");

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
        user_id: userId,
        room_id: roomId,
        name,
        updated_at: new Date().toISOString(),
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
        p_user_id: userId,
        p_room_id: body.room_id,
        p_x: body.x,
        p_z: body.z,
        p_facing: body.facing,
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
        p_attacker_id: userId,
        p_room_id: body.room_id,
        p_target_id: body.target_id,
        p_weapon: body.weapon,
        p_request_id: body.request_id,
        p_damage: weapons[body.weapon],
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
      const { data: membership, error: membershipError } = await serviceClient.from("etheria_players")
        .select("user_id").eq("user_id", userId).eq("room_id", body.room_id).maybeSingle();
      if (membershipError) return fail(req, 500, "INTERNAL_ERROR", "Không thể đọc trạng thái phòng", action);
      if (!membership) return fail(req, 403, "NOT_IN_ROOM", "Người chơi không ở trong phòng này", action);
      const { data, error } = await serviceClient.from("etheria_players")
        .select("user_id,room_id,name,x,z,facing,hp,stamina,updated_at")
        .eq("room_id", body.room_id).order("updated_at", { ascending: true }).limit(100);
      if (error) return fail(req, 500, "INTERNAL_ERROR", "Không thể đọc trạng thái phòng", action);
      return json(req, 200, { ok: true, action, serverTime, data: { players: data ?? [] } });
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

    if (action === "party_create") {
      if (!allowedKeys(body, ["action", "room_id", "name"]) || !validRoom(body.room_id) ||
        !validName(body.name)) {
        return fail(req, 400, "INVALID_PAYLOAD", "Thông tin party không hợp lệ", action);
      }
      const { data: party, error } = await serviceClient.from("etheria_parties").insert({
        room_id: body.room_id, owner_id: userId, name: body.name.trim(),
      }).select("id,name,room_id").single();
      if (error || !party) return fail(req, 500, "INTERNAL_ERROR", "Không thể tạo party", action);
      await serviceClient.from("etheria_party_members").insert({
        party_id: party.id, user_id: userId, role: "owner",
      });
      return json(req, 200, { ok: true, action, serverTime, data: { party } });
    }

    if (["party_invite", "party_accept", "party_leave", "party_state"].includes(action)) {
      if (!allowedKeys(body, ["action", "party_id", "user_id"]) ||
        typeof body.party_id !== "string" || !validUuid(body.party_id)) {
        return fail(req, 400, "INVALID_PAYLOAD", "party_id không hợp lệ", action);
      }
      if (action === "party_invite") {
        if (!validUuid(body.user_id)) return fail(req, 400, "INVALID_PAYLOAD", "user_id không hợp lệ", action);
        const { data: party } = await serviceClient.from("etheria_parties").select("owner_id")
          .eq("id", body.party_id).maybeSingle();
        if (!party || party.owner_id !== userId) return fail(req, 403, "FORBIDDEN", "Không có quyền mời", action);
        await serviceClient.from("etheria_party_members").upsert({
          party_id: body.party_id, user_id: body.user_id, role: "invited",
        });
      } else if (action === "party_accept") {
        await serviceClient.from("etheria_party_members").update({ role: "member" })
          .eq("party_id", body.party_id).eq("user_id", userId).eq("role", "invited");
      } else if (action === "party_leave") {
        await serviceClient.from("etheria_party_members").delete()
          .eq("party_id", body.party_id).eq("user_id", userId);
      }
      const { data: members, error } = await serviceClient.from("etheria_party_members")
        .select("user_id,role").eq("party_id", body.party_id);
      if (error) return fail(req, 500, "INTERNAL_ERROR", "Không thể đọc party", action);
      return json(req, 200, { ok: true, action, serverTime, data: { members: members ?? [] } });
    }

    if (action === "guild_create") {
      if (!allowedKeys(body, ["action", "name"]) || !validName(body.name)) {
        return fail(req, 400, "INVALID_PAYLOAD", "Tên guild không hợp lệ", action);
      }
      const { data: guild, error } = await serviceClient.from("etheria_guilds").insert({
        owner_id: userId, name: body.name.trim(),
      }).select("id,name").single();
      if (error || !guild) return fail(req, 409, "GUILD_EXISTS", "Không thể tạo guild", action);
      await serviceClient.from("etheria_guild_members").insert({
        guild_id: guild.id, user_id: userId, role: "owner",
      });
      return json(req, 200, { ok: true, action, serverTime, data: { guild } });
    }

    if (["guild_invite", "guild_accept", "guild_leave", "guild_state"].includes(action)) {
      if (!allowedKeys(body, ["action", "guild_id", "user_id"]) ||
        typeof body.guild_id !== "string" || !validUuid(body.guild_id)) {
        return fail(req, 400, "INVALID_PAYLOAD", "guild_id không hợp lệ", action);
      }
      if (action === "guild_invite") {
        if (!validUuid(body.user_id)) return fail(req, 400, "INVALID_PAYLOAD", "user_id không hợp lệ", action);
        const { data: guild } = await serviceClient.from("etheria_guilds").select("owner_id")
          .eq("id", body.guild_id).maybeSingle();
        if (!guild || guild.owner_id !== userId) return fail(req, 403, "FORBIDDEN", "Không có quyền mời", action);
        await serviceClient.from("etheria_guild_members").upsert({
          guild_id: body.guild_id, user_id: body.user_id, role: "invited",
        });
      } else if (action === "guild_accept") {
        await serviceClient.from("etheria_guild_members").update({ role: "member" })
          .eq("guild_id", body.guild_id).eq("user_id", userId).eq("role", "invited");
      } else if (action === "guild_leave") {
        await serviceClient.from("etheria_guild_members").delete()
          .eq("guild_id", body.guild_id).eq("user_id", userId);
      }
      const { data: members, error } = await serviceClient.from("etheria_guild_members")
        .select("user_id,role").eq("guild_id", body.guild_id);
      if (error) return fail(req, 500, "INTERNAL_ERROR", "Không thể đọc guild", action);
      return json(req, 200, { ok: true, action, serverTime, data: { members: members ?? [] } });
    }

    if (action === "entity_upsert" || action === "entity_state") {
      if (!validRoom(body.room_id)) return fail(req, 400, "INVALID_PAYLOAD", "room_id không hợp lệ", action);
      if (!(await inRoom(userId, body.room_id))) return fail(req, 403, "NOT_IN_ROOM", "Không ở trong phòng", action);
      if (action === "entity_upsert") {
        if (!validText(body.id, 64) || !validText(body.kind, 32) ||
          !finiteNumber(body.x) || !finiteNumber(body.z) || !finiteNumber(body.hp)) {
          return fail(req, 400, "INVALID_PAYLOAD", "Entity không hợp lệ", action);
        }
        await serviceClient.from("etheria_world_entities").upsert({
          id: body.id, room_id: body.room_id, kind: body.kind,
          x: Math.max(-600, Math.min(600, body.x)),
          z: Math.max(-600, Math.min(600, body.z)),
          hp: Math.max(0, Math.trunc(body.hp)),
          state: isObject(body.state) ? body.state : {},
          revision: finiteNumber(body.revision) ? Math.trunc(body.revision) : 1,
        });
      }
      const { data, error } = await serviceClient.from("etheria_world_entities")
        .select("*").eq("room_id", body.room_id).limit(500);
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
        .select("id,room_id,status,created_at").eq("status", "open").limit(100);
      if (error) return fail(req, 500, "INTERNAL_ERROR", "Không thể đọc phòng", action);
      return json(req, 200, { ok: true, action, serverTime, data: { rooms: data ?? [] } });
    }

    return fail(req, 400, "UNKNOWN_ACTION", "Action không được hỗ trợ", action);
  } catch {
    return fail(req, 500, "INTERNAL_ERROR", "Đã xảy ra lỗi nội bộ", action);
  }
});