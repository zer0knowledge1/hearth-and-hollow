import { Building, Difficulty, GameState, TerrainType, Tile } from './types';
import { BUILDING_DEFS } from './buildings';
import { createStarterColonists } from './characters';

export const MAP_WIDTH = 16;
export const MAP_HEIGHT = 16;

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateWorldMap(seed: number): {
  tiles: Tile[][];
  buildings: Record<string, Building>;
  centerX: number;
  centerY: number;
} {
  const rng = mulberry32(seed);
  const centerX = Math.floor(MAP_WIDTH / 2);
  const centerY = Math.floor(MAP_HEIGHT / 2);

  const tiles: Tile[][] = [];
  for (let y = 0; y < MAP_HEIGHT; y++) {
    const row: Tile[] = [];
    for (let x = 0; x < MAP_WIDTH; x++) {
      const dist = Math.hypot(x - centerX, y - centerY);
      let terrain: TerrainType = 'moor';
      let resourceAmount = 0;

      if (dist <= 2.4) {
        terrain = dist <= 1.5 ? 'soil' : 'moor';
      } else {
        const roll = rng();
        if (roll < 0.24) {
          terrain = 'forest';
          resourceAmount = 18;
        } else if (roll < 0.34) {
          terrain = 'iron_vein';
          resourceAmount = 16;
        } else if (roll < 0.43) {
          terrain = 'stone';
          resourceAmount = 20;
        } else if (roll < 0.51) {
          terrain = 'marsh';
        } else if (roll < 0.57 && dist > 3.5) {
          terrain = 'ruin';
          resourceAmount = 14;
        } else if (roll < 0.62 && dist > 4.5) {
          terrain = 'water';
        } else if (roll < 0.74) {
          terrain = 'soil';
        } else {
          terrain = 'moor';
        }
      }

      row.push({
        x,
        y,
        terrain,
        resourceAmount,
        burningTurns: 0,
        buildingId: null,
      });
    }
    tiles.push(row);
  }

  // Place starter Hearthfire in the center
  const hearthDef = BUILDING_DEFS.hearth;
  const hearthId = 'bld_hearth_0';
  const buildings: Record<string, Building> = {
    [hearthId]: {
      id: hearthId,
      type: 'hearth',
      x: centerX,
      y: centerY,
      hp: hearthDef.maxHp,
      maxHp: hearthDef.maxHp,
      progress: hearthDef.workRequired,
      workRequired: hearthDef.workRequired,
      isComplete: true,
    },
  };
  tiles[centerY][centerX].buildingId = hearthId;

  // Place one starter Camp Bunk nearby
  const bunkDef = BUILDING_DEFS.bunk;
  const bunkId = 'bld_bunk_0';
  const bunkX = centerX - 1;
  const bunkY = centerY - 1;
  buildings[bunkId] = {
    id: bunkId,
    type: 'bunk',
    x: bunkX,
    y: bunkY,
    hp: bunkDef.maxHp,
    maxHp: bunkDef.maxHp,
    progress: bunkDef.workRequired,
    workRequired: bunkDef.workRequired,
    isComplete: true,
  };
  tiles[bunkY][bunkX].buildingId = bunkId;
  tiles[bunkY][bunkX].terrain = 'soil';

  return { tiles, buildings, centerX, centerY };
}

export function createInitialGameState(
  colonyName = 'Ashfall Haven',
  difficulty: Difficulty = 'Tactician',
  seed = Math.floor(Date.now() % 100000)
): GameState {
  const { tiles, buildings, centerX, centerY } = generateWorldMap(seed);
  const colonists = createStarterColonists(centerX, centerY);

  const resourceScale = difficulty === 'Storyteller' ? 1.35 : difficulty === 'Honour' ? 0.8 : 1;

  return {
    version: 1,
    seed,
    colonyName,
    difficulty,
    day: 1,
    hour: 7,
    timePhase: 'Dawn',
    speed: 1,
    mapWidth: MAP_WIDTH,
    mapHeight: MAP_HEIGHT,
    tiles,
    buildings,
    resources: {
      timber: Math.round(35 * resourceScale),
      stone: Math.round(24 * resourceScale),
      iron: Math.round(12 * resourceScale),
      rations: Math.round(28 * resourceScale),
      herbs: Math.round(8 * resourceScale),
      gold: Math.round(30 * resourceScale),
    },
    inspiration: 2,
    colonists,
    enemies: [],
    selectedColonistId: colonists[0].id,
    buildPlacementType: null,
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
    activeEvent: null,
    pendingDiceRoll: null,
    logs: [
      {
        id: 'log_init_1',
        day: 1,
        text: `The Hearthfire catches in ${colonyName}. Four exiles swear to outlive the Hollow.`,
        tone: 'good',
      },
      {
        id: 'log_init_2',
        day: 1,
        text: 'Tip: Tap Build to fortify walls, watchtowers, and gardens before Blood Moon falls.',
        tone: 'info',
      },
    ],
    nextEventTick: 18,
    ticksElapsed: 0,
    isGameOver: false,
    gameOverReason: null,
  };
}
