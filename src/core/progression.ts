export type StatName = 'strength' | 'vitality' | 'agility' | 'intelligence' | 'defense' | 'critical';
export type SpellName = 'fireball' | 'heal' | 'frost';
export const SPELL_ORDER: readonly SpellName[] = ['fireball', 'heal', 'frost'];
export const SPELL_MAX = 3;

export const SPELLS: Record<SpellName, { mana: number; cooldown: number }> = {
  fireball: { mana: 25, cooldown: 3 },
  heal: { mana: 30, cooldown: 8 },
  frost: { mana: 35, cooldown: 10 },
};

export interface Progression {
  level: number;
  xp: number;
  points: number;
  stats: Record<StatName, number>;
  spells: Record<SpellName, number>;
}

export const createProgression = (): Progression => ({
  level: 1,
  xp: 0,
  points: 1,
  stats: { strength: 0, vitality: 0, agility: 0, intelligence: 0, defense: 0, critical: 0 },
  spells: { fireball: 0, heal: 0, frost: 0 },
});

export const xpToNext = (level: number): number => level * 40;

/** Returns how many levels were gained. */
export function addXp(p: Progression, amount: number): number {
  let gained = 0;
  p.xp += amount;
  while (p.xp >= xpToNext(p.level)) {
    p.xp -= xpToNext(p.level);
    p.level += 1;
    p.points += 2;
    gained += 1;
  }
  return gained;
}

export function spendStat(p: Progression, stat: StatName): boolean {
  if (p.points <= 0) return false;
  p.points -= 1;
  p.stats[stat] += 1;
  return true;
}

export function learnSpell(p: Progression, spell: SpellName): boolean {
  if (p.points <= 0 || p.spells[spell] >= SPELL_MAX) return false;
  p.points -= 1;
  p.spells[spell] += 1;
  return true;
}

export const derived = (p: Progression) => ({
  maxHp: 100 + p.stats.vitality * 10,
  maxStamina: 100 + p.stats.agility * 5,
  speed: 1 + Math.min(10, p.stats.agility) * 0.015,
  damage: 1 + p.stats.strength * 0.08,
  defense: p.stats.defense * 2,
  crit: Math.min(0.5, 0.05 + p.stats.critical * 0.03),
  maxMana: 50 + p.stats.intelligence * 10,
});
