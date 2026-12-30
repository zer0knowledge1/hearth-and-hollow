import {
  Building,
  BuildingType,
  Colonist,
  GameState,
  LogEntry,
  ResourceKey,
  ResourceMap,
  TimePhase,
  WorkType,
} from './types';
import { BUILDING_DEFS } from './buildings';
import { findPath, manhattanDist } from './pathfinding';

export function appendLog(
  logs: LogEntry[],
  day: number,
  text: string,
  tone: LogEntry['tone'] = 'info'
): LogEntry[] {
  const entry: LogEntry = {
    id: `log_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
    day,
    text,
    tone,
  };
  return [entry, ...logs].slice(0, 40);
}

export function getTimePhase(hour: number): TimePhase {
  if (hour >= 5 && hour < 9) return 'Dawn';
  if (hour >= 9 && hour < 17) return 'Day';
  if (hour >= 17 && hour < 21) return 'Dusk';
  return 'Blood Moon';
}

export function canAfford(resources: ResourceMap, cost: Partial<ResourceMap>): boolean {
  for (const [k, amt] of Object.entries(cost)) {
    if ((resources[k as ResourceKey] ?? 0) < (amt ?? 0)) return false;
  }
  return true;
}

export function spendResources(resources: ResourceMap, cost: Partial<ResourceMap>): ResourceMap {
  const next = { ...resources };
  for (const [k, amt] of Object.entries(cost)) {
    const key = k as ResourceKey;
    next[key] = Math.max(0, (next[key] ?? 0) - (amt ?? 0));
  }
  return next;
}

export function placeBuildingBlueprint(
  state: GameState,
  type: BuildingType,
  x: number,
  y: number
): { state: GameState; ok: boolean; reason?: string } {
  const tile = state.tiles[y]?.[x];
  if (!tile) return { state, ok: false, reason: 'Out of bounds.' };
  if (tile.terrain === 'water') {
    return { state, ok: false, reason: 'Cannot build on deep water.' };
  }
  if (tile.buildingId) {
    return { state, ok: false, reason: 'A structure already occupies this tile.' };
  }

  const def = BUILDING_DEFS[type];
  if (!canAfford(state.resources, def.cost)) {
    return { state, ok: false, reason: `Not enough resources for ${def.name}.` };
  }

  const id = `bld_${type}_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const building: Building = {
    id,
    type,
    x,
    y,
    hp: Math.ceil(def.maxHp * 0.35),
    maxHp: def.maxHp,
    progress: 0,
    workRequired: def.workRequired,
    isComplete: false,
  };

  const nextTiles = state.tiles.map((row, ry) =>
    ry === y
      ? row.map((t, rx) => (rx === x ? { ...t, buildingId: id } : t))
      : row
  );

  return {
    ok: true,
    state: {
      ...state,
      tiles: nextTiles,
      buildings: { ...state.buildings, [id]: building },
      resources: spendResources(state.resources, def.cost),
      logs: appendLog(
        state.logs,
        state.day,
        `Blueprint laid for ${def.name} at (${x}, ${y}). Colonists will build it.`,
        'info'
      ),
    },
  };
}

export function toggleColonistWork(
  state: GameState,
  colonistId: string,
  work: WorkType
): GameState {
  return {
    ...state,
    colonists: state.colonists.map((c) =>
      c.id === colonistId
        ? {
            ...c,
            workPriorities: {
              ...c.workPriorities,
              [work]: !c.workPriorities[work],
            },
          }
        : c
    ),
  };
}

function findNearestBuilding(
  state: GameState,
  fromX: number,
  fromY: number,
  predicate: (b: Building) => boolean
): Building | null {
  let best: Building | null = null;
  let bestDist = Infinity;
  for (const b of Object.values(state.buildings)) {
    if (!predicate(b)) continue;
    const d = manhattanDist(fromX, fromY, b.x, b.y);
    if (d < bestDist) {
      bestDist = d;
      best = b;
    }
  }
  return best;
}

function findNearestResourceTile(
  state: GameState,
  fromX: number,
  fromY: number,
  terrains: string[]
): { x: number; y: number } | null {
  let best: { x: number; y: number } | null = null;
  let bestDist = Infinity;
  for (let y = 0; y < state.mapHeight; y++) {
    for (let x = 0; x < state.mapWidth; x++) {
      const t = state.tiles[y][x];
      if (!t.buildingId && terrains.includes(t.terrain) && (t.resourceAmount > 0 || t.terrain === 'soil')) {
        const d = manhattanDist(fromX, fromY, x, y);
        if (d < bestDist) {
          bestDist = d;
          best = { x, y };
        }
      }
    }
  }
  return best;
}

function assignColonistJob(state: GameState, col: Colonist): Colonist {
  // 1. Critical Hunger
  if (col.hunger < 38 && state.resources.rations > 0) {
    const hearth = findNearestBuilding(state, col.x, col.y, (b) => b.type === 'hearth' && b.isComplete);
    const tx = hearth?.x ?? col.x;
    const ty = hearth?.y ?? col.y;
    return {
      ...col,
      currentJob: { type: 'eat', targetX: tx, targetY: ty, label: 'Eating Rations' },
      path: findPath(state.tiles, state.buildings, { x: col.x, y: col.y }, { x: tx, y: ty }),
    };
  }

  // 2. Critical Rest
  if (col.rest < 32) {
    const bunk =
      findNearestBuilding(state, col.x, col.y, (b) => b.type === 'bunk' && b.isComplete) ??
      findNearestBuilding(state, col.x, col.y, (b) => b.type === 'hearth' && b.isComplete);
    const tx = bunk?.x ?? col.x;
    const ty = bunk?.y ?? col.y;
    return {
      ...col,
      currentJob: { type: 'rest', targetX: tx, targetY: ty, label: bunk?.type === 'bunk' ? 'Resting in Bunk' : 'Resting by Hearth' },
      path: findPath(state.tiles, state.buildings, { x: col.x, y: col.y }, { x: tx, y: ty }),
    };
  }

  // 3. Heal injured ally
  if (col.workPriorities.heal && state.resources.herbs > 0) {
    const injured = state.colonists.find((other) => other.id !== col.id && other.hp < other.maxHp * 0.8);
    if (injured) {
      return {
        ...col,
        currentJob: {
          type: 'heal',
          targetX: injured.x,
          targetY: injured.y,
          label: `Tending ${injured.name}`,
        },
        path: findPath(
          state.tiles,
          state.buildings,
          { x: col.x, y: col.y },
          { x: injured.x, y: injured.y },
          { stopAdjacent: true }
        ),
      };
    }
  }

  // 4. Build incomplete structures
  if (col.workPriorities.build) {
    const blueprint = findNearestBuilding(state, col.x, col.y, (b) => !b.isComplete);
    if (blueprint) {
      return {
        ...col,
        currentJob: {
          type: 'build',
          targetX: blueprint.x,
          targetY: blueprint.y,
          label: `Building ${BUILDING_DEFS[blueprint.type].shortLabel}`,
        },
        path: findPath(
          state.tiles,
          state.buildings,
          { x: col.x, y: col.y },
          { x: blueprint.x, y: blueprint.y },
          { stopAdjacent: true }
        ),
      };
    }
  }

  // 5. Chop timber if low or enabled
  if (col.workPriorities.chop && state.resources.timber < 80) {
    const tree = findNearestResourceTile(state, col.x, col.y, ['forest']);
    if (tree) {
      return {
        ...col,
        currentJob: { type: 'chop', targetX: tree.x, targetY: tree.y, label: 'Chopping Timber' },
        path: findPath(state.tiles, state.buildings, { x: col.x, y: col.y }, tree, { stopAdjacent: true }),
      };
    }
  }

  // 6. Mine iron / stone
  if (col.workPriorities.mine && (state.resources.iron < 45 || state.resources.stone < 60)) {
    const vein = findNearestResourceTile(state, col.x, col.y, ['iron_vein', 'stone', 'ruin']);
    if (vein) {
      return {
        ...col,
        currentJob: { type: 'mine', targetX: vein.x, targetY: vein.y, label: 'Mining Ore & Stone' },
        path: findPath(state.tiles, state.buildings, { x: col.x, y: col.y }, vein, { stopAdjacent: true }),
      };
    }
  }

  // 7. Forage rations/herbs
  if (col.workPriorities.forage && (state.resources.rations < 50 || state.resources.herbs < 20)) {
    const garden = findNearestBuilding(state, col.x, col.y, (b) => b.type === 'garden' && b.isComplete);
    const spot = garden ? { x: garden.x, y: garden.y } : findNearestResourceTile(state, col.x, col.y, ['soil']);
    if (spot) {
      return {
        ...col,
        currentJob: { type: 'forage', targetX: spot.x, targetY: spot.y, label: 'Foraging Supplies' },
        path: findPath(state.tiles, state.buildings, { x: col.x, y: col.y }, spot),
      };
    }
  }

  // Default: idle near hearth
  const hearth = findNearestBuilding(state, col.x, col.y, (b) => b.type === 'hearth' && b.isComplete);
  const hx = hearth?.x ?? col.x;
  const hy = hearth?.y ?? col.y;
  return {
    ...col,
    currentJob: { type: 'idle', targetX: hx, targetY: hy, label: 'Patrolling Camp' },
    path:
      manhattanDist(col.x, col.y, hx, hy) > 2
        ? findPath(state.tiles, state.buildings, { x: col.x, y: col.y }, { x: hx, y: hy }, { stopAdjacent: true })
        : [],
  };
}

/**
 * Advances the RimWorld colony simulation by one tick (~0.8s real time at 1x speed).
 */
export function stepColonyTick(state: GameState): GameState {
  if (state.combat.active || state.activeEvent || state.isGameOver || state.speed === 0) {
    return state;
  }

  const prevHour = state.hour;
  let hour = prevHour + 0.35;
  let day = state.day;
  let resources = { ...state.resources };
  let inspiration = state.inspiration;
  let logs = state.logs;

  // Check dawn transition
  const crossedDawn = prevHour < 6 && hour >= 6;
  if (hour >= 24) {
    hour -= 24;
    day += 1;
  }
  const timePhase = getTimePhase(hour);

  // Daily dawn yields from completed buildings
  const completedBuildings = Object.values(state.buildings).filter((b) => b.isComplete);
  const hasHearth = completedBuildings.some((b) => b.type === 'hearth');
  const bunkCount = completedBuildings.filter((b) => b.type === 'bunk').length;
  const gardenCount = completedBuildings.filter((b) => b.type === 'garden').length;
  const shrineCount = completedBuildings.filter((b) => b.type === 'shrine').length;
  const forgeCount = completedBuildings.filter((b) => b.type === 'forge').length;

  if (crossedDawn) {
    if (gardenCount > 0) {
      resources.rations += gardenCount * 5;
      resources.herbs += gardenCount * 2;
    }
    if (forgeCount > 0) {
      resources.iron += forgeCount * 2;
    }
    if (shrineCount > 0 && inspiration < 4) {
      inspiration = Math.min(4, inspiration + 1);
      logs = appendLog(logs, day, 'The Shrine of Echoes hums at dawn (+1 Inspiration).', 'good');
    }
    logs = appendLog(
      logs,
      day,
      `Dawn of Day ${day}.${gardenCount > 0 ? ` Gardens yielded +${gardenCount * 5} Rations.` : ''}`,
      'info'
    );
  }

  // Clone mutable copies of tiles & buildings for work progress
  const tiles = state.tiles.map((row) =>
    row.map((t) => ({
      ...t,
      burningTurns: Math.max(0, t.burningTurns - 1),
    }))
  );
  const buildings: Record<string, Building> = { ...state.buildings };

  // Update colonists
  const colonists: Colonist[] = state.colonists.map((rawCol) => {
    if (rawCol.isDowned) {
      // Slow passive stabilization if hearth is lit
      const nextHp = hasHearth ? Math.min(rawCol.maxHp, rawCol.hp + 1) : rawCol.hp;
      return {
        ...rawCol,
        hp: nextHp,
        isDowned: nextHp < Math.ceil(rawCol.maxHp * 0.25),
      };
    }

    let col: Colonist = {
      ...rawCol,
      hunger: Math.max(0, rawCol.hunger - 0.55),
      rest: Math.max(0, rawCol.rest - (timePhase === 'Blood Moon' ? 0.65 : 0.42)),
    };

    // Mood calculation (RimWorld-inspired)
    let moodTarget = 62;
    if (hasHearth) moodTarget += 10;
    if (bunkCount >= state.colonists.length) moodTarget += 8;
    if (shrineCount > 0) moodTarget += 10;
    if (col.hunger < 25) moodTarget -= 24;
    else if (col.hunger > 70) moodTarget += 6;
    if (col.rest < 25) moodTarget -= 20;
    if (timePhase === 'Blood Moon' && !col.traits.includes('Night-Owl')) moodTarget -= 12;
    if (col.traits.includes('Stoic')) moodTarget += 8;
    if (col.hp < col.maxHp * 0.5) moodTarget -= 14;

    const clampedTarget = Math.max(5, Math.min(100, moodTarget));
    col.mood = col.mood + (clampedTarget - col.mood) * 0.14;

    // Mental break check
    if (col.mood < 22 && col.mentalBreak === 'none') {
      col.mentalBreak = col.traits.includes('Bloodlust') ? 'berserk' : 'despair';
      logs = appendLog(
        logs,
        day,
        `Mental Break! ${col.name} falls into ${col.mentalBreak === 'berserk' ? 'a Berserk Rage' : 'Hollow Despair'}.`,
        'warn'
      );
    } else if (col.mood > 42 && col.mentalBreak !== 'none') {
      col.mentalBreak = 'none';
      logs = appendLog(logs, day, `${col.name} regains composure by the fire.`, 'good');
    }

    // Reassign job if idle or target finished
    const distToTarget = manhattanDist(col.x, col.y, col.currentJob.targetX, col.currentJob.targetY);
    const needsReassign =
      col.currentJob.type === 'idle' ||
      (col.hunger < 35 && col.currentJob.type !== 'eat' && resources.rations > 0) ||
      (col.rest < 30 && col.currentJob.type !== 'rest');

    if (needsReassign && col.mentalBreak === 'none') {
      col = assignColonistJob(
        { ...state, tiles, buildings, resources, colonists: state.colonists },
        col
      );
    }

    // Move one step along path
    if (col.path.length > 0) {
      const nextStep = col.path[0];
      col = {
        ...col,
        x: nextStep.x,
        y: nextStep.y,
        path: col.path.slice(1),
      };
      return col;
    }

    // Execute job at target
    const job = col.currentJob;
    if (col.mentalBreak === 'despair') {
      col.currentJob = { ...job, label: 'Hollow Despair' };
      return col;
    }

    if (job.type === 'eat') {
      if (resources.rations > 0) {
        resources.rations -= 1;
        col.hunger = Math.min(100, col.hunger + 48);
        col.hp = Math.min(col.maxHp, col.hp + 2);
      }
      col.currentJob = { type: 'idle', targetX: col.x, targetY: col.y, label: 'Fed & Ready' };
    } else if (job.type === 'rest') {
      const onBunk = Object.values(buildings).some(
        (b) => b.type === 'bunk' && b.isComplete && b.x === col.x && b.y === col.y
      );
      col.rest = Math.min(100, col.rest + (onBunk ? 16 : 10));
      col.hp = Math.min(col.maxHp, col.hp + (onBunk ? 3 : 1));
      if (col.rest >= 92) {
        col.currentJob = { type: 'idle', targetX: col.x, targetY: col.y, label: 'Rested' };
      }
    } else if (job.type === 'build' && distToTarget <= 1) {
      const tile = tiles[job.targetY]?.[job.targetX];
      const b = tile?.buildingId ? buildings[tile.buildingId] : null;
      if (b && !b.isComplete) {
        const nextProgress = b.progress + 5;
        const completed = nextProgress >= b.workRequired;
        buildings[b.id] = {
          ...b,
          progress: Math.min(b.workRequired, nextProgress),
          hp: completed ? b.maxHp : Math.min(b.maxHp, b.hp + 6),
          isComplete: completed,
        };
        if (completed) {
          logs = appendLog(
            logs,
            day,
            `${col.name} finished building ${BUILDING_DEFS[b.type].name}!`,
            'good'
          );
          col.currentJob = { type: 'idle', targetX: col.x, targetY: col.y, label: 'Job Complete' };
        }
      } else {
        col.currentJob = { type: 'idle', targetX: col.x, targetY: col.y, label: 'Job Complete' };
      }
    } else if (job.type === 'chop' && distToTarget <= 1) {
      const t = tiles[job.targetY]?.[job.targetX];
      if (t && t.terrain === 'forest' && t.resourceAmount > 0) {
        const harvested = Math.min(4, t.resourceAmount);
        t.resourceAmount -= harvested;
        resources.timber += harvested;
        if (t.resourceAmount <= 0) {
          t.terrain = 'soil';
          col.currentJob = { type: 'idle', targetX: col.x, targetY: col.y, label: 'Tree Cleared' };
        }
      } else {
        col.currentJob = { type: 'idle', targetX: col.x, targetY: col.y, label: 'Idle' };
      }
    } else if (job.type === 'mine' && distToTarget <= 1) {
      const t = tiles[job.targetY]?.[job.targetX];
      if (t && t.resourceAmount > 0) {
        const harvested = Math.min(3, t.resourceAmount);
        t.resourceAmount -= harvested;
        if (t.terrain === 'iron_vein') resources.iron += harvested;
        else if (t.terrain === 'ruin') {
          resources.stone += harvested;
          resources.gold += 3;
        } else resources.stone += harvested;
        if (t.resourceAmount <= 0) {
          t.terrain = 'moor';
          col.currentJob = { type: 'idle', targetX: col.x, targetY: col.y, label: 'Vein Depleted' };
        }
      } else {
        col.currentJob = { type: 'idle', targetX: col.x, targetY: col.y, label: 'Idle' };
      }
    } else if (job.type === 'forage' && distToTarget <= 1) {
      resources.rations += 3;
      if (Math.random() < 0.45) resources.herbs += 1;
      col.currentJob = { type: 'idle', targetX: col.x, targetY: col.y, label: 'Foraged' };
    } else if (job.type === 'heal' && distToTarget <= 1) {
      if (resources.herbs > 0) {
        resources.herbs -= 1;
      }
      col.currentJob = { type: 'idle', targetX: col.x, targetY: col.y, label: 'Wounds Bound' };
    } else {
      // Passive hearth healing when idle
      if (hasHearth && col.hp < col.maxHp) {
        col.hp = Math.min(col.maxHp, col.hp + 1);
      }
    }

    return col;
  });

  // Apply healing from any colonist who just bound wounds
  const healerFinished = colonists.some((c) => c.currentJob.label === 'Wounds Bound');
  if (healerFinished) {
    for (const c of colonists) {
      if (c.hp < c.maxHp) {
        c.hp = Math.min(c.maxHp, c.hp + 8);
        if (c.isDowned && c.hp > 0) c.isDowned = false;
      }
    }
  }

  return {
    ...state,
    day,
    hour,
    timePhase,
    tiles,
    buildings,
    resources,
    inspiration,
    colonists,
    logs,
    ticksElapsed: state.ticksElapsed + 1,
  };
}
