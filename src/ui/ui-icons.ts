/** Interface glyphs (24x24). Item art lives in icons.ts. */
const line = (d: string): string =>
  `<path d="${d}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
const solid = (d: string): string => `<path d="${d}" fill="currentColor"/>`;
const dot = (x: number, y: number, r = 2): string => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor"/>`;

const SHAPES = {
  heart: solid('M12 21C5 16 2 12 2 8.5 2 5.4 4.4 3 7.4 3c1.9 0 3.6 1 4.6 2.6C13 4 14.700 3 16.600 3 19.600 3 22 5.4 22 8.500 22 12 19 16 12 21z'),
  bolt: solid('M13 2 4 14h6l-1 8 9-12h-6z'),
  food: solid('M14 3a7 7 0 0 1 4 12.700c-2 1.500-4.500 1.300-6 .800l-3 3a2.200 2.200 0 1 1-3 1.500 2.200 2.200 0 1 1-1.500-3 2.200 2.200 0 0 1 3-.500l3-3C10 12 9.500 9.500 11 7c.700-2 1.800-3.400 3-4z'),
  drop: solid('M12 2c4 5.500 7 9.200 7 13a7 7 0 0 1-14 0c0-3.800 3-7.500 7-13z'),
  spark: solid('M12 2l2.500 7.500L22 12l-7.500 2.500L12 22l-2.500-7.500L2 12l7.500-2.500z'),
  star: solid('M12 2l3 6.500 7 .800-5.200 4.800L18.200 21 12 17.500 5.800 21l1.400-6.900L2 9.300l7-.800z'),
  temp: line('M10 4a2 2 0 0 1 4 0v10a4.500 4.500 0 1 1-4 0zM12 9v8'),
  bag: line('M5 9a7 7 0 0 1 14 0v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2zM9 4V3h6v1M8 14h8v4H8z'),
  person: line('M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21c1-4.500 4-6 8-6s7 1.500 8 6'),
  door: line('M6 21V4h12v17M3 21h18M14 12h.01'),
  map: line('M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14'),
  pause: line('M8 5v14M16 5v14'),
  sun: dot(12, 12, 4) + line('M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2'),
  moon: solid('M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11z'),
  hand: line('M8 13V5a1.500 1.500 0 0 1 3 0v6-7.500a1.500 1.500 0 0 1 3 0V11V5a1.500 1.500 0 0 1 3 0v8l1.500-2a1.500 1.500 0 0 1 2.500 1.700L17 19c-1.200 2-3 3-5 3-4 0-6-3-7-6l-1.500-4a1.400 1.400 0 0 1 2.500-1z'),
  fist: line('M6 11V8a2 2 0 0 1 4 0V6.500a2 2 0 0 1 4 0V8a2 2 0 0 1 4 0v6c0 4-3 7-7 7s-6-3-6-6v-2a2 2 0 0 1 3.500-1H14'),
  run: dot(15, 4) + line('M13 8l-3 6 4 3v5M10 14l-3 4H3M13 8l3 4h4M13 8L8 9l-2 3'),
  jump: line('M12 15V3M7 8l5-5 5 5M5 20c2-1.500 4-2 7-2s5 .500 7 2'),
  sit: dot(9, 4) + line('M9 8v7h6l2 6M9 11h5M5 9v12M5 18h8'),
  stand: dot(12, 4) + line('M12 8v7M12 15l-3 7M12 15l3 7M7 11l5-2 5 2'),
  roll: line('M20 12a8 8 0 1 1-3-6.200M17 2v4h-4') + dot(12, 12, 3),
  snow: line('M12 2v20M4 7l16 10M20 7L4 17M9 3l3 3 3-3M9 21l3-3 3 3'),
  flame: solid('M13 2c1 5 7 7 7 12a8 8 0 0 1-16 0c0-3 2-5 3-6 0 2 1 4 3 4 2-3-1-6 3-10z'),
  tired: line('M4 6h7l-7 7h7M14 12h6l-6 7h6'),
  plus: line('M12 5v14M5 12h14'),
  check: line('M4 12l5 6L20 6'),
  cross: line('M6 6l12 12M18 6L6 18'),
  sword: line('M20 4l-1 5-9 9-4-4 9-9zM5 13l6 6M7 17l-4 4'),
  shield: line('M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z'),
  feather: line('M20 4c-8 0-14 6-14 12v4M6 16h6c5-2 8-6 8-12M9 13h7'),
  book: line('M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zM12 6v14'),
  target: line('M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z'),
  anvil: line('M3 8h18c0 3-3 5-6 5v3l3 4H6l3-4v-3c-3 0-6-2-6-5z'),
};

export type UiIcon = keyof typeof SHAPES;

export const uiIcon = (name: UiIcon): string => `<svg class="ui" viewBox="0 0 24 24" aria-hidden="true">${SHAPES[name]}</svg>`;

/** Fill every element that asks for a glyph with `data-icon`. */
export function decorateIcons(root: ParentNode): void {
  for (const el of root.querySelectorAll<HTMLElement>('[data-icon]')) {
    el.insertAdjacentHTML('afterbegin', uiIcon(el.dataset.icon as UiIcon));
  }
}
