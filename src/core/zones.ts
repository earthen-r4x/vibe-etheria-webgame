/** The only places where the four legendary resources exist. */
export interface RareZone {
  id: 'mithril' | 'adamantium' | 'orichalcum' | 'ether';
  name: string;
  x: number;
  z: number;
  radius: number;
  /** Ground tint. */
  color: number;
}

export const RARE_ZONES: readonly RareZone[] = [
  { id: 'mithril', name: 'Thung lũng Mithril', x: -125, z: -55, radius: 22, color: 0x5f7396 },
  { id: 'mithril', name: 'Mỏ Mithril băng giá', x: -330, z: -220, radius: 26, color: 0x7590b8 },
  { id: 'adamantium', name: 'Đầm độc Adamantium', x: -115, z: 120, radius: 22, color: 0x6a6d3a },
  { id: 'adamantium', name: 'Hố Adamantium sâu', x: -260, z: 330, radius: 28, color: 0x7a4f4f },
  { id: 'orichalcum', name: 'Vùng đất cháy Orichalcum', x: 125, z: 115, radius: 22, color: 0x8a5a3c },
  { id: 'orichalcum', name: 'Núi lửa Orichalcum', x: 320, z: 280, radius: 30, color: 0xb8613a },
  { id: 'ether', name: 'Khe nứt Ether', x: 130, z: -40, radius: 22, color: 0x4d6f78 },
  { id: 'ether', name: 'Vực Ether cực hiếm', x: 390, z: -310, radius: 32, color: 0x6c9aa6 },
];

export function zoneAt(x: number, z: number): RareZone | null {
  return RARE_ZONES.find((r) => Math.hypot(x - r.x, z - r.z) < r.radius) ?? null;
}
