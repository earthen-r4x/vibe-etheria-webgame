import { NODES, PICKUPS } from '../core/gathering';
import { ITEMS, itemDef, type ItemId } from '../core/items';
import type { Status } from '../core/survival';
import type { GameSnapshot } from '../core/types';
import { iconSvg } from './icons';
import { NODE_NAMES, TOOL_NAMES } from './labels';
import { uiIcon, type UiIcon } from './ui-icons';

export const STATUS_ICONS: Record<Status, [UiIcon, string]> = {
  hungry: ['food', 'warn'], starving: ['food', 'bad'], thirsty: ['drop', 'warn'], parched: ['drop', 'bad'],
  cold: ['snow', 'cold'], hot: ['sun', 'bad'], warm: ['flame', 'warn'], exhausted: ['tired', 'warn'],
  poisoned: ['tired', 'bad'],
};

const TOOL_ITEMS: Record<'axe' | 'pickaxe', ItemId[]> = {
  axe: ['stone_axe', 'stone_axe', 'iron_axe'],
  pickaxe: ['stone_pickaxe', 'stone_pickaxe', 'iron_pickaxe', 'mithril_pickaxe'],
};

/** A picture of what is in front of the player, with a short name. */
export function promptHtml(s: GameSnapshot, touch: boolean): string {
  const p = s.prompt;
  if (!p) return '';
  const key = (label: string, icon: UiIcon): string => (touch ? uiIcon(icon) : `<kbd>${label}</kbd>`);
  const card = (action: string, picture: string, name: string, extra = ''): string =>
    `<span class="prompt-card">${action}${picture}<span>${name}</span>${extra}</span>`;
  const e = key('E', 'hand');
  switch (p.type) {
    case 'pickup': {
      const [item] = Object.keys(PICKUPS[p.kind]!) as ItemId[];
      return card(e, iconSvg(item), ITEMS[item].name);
    }
    case 'node': {
      const tool = TOOL_ITEMS[p.tool][p.tier];
      const state = `<i class="${p.ready ? 'ok' : 'no'}" aria-label="${p.ready ? 'Sẵn sàng' : `Cần ${TOOL_NAMES[p.tool][p.tier]}`}">${uiIcon(p.ready ? 'check' : 'cross')}</i>`;
      const bar = p.progress > 0 ? `<em class="progress"><b style="width:${p.progress * 100}%"></b></em>` : '';
      return card(p.ready ? key('Chuột trái', 'fist') : iconSvg(tool), iconSvg(NODES[p.kind]!.item), NODE_NAMES[p.kind]!, state + bar);
    }
    case 'door':
      return card(e, iconSvg('door_wood'), p.open ? 'Đóng' : 'Mở');
    case 'structure':
      return card(key('Chuột trái', 'fist'), iconSvg(p.kind), 'Tháo');
    case 'water':
      return card(e, uiIcon('drop'), 'Lấy nước');
    case 'drop':
      return card(e, iconSvg(p.item), `Nhặt ${ITEMS[p.item].name} ×${p.count}`);
    case 'grave':
      return card(e, uiIcon('star'), 'Mở bia mộ');
    case 'chest':
      return card(e, uiIcon('bag'), 'Mở rương');
    case 'sand':
      return card(e, iconSvg('sand'), 'Cát');
    case 'sleep':
      return card(e, uiIcon('moon'), 'Ngủ');
  }
}

/** Glyph for the big attack button: whatever is in hand. */
export function heldHtml(s: GameSnapshot): string {
  const held = s.slots[s.selected];
  if (!held) return uiIcon('fist');
  const def = itemDef(held.id);
  return def.tool || def.use || def.place ? iconSvg(held.id) : uiIcon('fist');
}
