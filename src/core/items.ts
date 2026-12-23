import type { StructureKind } from './types';

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
export type Station = 'campfire' | 'furnace';
export type EquipSlot = 'head' | 'body' | 'legs' | 'feet' | 'back';
export type ToolType = 'axe' | 'pickaxe' | 'weapon';
export type Icon =
  | 'log' | 'stick' | 'rock' | 'ore' | 'leaf' | 'sand' | 'gem' | 'ingot' | 'berry' | 'jar' | 'bottle'
  | 'meat' | 'hide' | 'bone' | 'rope' | 'bandage' | 'axe' | 'pickaxe' | 'spear' | 'sword' | 'hat' | 'shirt' | 'pants'
  | 'boots' | 'pack' | 'fire' | 'tent' | 'furnace' | 'wall' | 'door' | 'floor' | 'tower';

export interface ItemDef {
  name: string;
  rarity: Rarity;
  icon: Icon;
  color: string;
  stack: number;
  use?: { hunger?: number; thirst?: number; hp?: number; stamina?: number };
  place?: StructureKind;
  tool?: { type: ToolType; tier: number; damage: number };
  /** `slots`: extra bag slots a backpack adds. */
  equip?: { slot: EquipSlot; defense: number; warmth: number; slots?: number };
  description?: string;
}

const item = (name: string, icon: Icon, color: string, extra: Partial<ItemDef> = {}): ItemDef =>
  ({ name, icon, color, rarity: 'common', stack: 50, ...extra });
const tool = (name: string, icon: Icon, color: string, type: ToolType, tier: number, damage: number, rarity: Rarity = 'common') =>
  item(name, icon, color, { rarity, stack: 1, tool: { type, tier, damage } });
const gear = (name: string, icon: Icon, color: string, slot: EquipSlot, defense: number, warmth: number, rarity: Rarity = 'common') =>
  item(name, icon, color, { rarity, stack: 1, equip: { slot, defense, warmth } });

export const BACKPACK_STEP = 5;
const pack = (name: string, color: string, level: number, rarity: Rarity) =>
  item(name, 'pack', color, { rarity, stack: 1, equip: { slot: 'back', defense: 0, warmth: 0, slots: level * BACKPACK_STEP } });

export const ITEMS = {
  stick: item('Cành cây', 'stick', '#a8794a'),
  wood: item('Gỗ', 'log', '#8b5a32'),
  stone: item('Đá', 'rock', '#9a958c'),
  sand: item('Cát', 'sand', '#d8c48c'),
  fiber: item('Sợi thực vật', 'leaf', '#7fbf55'),
  hide: item('Da thú', 'hide', '#b98b5e'),
  bone: item('Xương', 'bone', '#e7dfc8'),
  coal: item('Than', 'ore', '#3a3a40'),
  iron: item('Quặng sắt', 'ore', '#c4763f'),
  silver: item('Bạc', 'ore', '#dfe6ee', { rarity: 'uncommon' }),
  gold: item('Vàng', 'ore', '#ffc83d', { rarity: 'uncommon' }),
  diamond: item('Kim cương', 'gem', '#9ff4ff', { rarity: 'rare' }),
  mithril: item('Mithril', 'ore', '#6f9bff', { rarity: 'rare' }),
  adamantium: item('Adamantium', 'ore', '#b0435c', { rarity: 'epic' }),
  orichalcum: item('Orichalcum', 'ore', '#ff7a45', { rarity: 'epic' }),
  ether: item('Tinh thể Ether', 'gem', '#6fe3ff', { rarity: 'legendary' }),
  iron_ingot: item('Thỏi sắt', 'ingot', '#c7ccd4'),
  mithril_ingot: item('Thỏi mithril', 'ingot', '#7fa6ff', { rarity: 'rare' }),
  berry: item('Quả mọng', 'berry', '#d8324a', { use: { hunger: 8, thirst: 4 } }),
  jam: item('Mứt quả nướng', 'jar', '#b4304a', { stack: 20, use: { hunger: 35, thirst: 5 } }),
  meat_raw: item('Thịt sống', 'meat', '#e0707a', { stack: 20, use: { hunger: 12, hp: -6 } }),
  meat_cooked: item('Thịt nướng', 'meat', '#a45a2a', { stack: 20, use: { hunger: 45, hp: 8 } }),
  water_raw: item('Nước hồ', 'bottle', '#6f9a8a', { stack: 10, use: { thirst: 22, hp: -4 } }),
  water_clean: item('Nước đun sôi', 'bottle', '#5fb8e8', { stack: 10, use: { thirst: 45 } }),
  bandage: item('Băng vải', 'bandage', '#efe6d2', { stack: 20, use: { hp: 30 } }),
  ether_tonic: item('Thuốc Ether', 'jar', '#6fe3ff', { stack: 10, rarity: 'epic', use: { hp: 60, stamina: 100 } }),
  rope: item('Dây thừng', 'rope', '#a8794a', { stack: 20, description: 'Cuộn dây chắc dùng để ghép công cụ và công trình.' }),
  torch: item('Đuốc', 'fire', '#ff9a4a', { stack: 10, description: 'Nguồn sáng di động, có thể đốt trong 180 giây.' }),
  repair_kit: item('Bộ sửa chữa', 'bandage', '#c7ccd4', { stack: 10, description: 'Vật liệu sửa dụng cụ và trang bị.' }),
  cooking_pot: item('Nồi nấu', 'jar', '#8a958c', { stack: 1, description: 'Dụng cụ nấu ăn; dùng gần lửa trại.' }),
  water_filter: item('Bộ lọc nước', 'bottle', '#78c9d4', { stack: 5, description: 'Lọc nước hồ thành nước uống an toàn.' }),
  warm_cloak: gear('Áo choàng giữ ấm', 'shirt', '#6f4a35', 'body', 7, 14, 'rare'),
  iron_spear: tool('Giáo sắt', 'spear', '#c7ccd4', 'weapon', 2, 32, 'uncommon'),
  healing_elixir: item('Thuốc hồi phục', 'jar', '#d86a89', { stack: 10, rarity: 'rare', use: { hp: 80, stamina: 50 }, description: 'Hồi máu và thể lực nhanh.' }),
  waterskin: item('Bình nước', 'pack', '#8a6a45', { stack: 1 }),
  stone_axe: tool('Rìu đá', 'axe', '#9a958c', 'axe', 1, 12),
  stone_pickaxe: tool('Cuốc đá', 'pickaxe', '#9a958c', 'pickaxe', 1, 10),
  wood_spear: tool('Giáo gỗ', 'spear', '#a8794a', 'weapon', 1, 16),
  iron_axe: tool('Rìu sắt', 'axe', '#c7ccd4', 'axe', 2, 18, 'uncommon'),
  iron_pickaxe: tool('Cuốc sắt', 'pickaxe', '#c7ccd4', 'pickaxe', 2, 15, 'uncommon'),
  iron_sword: tool('Kiếm sắt', 'sword', '#c7ccd4', 'weapon', 2, 28, 'uncommon'),
  mithril_pickaxe: tool('Cuốc mithril', 'pickaxe', '#7fa6ff', 'pickaxe', 3, 22, 'rare'),
  mithril_sword: tool('Kiếm mithril', 'sword', '#7fa6ff', 'weapon', 3, 40, 'rare'),
  orichalcum_blade: tool('Gươm Orichalcum', 'sword', '#ff7a45', 'weapon', 4, 58, 'epic'),
  leaf_hat: gear('Nón lá', 'hat', '#c9b26a', 'head', 1, 1),
  fiber_shirt: gear('Áo vải thô', 'shirt', '#8a9a5a', 'body', 2, 4),
  fiber_pants: gear('Quần vải thô', 'pants', '#7a6a4a', 'legs', 1, 2),
  hide_boots: gear('Giày da', 'boots', '#8a5a36', 'feet', 1, 1),
  hide_coat: gear('Áo khoác da', 'shirt', '#9a6a40', 'body', 5, 8, 'uncommon'),
  iron_helmet: gear('Mũ sắt', 'hat', '#c7ccd4', 'head', 5, 0, 'uncommon'),
  iron_armor: gear('Giáp sắt', 'shirt', '#aab4c0', 'body', 10, 1, 'uncommon'),
  iron_greaves: gear('Quần giáp sắt', 'pants', '#aab4c0', 'legs', 6, 0, 'uncommon'),
  adamant_armor: gear('Giáp Adamantium', 'shirt', '#b0435c', 'body', 20, 3, 'epic'),
  backpack: pack('Ba lô cấp 1', '#b98b5e', 1, 'common'),
  backpack_2: pack('Ba lô cấp 2', '#c7ccd4', 2, 'uncommon'),
  backpack_3: pack('Ba lô cấp 3', '#ffc83d', 3, 'rare'),
  backpack_4: pack('Ba lô cấp 4', '#7fa6ff', 4, 'epic'),
  backpack_5: pack('Ba lô cấp 5', '#6fe3ff', 5, 'legendary'),
  campfire: item('Lửa trại', 'fire', '#ff8a2a', { stack: 5, place: 'campfire' }),
  tent: item('Lều', 'tent', '#8a6d45', { stack: 1, place: 'tent' }),
  furnace: item('Lò nung', 'furnace', '#77726b', { stack: 1, place: 'furnace' }),
  wall_wood: item('Tường gỗ', 'wall', '#9a6a3c', { stack: 20, place: 'wall_wood' }),
  wall_stone: item('Tường đá', 'wall', '#9a958c', { stack: 20, place: 'wall_stone' }),
  door_wood: item('Cửa gỗ', 'door', '#a8794a', { stack: 5, place: 'door_wood' }),
  floor_wood: item('Sàn gỗ', 'floor', '#b98b5e', { stack: 20, place: 'floor_wood' }),
  arrow_tower: item('Tháp cung', 'tower', '#8b5a32', { stack: 3, rarity: 'uncommon', place: 'arrow_tower' }),
} satisfies Record<string, ItemDef>;

export type ItemId = keyof typeof ITEMS;
export const itemDef = (id: ItemId): ItemDef => ITEMS[id];

export interface Recipe {
  id: ItemId;
  count: number;
  cost: Partial<Record<ItemId, number>>;
  seconds: number;
  station?: Station;
  /** Upgrade: consumes this worn item and puts the result straight on. */
  from?: ItemId;
}

const r = (id: ItemId, cost: Recipe['cost'], seconds: number, station?: Station): Recipe => ({ id, count: 1, cost, seconds, station });

export const RECIPES: readonly Recipe[] = [
  r('stone_axe', { stick: 3, stone: 2, fiber: 2 }, 3),
  r('stone_pickaxe', { stick: 3, stone: 3, fiber: 2 }, 3),
  r('wood_spear', { stick: 4, stone: 1, fiber: 2 }, 3),
  r('campfire', { stick: 6, stone: 4 }, 3),
  r('wall_wood', { wood: 6 }, 2),
  r('wall_stone', { stone: 10 }, 4),
  r('door_wood', { wood: 8, fiber: 2 }, 4),
  r('floor_wood', { wood: 4 }, 2),
  r('arrow_tower', { wood: 20, stone: 10, fiber: 8 }, 10),
  r('leaf_hat', { fiber: 6 }, 3),
  r('fiber_shirt', { fiber: 10 }, 5),
  r('fiber_pants', { fiber: 8 }, 4),
  r('bandage', { fiber: 4 }, 2),
  r('rope', { fiber: 5, hide: 1 }, 3),
  r('torch', { stick: 2, fiber: 2, coal: 1 }, 4),
  r('repair_kit', { stone: 3, fiber: 2, hide: 1 }, 5),
  r('cooking_pot', { iron_ingot: 3, wood: 2 }, 7, 'campfire'),
  r('water_filter', { sand: 4, fiber: 3, water_clean: 1 }, 5),
  r('waterskin', { hide: 2, fiber: 3 }, 3),
  r('hide_boots', { hide: 3, fiber: 2 }, 4),
  r('hide_coat', { hide: 8, fiber: 6 }, 8),
  r('backpack', { hide: 5, fiber: 10, stick: 4 }, 8),
  { ...r('backpack_2', { hide: 8, fiber: 12, iron_ingot: 2 }, 10), from: 'backpack' },
  { ...r('backpack_3', { hide: 10, iron_ingot: 4, silver: 3, gold: 2 }, 12), from: 'backpack_2' },
  { ...r('backpack_4', { hide: 12, mithril_ingot: 3, diamond: 2 }, 14), from: 'backpack_3' },
  { ...r('backpack_5', { hide: 15, adamantium: 4, orichalcum: 4, ether: 2 }, 18), from: 'backpack_4' },
  r('tent', { wood: 12, fiber: 10 }, 6),
  r('furnace', { stone: 20, sand: 6 }, 8),
  r('meat_cooked', { meat_raw: 1 }, 4, 'campfire'),
  r('jam', { berry: 3 }, 4, 'campfire'),
  r('water_clean', { water_raw: 1 }, 3, 'campfire'),
  r('iron_ingot', { iron: 2, coal: 1 }, 6, 'furnace'),
  r('iron_axe', { iron_ingot: 2, stick: 3 }, 6),
  r('iron_pickaxe', { iron_ingot: 3, stick: 3 }, 6),
  r('iron_sword', { iron_ingot: 4, wood: 2, hide: 1 }, 8),
  r('iron_spear', { iron_ingot: 3, wood: 4, rope: 1 }, 8),
  r('iron_helmet', { iron_ingot: 3, silver: 1 }, 8),
  r('iron_armor', { iron_ingot: 6, hide: 3 }, 12),
  r('iron_greaves', { iron_ingot: 4, gold: 1 }, 10),
  r('mithril_ingot', { mithril: 2, coal: 2 }, 8, 'furnace'),
  r('mithril_pickaxe', { mithril_ingot: 3, wood: 4 }, 10),
  r('mithril_sword', { mithril_ingot: 4, diamond: 2, wood: 2 }, 12),
  r('adamant_armor', { adamantium: 6, mithril_ingot: 3 }, 16, 'furnace'),
  r('orichalcum_blade', { orichalcum: 6, mithril_ingot: 2, ether: 2 }, 16, 'furnace'),
  r('ether_tonic', { ether: 2, berry: 4 }, 6, 'campfire'),
  r('warm_cloak', { hide: 10, fiber: 8, rope: 2 }, 10),
  r('healing_elixir', { berry: 6, ether: 1, water_clean: 1 }, 8, 'campfire'),
];
