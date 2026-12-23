import { derived, SPELL_MAX, SPELL_ORDER, SPELLS, xpToNext, type SpellName, type StatName } from '../core/progression';
import type { GameSimulation } from '../core/simulation';
import type { GameSnapshot } from '../core/types';
import { SPELL_NAMES, STAT_NAMES } from './labels';
import { uiIcon, type UiIcon } from './ui-icons';

const STAT_ICONS: Record<StatName, UiIcon> = {
  strength: 'sword', vitality: 'heart', agility: 'feather', intelligence: 'book', defense: 'shield', critical: 'target',
};
const SPELL_ICONS: Record<SpellName, UiIcon> = { fireball: 'flame', heal: 'heart', frost: 'snow' };

/** Level, attribute points and spells. */
export class CharacterPanel {
  private signature = '';
  private readonly panel = document.getElementById('screen-character')!;
  private readonly body = document.getElementById('char-body')!;

  private readonly handleClick = (event: Event): void => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (button?.dataset.stat) this.sim.spendStat(button.dataset.stat as StatName);
    if (button?.dataset.spell) this.sim.learnSpell(button.dataset.spell as SpellName);
    this.update(this.sim.getSnapshot());
  };

  constructor(private readonly sim: GameSimulation) {
    this.panel.addEventListener('click', this.handleClick);
  }

  update(s: GameSnapshot): void {
    if (this.panel.hidden) return;
    const p = s.progression;
    const signature = JSON.stringify(p);
    if (signature === this.signature) return;
    this.signature = signature;
    const d = derived(p);
    const can = p.points > 0;
    const stats = (Object.keys(STAT_NAMES) as StatName[]).map((key) =>
      `<div class="row">${uiIcon(STAT_ICONS[key])}<span>${STAT_NAMES[key][0]}<small>${STAT_NAMES[key][1]}</small></span><b>${p.stats[key]}</b>
       <button type="button" data-stat="${key}" aria-label="Tăng ${STAT_NAMES[key][0]}" ${can ? '' : 'disabled'}>${uiIcon('plus')}</button></div>`).join('');
    const spells = SPELL_ORDER.map((key) => {
      const [name, hotkey, text] = SPELL_NAMES[key];
      const level = p.spells[key];
      return `<div class="row">${uiIcon(SPELL_ICONS[key])}<span>${name} [${hotkey}]<small>${text} · ${SPELLS[key].mana} năng lượng</small></span><b>${level}/${SPELL_MAX}</b>
        <button type="button" data-spell="${key}" ${can && level < SPELL_MAX ? '' : 'disabled'}>${level ? 'Nâng' : 'Học'}</button></div>`;
    }).join('');
    this.body.innerHTML = `<p class="stats">Cấp ${p.level} · Kinh nghiệm ${p.xp}/${xpToNext(p.level)} · <strong>${p.points} điểm kỹ năng</strong><br>
      Máu ${d.maxHp} · Thể lực ${d.maxStamina} · Sát thương ×${d.damage.toFixed(2)} · Chí mạng ${Math.round(d.crit * 100)}%</p>
      <div class="columns"><div><h3>Chỉ số</h3>${stats}</div><div><h3>Phép thuật</h3>${spells}</div></div>`;
  }

  dispose(): void {
    this.panel.removeEventListener('click', this.handleClick);
  }
}
