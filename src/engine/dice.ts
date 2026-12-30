import { AbilityScores, DiceRollResult, SKILL_ABILITY_MAP, SkillKey, Colonist } from './types';

export function abilityModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function proficiencyBonus(level: number): number {
  return 2 + Math.floor((Math.max(1, level) - 1) / 4);
}

export function rollDie(sides: number, rng: () => number = Math.random): number {
  return Math.floor(rng() * sides) + 1;
}

/**
 * Parses and rolls standard RPG dice expressions like "1d8+3", "2d6", "1d4-1".
 */
export function rollDiceExpression(
  expr: string,
  options?: { crit?: boolean; rng?: () => number }
): { total: number; detail: string } {
  const rng = options?.rng ?? Math.random;
  const crit = options?.crit ?? false;
  const clean = expr.replace(/\s+/g, '').toLowerCase();
  const match = clean.match(/^(\d+)d(\d+)([+-]\d+)?$/);
  if (!match) {
    const flat = Number.parseInt(clean, 10);
    const val = Number.isNaN(flat) ? 1 : flat;
    return { total: Math.max(1, val), detail: `${val}` };
  }

  const baseCount = Number.parseInt(match[1], 10);
  const sides = Number.parseInt(match[2], 10);
  const bonus = match[3] ? Number.parseInt(match[3], 10) : 0;
  const count = crit ? baseCount * 2 : baseCount;

  const rolls: number[] = [];
  let sum = 0;
  for (let i = 0; i < count; i++) {
    const r = rollDie(sides, rng);
    rolls.push(r);
    sum += r;
  }

  const total = Math.max(1, sum + bonus);
  const bonusStr = bonus === 0 ? '' : bonus > 0 ? `+${bonus}` : `${bonus}`;
  const detail = `[${rolls.join('+')}]${bonusStr}${crit ? ' CRIT!' : ''}`;
  return { total, detail };
}

export function getSkillModifier(colonist: Colonist, skill: SkillKey): {
  total: number;
  label: string;
} {
  const ability = SKILL_ABILITY_MAP[skill];
  const baseMod = abilityModifier(colonist.stats[ability]);
  const isProf = colonist.proficientSkills.includes(skill);
  const prof = isProf ? proficiencyBonus(colonist.level) : 0;
  const traitBonus =
    (skill === 'Arcana' && colonist.traits.includes('Arcane-Touched')) ||
    (skill === 'Intimidation' && colonist.traits.includes('Oathbreaker')) ||
    (skill === 'Medicine' && colonist.traits.includes('Compassionate'))
      ? 2
      : 0;

  const total = baseMod + prof + traitBonus;
  const parts = [`${ability} ${baseMod >= 0 ? '+' : ''}${baseMod}`];
  if (prof > 0) parts.push(`Prof +${prof}`);
  if (traitBonus > 0) parts.push(`Trait +${traitBonus}`);
  return { total, label: parts.join(' • ') };
}

export function rollD20Check(params: {
  title: string;
  subtitle: string;
  dc: number;
  modifier: number;
  modifierLabel: string;
  advantageState?: 'normal' | 'advantage' | 'disadvantage';
  canUseInspiration?: boolean;
  rng?: () => number;
}): DiceRollResult {
  const rng = params.rng ?? Math.random;
  const adv = params.advantageState ?? 'normal';
  const r1 = rollDie(20, rng);
  const r2 = adv === 'normal' ? null : rollDie(20, rng);
  const d20Rolls = r2 === null ? [r1] : [r1, r2];

  let chosenRoll = r1;
  if (adv === 'advantage' && r2 !== null) {
    chosenRoll = Math.max(r1, r2);
  } else if (adv === 'disadvantage' && r2 !== null) {
    chosenRoll = Math.min(r1, r2);
  }

  const isNat20 = chosenRoll === 20;
  const isNat1 = chosenRoll === 1;
  const total = chosenRoll + params.modifier;
  const success = isNat20 ? true : isNat1 ? false : total >= params.dc;

  return {
    id: `roll_${Date.now()}_${Math.floor(rng() * 10000)}`,
    title: params.title,
    subtitle: params.subtitle,
    dc: params.dc,
    d20Rolls,
    chosenRoll,
    advantageState: adv,
    modifier: params.modifier,
    modifierLabel: params.modifierLabel,
    total,
    isNat20,
    isNat1,
    success,
    canUseInspiration: Boolean(params.canUseInspiration && !success),
  };
}

export function getBestColonistForSkill(
  colonists: Colonist[],
  skill: SkillKey
): { colonist: Colonist; modifier: number; label: string } | null {
  const active = colonists.filter((c) => !c.isDowned);
  if (active.length === 0) return null;

  let best = active[0];
  let bestInfo = getSkillModifier(best, skill);
  for (let i = 1; i < active.length; i++) {
    const info = getSkillModifier(active[i], skill);
    if (info.total > bestInfo.total) {
      best = active[i];
      bestInfo = info;
    }
  }
  return { colonist: best, modifier: bestInfo.total, label: bestInfo.label };
}

export function formatModifier(mod: number): string {
  return mod >= 0 ? `+${mod}` : `${mod}`;
}

export function getAbilitySummary(stats: AbilityScores): string {
  return `STR ${stats.STR} • DEX ${stats.DEX} • CON ${stats.CON} • INT ${stats.INT} • WIS ${stats.WIS} • CHA ${stats.CHA}`;
}
