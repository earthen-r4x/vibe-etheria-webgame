import type { EquipSlot, ItemDef, Rarity } from '../core/items';
import type { SpellName, StatName } from '../core/progression';
import type { PropKind } from '../core/props';
import type { Status } from '../core/survival';

export const NODE_NAMES: Partial<Record<PropKind, string>> = {
  oak: 'Cây sồi', pine: 'Cây thông', rock: 'Tảng đá', bush: 'Quả mọng', crystal: 'Tinh thể Ether',
  coal: 'Mạch than', iron: 'Mạch sắt', silver: 'Mạch bạc', gold: 'Mạch vàng', diamond: 'Mạch kim cương',
  mithril: 'Mạch mithril', adamantium: 'Mạch adamantium', orichalcum: 'Mạch orichalcum',
  stick: 'Cành cây', pebble: 'Đá cuội', tuft: 'Cỏ sợi',
  nug_coal: 'Cục than', nug_iron: 'Quặng sắt vụn', nug_silver: 'Bạc lộ thiên', nug_gold: 'Vàng lộ thiên',
  nug_diamond: 'Kim cương thô', nug_mithril: 'Mảnh mithril', nug_adamantium: 'Mảnh adamantium',
  nug_orichalcum: 'Mảnh orichalcum', nug_ether: 'Mảnh Ether',
};

export const STATUS_NAMES: Record<Status, string> = {
  hungry: 'Đói', starving: 'Đói lả', thirsty: 'Khát', parched: 'Kiệt nước', cold: 'Lạnh cóng',
  hot: 'Quá nóng', warm: 'Sưởi ấm', exhausted: 'Kiệt sức',
  poisoned: 'Nhiễm độc',
};

export const RARITY_NAMES: Record<Rarity, string> = {
  common: 'Thường', uncommon: 'Khá', rare: 'Hiếm', epic: 'Sử thi', legendary: 'Huyền thoại',
};

export const NEED_MESSAGES = {
  tool: 'Cần cầm đúng công cụ (đủ cấp) trên tay',
  station: 'Hãy đứng gần công trình chế tạo',
  materials: 'Không đủ nguyên liệu',
  space: 'Không đủ chỗ trống để đặt',
  daytime: 'Chỉ ngủ được vào ban đêm (18:00 - 06:00)',
  full: 'Túi đã đầy',
  upgrade: 'Cần đang đeo ba lô cấp liền trước',
} as const;

export const SLOT_NAMES: Record<EquipSlot, string> = { head: 'Mũ', body: 'Áo', legs: 'Quần', feet: 'Giày', back: 'Ba lô' };
export const TOOL_NAMES = { axe: ['', 'rìu đá', 'rìu sắt'], pickaxe: ['', 'cuốc đá', 'cuốc sắt', 'cuốc mithril'] };

export const STAT_NAMES: Record<StatName, [string, string]> = {
  strength: ['Sức mạnh', '+8% sát thương'], vitality: ['Thể chất', '+10 máu'], agility: ['Nhanh nhẹn', '+5 thể lực, chạy nhanh hơn'],
  intelligence: ['Trí tuệ', '+10 năng lượng, phép mạnh hơn'], defense: ['Phòng thủ', '+2 giáp'], critical: ['Chí mạng', '+3% tỉ lệ'],
};
export const SPELL_NAMES: Record<SpellName, [string, string, string]> = {
  fireball: ['Cầu lửa', 'Q', 'Bắn cầu lửa vào kẻ địch phía trước'],
  heal: ['Hồi phục', 'R', 'Hồi máu tức thì'],
  frost: ['Sóng băng', 'F', 'Sát thương và làm chậm xung quanh'],
};

export function describeItem(def: ItemDef): string {
  if (def.description) return def.description;
  if (def.tool) return def.tool.type === 'weapon'
    ? `Vũ khí · cấp ${def.tool.tier} · sát thương ${def.tool.damage}`
    : `Công cụ · cấp ${def.tool.tier} · sát thương ${def.tool.damage}`;
  if (def.equip) {
    if (def.equip.slot === 'back') return `Ba lô: tổng cộng +${def.equip.slots} ô`;
    return `${SLOT_NAMES[def.equip.slot]} · giáp ${def.equip.defense} · giữ ấm ${def.equip.warmth}`;
  }
  if (def.place) return 'Đặt xuống đất';
  if (def.use) {
    const u = def.use;
    return [u.hunger && `đói +${u.hunger}`, u.thirst && `nước +${u.thirst}`, u.hp && `máu ${u.hp > 0 ? '+' : ''}${u.hp}`,
      u.stamina && `thể lực +${u.stamina}`].filter(Boolean).join(', ');
  }
  return 'Nguyên liệu';
}
