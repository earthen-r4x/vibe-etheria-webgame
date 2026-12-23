import { itemDef, type Icon, type ItemId } from '../core/items';

/** Flat SVG icons tinted by item colour. */
const SHAPES: Record<Icon, string> = {
  log: '<rect x="4" y="11" width="22" height="11" rx="5.5" transform="rotate(-25 16 16)"/><circle cx="24" cy="12" r="5" fill="#e0b880"/>',
  stick: '<path d="M6 27 24 5M14 17l-6-3M18 12l7 1" stroke="C" stroke-width="3.5" stroke-linecap="round" fill="none"/>',
  rock: '<path d="M5 22 9 11l9-4 9 8-2 10-13 2z"/>',
  ore: '<path d="M4 23 8 13l9-5 10 8-2 10-14 1z" fill="#6c6862"/><path d="M11 14l4 2-2 5-4-2zM19 11l5 5-3 3-4-3zM18 20l5 2-3 4-4-2z"/>',
  leaf: '<path d="M16 29C15 18 8 16 5 7c9 1 12 8 11 14 0-9 4-16 11-18 1 10-5 14-9 18z"/>',
  sand: '<path d="M2 25c5-2 8-13 14-13s9 11 14 13z"/>',
  gem: '<path d="M16 3 26 12 16 29 6 12z"/><path d="M6 12h20M16 3l-4 9 4 17 4-17z" stroke="#fff8" fill="none"/>',
  ingot: '<path d="M3 23 8 12h16l5 11z"/><path d="M8 12h16l-2 4H10z" fill="#fff6"/>',
  berry: '<circle cx="11" cy="20" r="6"/><circle cx="21" cy="21" r="6"/><circle cx="17" cy="12" r="6"/><path d="M17 8l5-5" stroke="#5a8f3a" stroke-width="3"/>',
  jar: '<rect x="8" y="10" width="16" height="18" rx="4"/><rect x="10" y="4" width="12" height="5" rx="1" fill="#d8c48c"/>',
  bottle: '<path d="M13 3h6v7l5 6v11a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V16l5-6z"/>',
  meat: '<ellipse cx="14" cy="14" rx="11" ry="9" transform="rotate(-30 14 14)"/><path d="m21 20 6 6" stroke="#efe6d2" stroke-width="5" stroke-linecap="round"/>',
  hide: '<path d="M8 4l5 4h6l5-4 3 7-4 4 4 9-6 4-5-3-5 3-6-4 4-9-4-4z"/>',
  bone: '<path d="M6 7c3-4 7 0 5 3l10 10c3-2 7 2 4 5-3 3-7-1-5-4L10 11c-3 2-7-1-4-4z"/>',
  rope: '<ellipse cx="16" cy="16" rx="11" ry="9" fill="none" stroke="C" stroke-width="3"/><ellipse cx="16" cy="16" rx="7" ry="5" fill="none" stroke="C" stroke-width="2.5"/><path d="M8 22c5-2 10-2 15 1M6 11c4 2 7 1 10-1" fill="none" stroke="C" stroke-width="2" stroke-linecap="round"/><path d="M24 19c4 1 5 4 3 7-2 2-5 1-6-1" fill="none" stroke="C" stroke-width="2.5" stroke-linecap="round"/>',
  bandage: '<rect x="3" y="11" width="26" height="10" rx="5" transform="rotate(35 16 16)"/><rect x="12" y="12" width="8" height="8" transform="rotate(35 16 16)" fill="#c94a4a"/>',
  axe: '<path d="M7 28 21 8" stroke="#8b5a32" stroke-width="3.5" stroke-linecap="round"/><path d="M15 6c5-5 12-3 14 3l-6 7z"/>',
  pickaxe: '<path d="M7 28 20 10" stroke="#8b5a32" stroke-width="3.5" stroke-linecap="round"/><path d="M7 6c9-4 17 1 21 13l-7-7z"/>',
  spear: '<path d="M4 29 23 9" stroke="#8b5a32" stroke-width="3" stroke-linecap="round"/><path d="M29 3l-3 11-7-7z"/>',
  sword: '<path d="M28 3 26 11 13 24l-4-4L21 6z"/><path d="m7 17 9 9M8 25l-4 4" stroke="#8b5a32" stroke-width="3.5" stroke-linecap="round"/>',
  hat: '<path d="M2 22c4-2 7-13 14-13s10 11 14 13c-8 4-20 4-28 0z"/>',
  shirt: '<path d="M11 4 3 9l3 8 3-1v12h14V16l3 1 3-8-8-5c-2 4-8 4-10 0z"/>',
  pants: '<path d="M8 4h16l3 24h-8l-3-15-3 15H5z"/>',
  boots: '<path d="M8 4h9v15l10 4v5H8z"/>',
  pack: '<path d="M12 8V5h8v3" stroke="C" stroke-width="3" fill="none"/><rect x="6" y="8" width="20" height="21" rx="6"/><rect x="10" y="17" width="12" height="8" rx="2" fill="#0004"/>',
  fire: '<path d="M16 2c2 7 9 9 9 17a9 9 0 0 1-18 0c0-4 2-6 4-8 0 3 1 5 3 5 2-4-1-8 2-14z"/><path d="m4 30 24-4M4 26l24 4" stroke="#8b5a32" stroke-width="3"/>',
  tent: '<path d="M16 4 30 28H2z"/><path d="m16 14 6 14H10z" fill="#0006"/>',
  wall: '<path d="M3 8h26v18H3z"/><path d="M3 14h26M3 20h26M12 8v6M22 14v6M12 20v6" stroke="#0006" stroke-width="1.5"/>',
  door: '<path d="M8 3h16v26H8z"/><circle cx="20" cy="17" r="2" fill="#ffd36a"/>',
  floor: '<path d="M2 20 16 11l14 9-14 9z"/><path d="m7 17 14 9M11 14l14 9" stroke="#0005" fill="none"/>',
  tower: '<path d="M8 4h4v4h3V4h3v4h3V4h3v9H8zM10 13h12l3 16H7z"/>',
  furnace: '<path d="M9 5h14l4 24H5z"/><rect x="11" y="18" width="10" height="8" rx="3" fill="#ff8a2a"/>',
};

export function iconSvg(id: ItemId): string {
  const def = itemDef(id);
  return `<svg viewBox="0 0 32 32" aria-hidden="true" fill="${def.color}">${SHAPES[def.icon].replaceAll('"C"', `"${def.color}"`)}</svg>`;
}
