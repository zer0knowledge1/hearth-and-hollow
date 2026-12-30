import { Building, Tile } from './types';
import { BUILDING_DEFS } from './buildings';

export interface GridPoint {
  x: number;
  y: number;
}

const CARDINAL_DIRS: GridPoint[] = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];

export function manhattanDist(ax: number, ay: number, bx: number, by: number): number {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

export function chebyshevDist(ax: number, ay: number, bx: number, by: number): number {
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
}

export function tileMovementCost(
  tile: Tile,
  buildings: Record<string, Building>,
  allowDoorPass = true
): number {
  if (tile.terrain === 'water') return Infinity;

  if (tile.buildingId) {
    const b = buildings[tile.buildingId];
    if (b && b.isComplete) {
      const def = BUILDING_DEFS[b.type];
      if (def.blocksMovement) {
        if (b.type === 'gate' && allowDoorPass) return 1;
        return Infinity;
      }
    }
  }

  if (tile.terrain === 'marsh') return 2;
  if (tile.burningTurns > 0) return 2;
  return 1;
}

export function isTileWalkable(
  tiles: Tile[][],
  buildings: Record<string, Building>,
  x: number,
  y: number,
  occupiedSet?: Set<string>
): boolean {
  if (y < 0 || y >= tiles.length || x < 0 || x >= tiles[0].length) return false;
  if (occupiedSet && occupiedSet.has(`${x},${y}`)) return false;
  return Number.isFinite(tileMovementCost(tiles[y][x], buildings));
}

/**
 * A* pathfinder returning an array of steps excluding the start tile.
 */
export function findPath(
  tiles: Tile[][],
  buildings: Record<string, Building>,
  start: GridPoint,
  goal: GridPoint,
  options?: {
    stopAdjacent?: boolean;
    occupiedSet?: Set<string>;
    maxNodes?: number;
  }
): GridPoint[] {
  const height = tiles.length;
  const width = tiles[0].length;
  const stopAdjacent = options?.stopAdjacent ?? false;
  const occupiedSet = options?.occupiedSet;
  const maxNodes = options?.maxNodes ?? 500;

  if (start.x === goal.x && start.y === goal.y) return [];
  if (stopAdjacent && manhattanDist(start.x, start.y, goal.x, goal.y) === 1) return [];

  const key = (x: number, y: number) => `${x},${y}`;
  const open: Array<{ x: number; y: number; g: number; f: number }> = [
    { x: start.x, y: start.y, g: 0, f: manhattanDist(start.x, start.y, goal.x, goal.y) },
  ];
  const gScore = new Map<string, number>([[key(start.x, start.y), 0]]);
  const cameFrom = new Map<string, GridPoint>();
  const closed = new Set<string>();

  let visited = 0;

  while (open.length > 0 && visited < maxNodes) {
    // Pick lowest f
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[bestIdx].f) bestIdx = i;
    }
    const current = open.splice(bestIdx, 1)[0];
    const currKey = key(current.x, current.y);
    if (closed.has(currKey)) continue;
    closed.add(currKey);
    visited++;

    const reached = stopAdjacent
      ? manhattanDist(current.x, current.y, goal.x, goal.y) === 1
      : current.x === goal.x && current.y === goal.y;

    if (reached) {
      const path: GridPoint[] = [];
      let cur: GridPoint | undefined = { x: current.x, y: current.y };
      while (cur && !(cur.x === start.x && cur.y === start.y)) {
        path.push(cur);
        cur = cameFrom.get(key(cur.x, cur.y));
      }
      return path.reverse();
    }

    for (const dir of CARDINAL_DIRS) {
      const nx = current.x + dir.x;
      const ny = current.y + dir.y;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const nKey = key(nx, ny);
      if (closed.has(nKey)) continue;

      const isGoalTile = nx === goal.x && ny === goal.y;
      if (occupiedSet && occupiedSet.has(nKey) && !isGoalTile) continue;

      const cost = tileMovementCost(tiles[ny][nx], buildings);
      if (!Number.isFinite(cost)) {
        if (!(stopAdjacent && isGoalTile)) continue;
      }

      const tentativeG = current.g + (Number.isFinite(cost) ? cost : 1);
      const prevG = gScore.get(nKey);
      if (prevG === undefined || tentativeG < prevG) {
        cameFrom.set(nKey, { x: current.x, y: current.y });
        gScore.set(nKey, tentativeG);
        open.push({
          x: nx,
          y: ny,
          g: tentativeG,
          f: tentativeG + manhattanDist(nx, ny, goal.x, goal.y),
        });
      }
    }
  }

  return [];
}

/**
 * Dijkstra flood-fill for BG3 tactical movement range (respecting difficult terrain).
 */
export function computeReachableTiles(
  tiles: Tile[][],
  buildings: Record<string, Building>,
  start: GridPoint,
  maxMovement: number,
  occupiedSet: Set<string>
): Array<GridPoint & { cost: number }> {
  const height = tiles.length;
  const width = tiles[0].length;
  const key = (x: number, y: number) => `${x},${y}`;

  const dist = new Map<string, number>([[key(start.x, start.y), 0]]);
  const queue: Array<{ x: number; y: number; cost: number }> = [
    { x: start.x, y: start.y, cost: 0 },
  ];
  const results: Array<GridPoint & { cost: number }> = [];

  while (queue.length > 0) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift()!;
    const curKey = key(cur.x, cur.y);
    if (cur.cost > (dist.get(curKey) ?? Infinity)) continue;

    if (!(cur.x === start.x && cur.y === start.y)) {
      results.push(cur);
    }

    for (const dir of CARDINAL_DIRS) {
      const nx = cur.x + dir.x;
      const ny = cur.y + dir.y;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const nKey = key(nx, ny);
      if (occupiedSet.has(nKey)) continue;

      const stepCost = tileMovementCost(tiles[ny][nx], buildings);
      if (!Number.isFinite(stepCost)) continue;
      const nextCost = cur.cost + stepCost;
      if (nextCost > maxMovement) continue;

      if (nextCost < (dist.get(nKey) ?? Infinity)) {
        dist.set(nKey, nextCost);
        queue.push({ x: nx, y: ny, cost: nextCost });
      }
    }
  }

  return results;
}

/**
 * Checks whether a defender standing at (x, y) is adjacent to cover (walls, ruins, watchtowers).
 */
export function hasCoverBonus(
  tiles: Tile[][],
  buildings: Record<string, Building>,
  x: number,
  y: number
): boolean {
  for (const dir of CARDINAL_DIRS) {
    const nx = x + dir.x;
    const ny = y + dir.y;
    if (ny < 0 || ny >= tiles.length || nx < 0 || nx >= tiles[0].length) continue;
    const tile = tiles[ny][nx];
    if (tile.terrain === 'ruin') return true;
    if (tile.buildingId) {
      const b = buildings[tile.buildingId];
      if (b && b.isComplete && BUILDING_DEFS[b.type].providesCover) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Checks whether an attacker standing at (x, y) has High Ground (+2 attack bonus).
 */
export function hasHighGround(
  tiles: Tile[][],
  buildings: Record<string, Building>,
  x: number,
  y: number
): boolean {
  const tile = tiles[y]?.[x];
  if (!tile) return false;
  if (tile.terrain === 'ruin') return true;
  if (tile.buildingId) {
    const b = buildings[tile.buildingId];
    if (b && b.isComplete && BUILDING_DEFS[b.type].highGround) return true;
  }
  return false;
}
