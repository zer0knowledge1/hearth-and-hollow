import {
  Colonist,
  CombatAbility,
  CombatParticipant,
  DiceRollResult,
  Enemy,
  EnemyArchetype,
  GameState,
} from './types';
import {
  abilityModifier,
  proficiencyBonus,
  rollD20Check,
  rollDiceExpression,
  rollDie,
} from './dice';
import {
  chebyshevDist,
  computeReachableTiles,
  findPath,
  hasCoverBonus,
  hasHighGround,
  isTileWalkable,
  manhattanDist,
} from './pathfinding';
import { appendLog } from './colonySim';

interface EnemyTemplate {
  name: string;
  archetype: EnemyArchetype;
  icon: string;
  maxHp: number;
  ac: number;
  speed: number;
  attackBonus: number;
  damageDice: string;
  range: number;
  xpReward: number;
  goldDrop: number;
  dex: number;
}

const ENEMY_TEMPLATES: Record<EnemyArchetype, EnemyTemplate> = {
  hollow_stalker: {
    name: 'Hollow Stalker',
    archetype: 'hollow_stalker',
    icon: '🐺',
    maxHp: 18,
    ac: 12,
    speed: 5,
    attackBonus: 4,
    damageDice: '1d6+2',
    range: 1,
    xpReward: 40,
    goldDrop: 6,
    dex: 14,
  },
  raider_brigand: {
    name: 'Ash Raider',
    archetype: 'raider_brigand',
    icon: '🪓',
    maxHp: 22,
    ac: 13,
    speed: 4,
    attackBonus: 4,
    damageDice: '1d8+2',
    range: 1,
    xpReward: 45,
    goldDrop: 10,
    dex: 12,
  },
  blood_cultist: {
    name: 'Blood Cultist',
    archetype: 'blood_cultist',
    icon: '🩸',
    maxHp: 16,
    ac: 12,
    speed: 4,
    attackBonus: 5,
    damageDice: '1d8+1',
    range: 4,
    xpReward: 50,
    goldDrop: 12,
    dex: 13,
  },
  bone_warden: {
    name: 'Bone Warden',
    archetype: 'bone_warden',
    icon: '💀',
    maxHp: 32,
    ac: 15,
    speed: 3,
    attackBonus: 5,
    damageDice: '1d10+3',
    range: 1,
    xpReward: 75,
    goldDrop: 18,
    dex: 10,
  },
};

function getOccupiedSet(state: GameState, excludeId?: string): Set<string> {
  const occupied = new Set<string>();
  for (const c of state.colonists) {
    if (!c.isDowned && c.id !== excludeId) occupied.add(`${c.x},${c.y}`);
  }
  for (const e of state.enemies) {
    if (e.isAlive && e.id !== excludeId) occupied.add(`${e.x},${e.y}`);
  }
  return occupied;
}

function findEdgeSpawnTiles(state: GameState, count: number): Array<{ x: number; y: number }> {
  const candidates: Array<{ x: number; y: number }> = [];
  const occupied = getOccupiedSet(state);
  const w = state.mapWidth;
  const h = state.mapHeight;

  for (let x = 0; x < w; x++) {
    if (isTileWalkable(state.tiles, state.buildings, x, 0, occupied)) candidates.push({ x, y: 0 });
    if (isTileWalkable(state.tiles, state.buildings, x, h - 1, occupied)) candidates.push({ x, y: h - 1 });
  }
  for (let y = 1; y < h - 1; y++) {
    if (isTileWalkable(state.tiles, state.buildings, 0, y, occupied)) candidates.push({ x: 0, y });
    if (isTileWalkable(state.tiles, state.buildings, w - 1, y, occupied)) candidates.push({ x: w - 1, y });
  }

  // Pick clustered edge tiles so raiders attack from a cohesive direction
  const chosen: Array<{ x: number; y: number }> = [];
  if (candidates.length === 0) return chosen;
  const anchor = candidates[Math.floor(Math.random() * candidates.length)];
  candidates.sort((a, b) => manhattanDist(a.x, a.y, anchor.x, anchor.y) - manhattanDist(b.x, b.y, anchor.x, anchor.y));

  for (let i = 0; i < Math.min(count, candidates.length); i++) {
    chosen.push(candidates[i]);
  }
  return chosen;
}

export function spawnEnemiesForRaid(
  state: GameState,
  archetypes?: EnemyArchetype[]
): Enemy[] {
  const diffScale =
    state.difficulty === 'Storyteller' ? 0.85 : state.difficulty === 'Honour' ? 1.25 : 1;
  const dayBonus = Math.floor((state.day - 1) / 2);
  const list: EnemyArchetype[] =
    archetypes ??
    (state.day >= 4
      ? ['bone_warden', 'blood_cultist', 'raider_brigand']
      : state.day >= 2
      ? ['raider_brigand', 'blood_cultist', 'hollow_stalker']
      : ['hollow_stalker', 'raider_brigand']);

  const spawns = findEdgeSpawnTiles(state, list.length);
  return list.slice(0, spawns.length).map((arch, idx) => {
    const tpl = ENEMY_TEMPLATES[arch];
    const hp = Math.max(10, Math.round((tpl.maxHp + dayBonus * 3) * diffScale));
    return {
      id: `enemy_${Date.now()}_${idx}`,
      name: tpl.name,
      archetype: arch,
      icon: tpl.icon,
      x: spawns[idx].x,
      y: spawns[idx].y,
      hp,
      maxHp: hp,
      ac: tpl.ac,
      speed: tpl.speed,
      stats: { STR: 14, DEX: tpl.dex, CON: 13, INT: 10, WIS: 10, CHA: 8 },
      attackBonus: tpl.attackBonus + Math.floor(dayBonus / 2),
      damageDice: tpl.damageDice,
      range: tpl.range,
      xpReward: tpl.xpReward,
      goldDrop: tpl.goldDrop,
      isAlive: true,
    };
  });
}

function hydrateTurnForCurrent(state: GameState): GameState {
  const participant = state.combat.turnOrder[state.combat.currentTurnIndex];
  if (!participant) return state;

  if (participant.isEnemy) {
    return {
      ...state,
      combat: {
        ...state.combat,
        remainingMovement: 0,
        actionUsed: false,
        bonusActionUsed: false,
        selectedAbilityId: null,
        reachableTiles: [],
      },
    };
  }

  const col = state.colonists.find((c) => c.id === participant.id);
  if (!col) return state;

  const occupied = getOccupiedSet(state, col.id);
  const reachable = computeReachableTiles(
    state.tiles,
    state.buildings,
    { x: col.x, y: col.y },
    col.speed,
    occupied
  ).map((p) => ({ x: p.x, y: p.y }));

  return {
    ...state,
    selectedColonistId: col.id,
    combat: {
      ...state.combat,
      remainingMovement: col.speed,
      actionUsed: false,
      bonusActionUsed: false,
      selectedAbilityId: col.abilities[0]?.id ?? null,
      reachableTiles: reachable,
    },
  };
}

export function startCombatEncounter(
  state: GameState,
  encounterTitle: string,
  archetypes?: EnemyArchetype[],
  rng: () => number = Math.random
): GameState {
  const enemies = spawnEnemiesForRaid(state, archetypes);
  if (enemies.length === 0) return state;

  const participants: CombatParticipant[] = [];
  for (const col of state.colonists) {
    if (col.isDowned) continue;
    const init = rollDie(20, rng) + abilityModifier(col.stats.DEX);
    participants.push({ id: col.id, isEnemy: false, initiative: init });
  }
  for (const enemy of enemies) {
    const init = rollDie(20, rng) + abilityModifier(enemy.stats.DEX);
    participants.push({ id: enemy.id, isEnemy: true, initiative: init });
  }

  participants.sort((a, b) => b.initiative - a.initiative);

  const nextState: GameState = {
    ...state,
    buildPlacementType: null,
    activeEvent: null,
    enemies,
    combat: {
      active: true,
      round: 1,
      turnOrder: participants,
      currentTurnIndex: 0,
      remainingMovement: 0,
      actionUsed: false,
      bonusActionUsed: false,
      selectedAbilityId: null,
      reachableTiles: [],
      combatLog: [`⚔️ ${encounterTitle} — Roll for Initiative!`],
      encounterTitle,
    },
    logs: appendLog(
      state.logs,
      state.day,
      `Tactical Combat: ${encounterTitle} (${enemies.length} hostiles spotted)!`,
      'combat'
    ),
  };

  return hydrateTurnForCurrent(nextState);
}

export function getActiveCombatant(state: GameState): {
  participant: CombatParticipant;
  colonist?: Colonist;
  enemy?: Enemy;
} | null {
  if (!state.combat.active) return null;
  const participant = state.combat.turnOrder[state.combat.currentTurnIndex];
  if (!participant) return null;
  if (participant.isEnemy) {
    return {
      participant,
      enemy: state.enemies.find((e) => e.id === participant.id),
    };
  }
  return {
    participant,
    colonist: state.colonists.find((c) => c.id === participant.id),
  };
}

export function moveActiveColonist(state: GameState, targetX: number, targetY: number): GameState {
  const active = getActiveCombatant(state);
  if (!active || active.participant.isEnemy || !active.colonist) return state;
  const col = active.colonist;

  const occupied = getOccupiedSet(state, col.id);
  const reachableWithCost = computeReachableTiles(
    state.tiles,
    state.buildings,
    { x: col.x, y: col.y },
    state.combat.remainingMovement,
    occupied
  );
  const found = reachableWithCost.find((p) => p.x === targetX && p.y === targetY);
  if (!found) return state;

  const nextRemaining = Math.max(0, state.combat.remainingMovement - found.cost);
  const steppedOnFire = state.tiles[targetY][targetX].burningTurns > 0;
  const burnDmg = steppedOnFire ? 3 : 0;

  const colonists = state.colonists.map((c) => {
    if (c.id !== col.id) return c;
    const hp = Math.max(0, c.hp - burnDmg);
    return { ...c, x: targetX, y: targetY, hp, isDowned: hp <= 0 };
  });

  const nextOccupied = getOccupiedSet({ ...state, colonists }, col.id);
  const nextReachable = computeReachableTiles(
    state.tiles,
    state.buildings,
    { x: targetX, y: targetY },
    nextRemaining,
    nextOccupied
  ).map((p) => ({ x: p.x, y: p.y }));

  const combatLog = steppedOnFire
    ? [`🔥 ${col.name} steps through flames (-${burnDmg} HP).`, ...state.combat.combatLog].slice(0, 20)
    : state.combat.combatLog;

  return {
    ...state,
    colonists,
    combat: {
      ...state.combat,
      remainingMovement: nextRemaining,
      reachableTiles: nextReachable,
      combatLog,
    },
  };
}

function awardXpAndCheckLevelUp(col: Colonist, xpGain: number): { colonist: Colonist; leveledUp: boolean } {
  const nextXp = col.xp + xpGain;
  const threshold = col.level * 100;
  if (nextXp >= threshold) {
    const newMaxHp = col.maxHp + 6;
    return {
      leveledUp: true,
      colonist: {
        ...col,
        level: col.level + 1,
        xp: nextXp - threshold,
        maxHp: newMaxHp,
        hp: Math.min(newMaxHp, col.hp + 8),
      },
    };
  }
  return { leveledUp: false, colonist: { ...col, xp: nextXp } };
}

export function checkCombatResolution(state: GameState): GameState {
  if (!state.combat.active) return state;

  const livingEnemies = state.enemies.filter((e) => e.isAlive);
  const standingColonists = state.colonists.filter((c) => !c.isDowned);

  if (livingEnemies.length === 0) {
    const totalXp = state.enemies.reduce((sum, e) => sum + e.xpReward, 0);
    const totalGold = state.enemies.reduce((sum, e) => sum + e.goldDrop, 0);
    const perColXp = Math.max(15, Math.floor(totalXp / Math.max(1, state.colonists.length)));

    let logs = state.logs;
    const colonists = state.colonists.map((c) => {
      const { colonist, leveledUp } = awardXpAndCheckLevelUp(c, perColXp);
      if (leveledUp) {
        logs = appendLog(logs, state.day, `⭐ ${colonist.name} reached Level ${colonist.level}!`, 'good');
      }
      return {
        ...colonist,
        mood: Math.min(100, colonist.mood + 10),
        cooldowns: {},
      };
    });

    logs = appendLog(
      logs,
      state.day,
      `Victory! Claimed +${totalGold} Gold and +${perColXp} XP per survivor.`,
      'good'
    );

    return {
      ...state,
      colonists,
      enemies: [],
      resources: {
        ...state.resources,
        gold: state.resources.gold + totalGold,
      },
      combat: {
        active: false,
        round: 0,
        turnOrder: [],
        currentTurnIndex: 0,
        remainingMovement: 0,
        actionUsed: false,
        bonusActionUsed: false,
        selectedAbilityId: null,
        reachableTiles: [],
        combatLog: [],
        encounterTitle: '',
      },
      logs,
    };
  }

  if (standingColonists.length === 0) {
    return {
      ...state,
      isGameOver: true,
      gameOverReason: `All exiles of ${state.colonyName} fell during ${state.combat.encounterTitle}. The Hearthfire goes cold.`,
      combat: { ...state.combat, active: false },
    };
  }

  return state;
}

export function executeCombatAbility(
  state: GameState,
  ability: CombatAbility,
  targetX: number,
  targetY: number,
  rng: () => number = Math.random
): { state: GameState; roll?: DiceRollResult; error?: string } {
  const active = getActiveCombatant(state);
  if (!active || active.participant.isEnemy || !active.colonist) {
    return { state, error: 'Not a colonist turn.' };
  }
  const actor = active.colonist;

  if (ability.cost === 'action' && state.combat.actionUsed) {
    return { state, error: 'Action already used this turn.' };
  }
  if (ability.cost === 'bonus' && state.combat.bonusActionUsed) {
    return { state, error: 'Bonus Action already used this turn.' };
  }
  if ((actor.cooldowns[ability.id] ?? 0) > 0) {
    return { state, error: `${ability.name} is on cooldown.` };
  }

  const dist = chebyshevDist(actor.x, actor.y, targetX, targetY);
  if (ability.targetType !== 'self' && dist > ability.range) {
    return { state, error: `Target out of range (max ${ability.range} tiles).` };
  }

  const forgeBonus = Object.values(state.buildings).some((b) => b.type === 'forge' && b.isComplete) ? 1 : 0;
  const statMod = abilityModifier(actor.stats[ability.abilityScore]);
  const prof = proficiencyBonus(actor.level);
  let combatLog = [...state.combat.combatLog];
  let tiles = state.tiles;
  let colonists = [...state.colonists];
  let enemies = [...state.enemies];
  let rollResult: DiceRollResult | undefined;

  // Healing / Self abilities
  if (ability.healDice) {
    const targetAlly =
      ability.targetType === 'self'
        ? actor
        : colonists.find((c) => c.x === targetX && c.y === targetY);
    if (!targetAlly) return { state, error: 'Tap an ally in range to heal.' };

    const heal = rollDiceExpression(ability.healDice, { rng });
    const amount = heal.total + Math.max(0, statMod);
    colonists = colonists.map((c) =>
      c.id === targetAlly.id
        ? { ...c, hp: Math.min(c.maxHp, c.hp + amount), isDowned: false }
        : c
    );
    combatLog = [
      `💚 ${actor.name} casts ${ability.name} on ${targetAlly.name} (+${amount} HP).`,
      ...combatLog,
    ].slice(0, 20);
  } else if (ability.targetType === 'tile_aoe') {
    const radius = ability.aoeRadius ?? 1;
    const hitEnemies = enemies.filter(
      (e) => e.isAlive && chebyshevDist(e.x, e.y, targetX, targetY) <= radius
    );

    const dmgRoll = rollDiceExpression(ability.damageDice ?? '2d6', { rng });
    const totalDmg = dmgRoll.total + Math.max(0, statMod) + forgeBonus;

    enemies = enemies.map((e) => {
      if (!hitEnemies.some((h) => h.id === e.id)) return e;
      const nextHp = Math.max(0, e.hp - totalDmg);
      return { ...e, hp: nextHp, isAlive: nextHp > 0 };
    });

    if (ability.appliesBurning) {
      tiles = tiles.map((row, ry) =>
        row.map((t, rx) =>
          chebyshevDist(rx, ry, targetX, targetY) <= radius && t.terrain !== 'water'
            ? { ...t, burningTurns: 3 }
            : t
        )
      );
    }

    combatLog = [
      `☄️ ${actor.name} unleashes ${ability.name} for ${totalDmg} fire dmg (${hitEnemies.length} foes hit, ground ignited)!`,
      ...combatLog,
    ].slice(0, 20);
  } else {
    // Single-target enemy attack
    const target = enemies.find((e) => e.isAlive && e.x === targetX && e.y === targetY);
    if (!target) return { state, error: 'Tap a hostile enemy in range.' };

    const highGround = hasHighGround(state.tiles, state.buildings, actor.x, actor.y) ? 2 : 0;
    const cover = hasCoverBonus(state.tiles, state.buildings, target.x, target.y) ? 2 : 0;
    const targetAC = target.ac + cover;
    const attackBonus = statMod + prof + highGround;
    const modParts = [`${ability.abilityScore} ${statMod >= 0 ? '+' : ''}${statMod}`, `Prof +${prof}`];
    if (highGround > 0) modParts.push('High Ground +2');

    rollResult = rollD20Check({
      title: `${actor.name} • ${ability.name}`,
      subtitle: `vs ${target.name} (AC ${targetAC}${cover > 0 ? ' w/ Cover' : ''})`,
      dc: targetAC,
      modifier: attackBonus,
      modifierLabel: modParts.join(' • '),
      advantageState: ability.grantsAdvantage ? 'advantage' : 'normal',
      canUseInspiration: false,
      rng,
    });

    if (rollResult.success) {
      const dmg = rollDiceExpression(ability.damageDice ?? '1d8', {
        crit: rollResult.isNat20,
        rng,
      });
      const totalDmg = dmg.total + Math.max(0, statMod) + forgeBonus;
      rollResult = {
        ...rollResult,
        damageTotal: totalDmg,
        damageDetail: `${dmg.detail}${statMod + forgeBonus > 0 ? `+${statMod + forgeBonus}` : ''}`,
      };

      // Optional shove knockback
      let nextX = target.x;
      let nextY = target.y;
      if (ability.shoveDistance) {
        const dx = Math.sign(target.x - actor.x);
        const dy = Math.sign(target.y - actor.y);
        const pushX = target.x + dx;
        const pushY = target.y + dy;
        const occupied = getOccupiedSet(state);
        if (isTileWalkable(tiles, state.buildings, pushX, pushY, occupied)) {
          nextX = pushX;
          nextY = pushY;
        }
      }

      if (ability.appliesBurning) {
        tiles = tiles.map((row, ry) =>
          ry === nextY
            ? row.map((t, rx) => (rx === nextX ? { ...t, burningTurns: 2 } : t))
            : row
        );
      }

      enemies = enemies.map((e) => {
        if (e.id !== target.id) return e;
        const nextHp = Math.max(0, e.hp - totalDmg);
        return { ...e, x: nextX, y: nextY, hp: nextHp, isAlive: nextHp > 0 };
      });

      const killed = target.hp - totalDmg <= 0;
      combatLog = [
        `${rollResult.isNat20 ? '💥 CRIT!' : '⚔️'} ${actor.name} hits ${target.name} for ${totalDmg} dmg${killed ? ' (SLAIN!)' : ''}.`,
        ...combatLog,
      ].slice(0, 20);
    } else {
      combatLog = [
        `💨 ${actor.name} misses ${target.name} (rolled ${rollResult.total} vs AC ${targetAC}).`,
        ...combatLog,
      ].slice(0, 20);
    }
  }

  // Apply cooldown and action economy
  colonists = colonists.map((c) =>
    c.id === actor.id && ability.cooldownMax > 0
      ? { ...c, cooldowns: { ...c.cooldowns, [ability.id]: ability.cooldownMax } }
      : c
  );

  let nextState: GameState = {
    ...state,
    tiles,
    colonists,
    enemies,
    pendingDiceRoll: rollResult ?? state.pendingDiceRoll,
    combat: {
      ...state.combat,
      actionUsed: ability.cost === 'action' ? true : state.combat.actionUsed,
      bonusActionUsed: ability.cost === 'bonus' ? true : state.combat.bonusActionUsed,
      combatLog,
    },
  };

  nextState = checkCombatResolution(nextState);
  return { state: nextState, roll: rollResult };
}

/**
 * Runs one enemy turn (AI pathfinds to nearest standing colonist & attacks if in range).
 */
export function runEnemyTurn(state: GameState, rng: () => number = Math.random): GameState {
  const active = getActiveCombatant(state);
  if (!active || !active.participant.isEnemy || !active.enemy || !active.enemy.isAlive) {
    return advanceCombatTurn(state, rng);
  }

  const enemy = active.enemy;
  const targets = state.colonists.filter((c) => !c.isDowned);
  if (targets.length === 0) return checkCombatResolution(state);

  // Pick closest colonist
  targets.sort(
    (a, b) => manhattanDist(enemy.x, enemy.y, a.x, a.y) - manhattanDist(enemy.x, enemy.y, b.x, b.y)
  );
  const target = targets[0];

  let nextX = enemy.x;
  let nextY = enemy.y;
  let combatLog = [...state.combat.combatLog];

  // Move if out of range
  if (chebyshevDist(enemy.x, enemy.y, target.x, target.y) > enemy.range) {
    const occupied = getOccupiedSet(state, enemy.id);
    const path = findPath(
      state.tiles,
      state.buildings,
      { x: enemy.x, y: enemy.y },
      { x: target.x, y: target.y },
      { stopAdjacent: true, occupiedSet: occupied }
    );
    const steps = Math.min(enemy.speed, path.length);
    if (steps > 0) {
      nextX = path[steps - 1].x;
      nextY = path[steps - 1].y;
    }
  }

  let colonists = [...state.colonists];
  const enemies = state.enemies.map((e) =>
    e.id === enemy.id ? { ...e, x: nextX, y: nextY } : e
  );

  // Attack if now in range
  if (chebyshevDist(nextX, nextY, target.x, target.y) <= enemy.range) {
    const cover = hasCoverBonus(state.tiles, state.buildings, target.x, target.y) ? 2 : 0;
    const targetAC = target.ac + cover;
    const attackRoll = rollDie(20, rng);
    const hit = attackRoll === 20 || (attackRoll !== 1 && attackRoll + enemy.attackBonus >= targetAC);

    if (hit) {
      const dmg = rollDiceExpression(enemy.damageDice, { crit: attackRoll === 20, rng });
      colonists = colonists.map((c) => {
        if (c.id !== target.id) return c;
        const hp = Math.max(0, c.hp - dmg.total);
        return { ...c, hp, isDowned: hp <= 0 };
      });
      const downed = target.hp - dmg.total <= 0;
      combatLog = [
        `${enemy.icon} ${enemy.name} strikes ${target.name} for ${dmg.total} dmg${downed ? ' (DOWNED!)' : ''}!`,
        ...combatLog,
      ].slice(0, 20);
    } else {
      combatLog = [
        `🛡️ ${target.name} deflects ${enemy.name}'s attack${cover > 0 ? ' behind cover' : ''}!`,
        ...combatLog,
      ].slice(0, 20);
    }
  } else {
    combatLog = [`${enemy.icon} ${enemy.name} advances through the dark.`, ...combatLog].slice(0, 20);
  }

  let nextState: GameState = {
    ...state,
    colonists,
    enemies,
    combat: {
      ...state.combat,
      combatLog,
    },
  };

  nextState = checkCombatResolution(nextState);
  if (!nextState.combat.active) return nextState;
  return advanceCombatTurn(nextState, rng);
}

export function advanceCombatTurn(state: GameState, rng: () => number = Math.random): GameState {
  if (!state.combat.active) return state;

  const order = state.combat.turnOrder;
  const total = order.length;
  if (total === 0) return state;

  let nextIndex = state.combat.currentTurnIndex;
  let round = state.combat.round;
  let colonists = state.colonists;
  let tiles = state.tiles;

  for (let tries = 0; tries < total; tries++) {
    nextIndex = (nextIndex + 1) % total;
    if (nextIndex === 0) {
      round += 1;
      // Decrement cooldowns & burning tiles on new round
      colonists = colonists.map((c) => {
        const nextCd: Record<string, number> = {};
        for (const [k, v] of Object.entries(c.cooldowns)) {
          if (v > 1) nextCd[k] = v - 1;
        }
        return { ...c, cooldowns: nextCd };
      });
      tiles = tiles.map((row) =>
        row.map((t) => ({ ...t, burningTurns: Math.max(0, t.burningTurns - 1) }))
      );
    }

    const p = order[nextIndex];
    const alive = p.isEnemy
      ? state.enemies.some((e) => e.id === p.id && e.isAlive)
      : colonists.some((c) => c.id === p.id && !c.isDowned);

    if (alive) {
      const hydrated = hydrateTurnForCurrent({
        ...state,
        colonists,
        tiles,
        combat: {
          ...state.combat,
          round,
          currentTurnIndex: nextIndex,
        },
      });
      return hydrated;
    }
  }

  return checkCombatResolution(state);
}
