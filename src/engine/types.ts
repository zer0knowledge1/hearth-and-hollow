export type TerrainType =
  | 'moor'
  | 'soil'
  | 'stone'
  | 'marsh'
  | 'water'
  | 'forest'
  | 'iron_vein'
  | 'ruin';

export type ResourceKey =
  | 'timber'
  | 'stone'
  | 'iron'
  | 'rations'
  | 'herbs'
  | 'gold';

export type ResourceMap = Record<ResourceKey, number>;

export type BuildingType =
  | 'hearth'
  | 'wall'
  | 'gate'
  | 'bunk'
  | 'garden'
  | 'forge'
  | 'watchtower'
  | 'shrine';

export interface BuildingDef {
  type: BuildingType;
  name: string;
  shortLabel: string;
  icon: string;
  description: string;
  cost: Partial<ResourceMap>;
  workRequired: number;
  blocksMovement: boolean;
  providesCover: boolean;
  highGround: boolean;
  maxHp: number;
  moodAura?: number;
}

export interface Building {
  id: string;
  type: BuildingType;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  progress: number; // 0..workRequired; complete when progress >= workRequired
  workRequired: number;
  isComplete: boolean;
}

export interface Tile {
  x: number;
  y: number;
  terrain: TerrainType;
  resourceAmount: number; // for forest (timber), iron_vein (iron), ruin (stone/gold)
  burningTurns: number; // environmental hazard from Pyromancer / fire
  buildingId: string | null;
}

export type AbilityScoreKey = 'STR' | 'DEX' | 'CON' | 'INT' | 'WIS' | 'CHA';
export type AbilityScores = Record<AbilityScoreKey, number>;

export type SkillKey =
  | 'Athletics'
  | 'Stealth'
  | 'Arcana'
  | 'Investigation'
  | 'Medicine'
  | 'Insight'
  | 'Religion'
  | 'Persuasion'
  | 'Intimidation'
  | 'Deception';

export const SKILL_ABILITY_MAP: Record<SkillKey, AbilityScoreKey> = {
  Athletics: 'STR',
  Stealth: 'DEX',
  Arcana: 'INT',
  Investigation: 'INT',
  Medicine: 'WIS',
  Insight: 'WIS',
  Religion: 'INT',
  Persuasion: 'CHA',
  Intimidation: 'CHA',
  Deception: 'CHA',
};

export type CharacterClass = 'Vanguard' | 'Shadowblade' | 'Pyromancer' | 'Grave Cleric';

export type TraitKey =
  | 'Oathbreaker'
  | 'Stoic'
  | 'Pyromaniac'
  | 'Arcane-Touched'
  | 'Bloodlust'
  | 'Compassionate'
  | 'Night-Owl';

export type WorkType = 'build' | 'chop' | 'mine' | 'forage' | 'heal' | 'craft';

export type ActionCost = 'action' | 'bonus';

export interface CombatAbility {
  id: string;
  name: string;
  icon: string;
  description: string;
  cost: ActionCost;
  range: number; // in grid tiles
  targetType: 'enemy' | 'ally' | 'self' | 'tile_aoe';
  aoeRadius?: number;
  abilityScore: AbilityScoreKey;
  damageDice?: string; // e.g., "1d8+3"
  healDice?: string; // e.g., "1d6+2"
  damageType?: 'slashing' | 'piercing' | 'fire' | 'radiant' | 'necrotic' | 'bludgeoning';
  appliesBurning?: boolean;
  grantsAdvantage?: boolean;
  shoveDistance?: number;
  cooldownMax: number;
}

export interface Colonist {
  id: string;
  name: string;
  title: string;
  charClass: CharacterClass;
  avatar: string;
  accentColor: string;
  level: number;
  xp: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  ac: number;
  speed: number; // tiles per combat turn
  stats: AbilityScores;
  proficientSkills: SkillKey[];
  traits: TraitKey[];
  // RimWorld needs (0..100, higher is better)
  hunger: number;
  rest: number;
  mood: number;
  mentalBreak: 'none' | 'despair' | 'berserk';
  // Colony AI
  workPriorities: Record<WorkType, boolean>;
  currentJob: {
    type: WorkType | 'idle' | 'rest' | 'eat';
    targetX: number;
    targetY: number;
    label: string;
  };
  path: Array<{ x: number; y: number }>;
  // Combat abilities & cooldowns
  abilities: CombatAbility[];
  cooldowns: Record<string, number>;
  isDowned: boolean;
}

export type EnemyArchetype = 'hollow_stalker' | 'raider_brigand' | 'blood_cultist' | 'bone_warden';

export interface Enemy {
  id: string;
  name: string;
  archetype: EnemyArchetype;
  icon: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  ac: number;
  speed: number;
  stats: AbilityScores;
  attackBonus: number;
  damageDice: string;
  range: number;
  xpReward: number;
  goldDrop: number;
  isAlive: boolean;
}

export interface DiceRollResult {
  id: string;
  title: string;
  subtitle: string;
  dc?: number;
  d20Rolls: number[]; // 1 roll normally, 2 for advantage/disadvantage
  chosenRoll: number;
  advantageState: 'normal' | 'advantage' | 'disadvantage';
  modifier: number;
  modifierLabel: string;
  total: number;
  isNat20: boolean;
  isNat1: boolean;
  success: boolean;
  canUseInspiration: boolean;
  damageTotal?: number;
  damageDetail?: string;
}

export interface CombatParticipant {
  id: string;
  isEnemy: boolean;
  initiative: number;
}

export interface CombatState {
  active: boolean;
  round: number;
  turnOrder: CombatParticipant[];
  currentTurnIndex: number;
  remainingMovement: number;
  actionUsed: boolean;
  bonusActionUsed: boolean;
  selectedAbilityId: string | null;
  reachableTiles: Array<{ x: number; y: number }>;
  combatLog: string[];
  encounterTitle: string;
}

export interface NarrativeChoice {
  id: string;
  label: string;
  skillCheck?: {
    skill: SkillKey;
    dc: number;
  };
  cost?: Partial<ResourceMap>;
  description: string;
}

export interface NarrativeEvent {
  id: string;
  title: string;
  speaker: string;
  speakerIcon: string;
  body: string;
  choices: NarrativeChoice[];
  resolvedOutcome?: {
    title: string;
    text: string;
    roll?: DiceRollResult;
    effectsSummary: string[];
  };
  pendingRollContext?: {
    choiceId: string;
    colonistId: string;
    skill: SkillKey;
    dc: number;
  };
}

export type GameSpeed = 0 | 1 | 2;
export type TimePhase = 'Dawn' | 'Day' | 'Dusk' | 'Blood Moon';
export type Difficulty = 'Storyteller' | 'Tactician' | 'Honour';

export interface LogEntry {
  id: string;
  day: number;
  text: string;
  tone: 'info' | 'good' | 'warn' | 'combat' | 'roll';
}

export interface GameState {
  version: number;
  seed: number;
  colonyName: string;
  difficulty: Difficulty;
  day: number;
  hour: number; // 0..23.99
  timePhase: TimePhase;
  speed: GameSpeed;
  mapWidth: number;
  mapHeight: number;
  tiles: Tile[][];
  buildings: Record<string, Building>;
  resources: ResourceMap;
  inspiration: number; // BG3 inspiration points (0..4)
  colonists: Colonist[];
  enemies: Enemy[];
  selectedColonistId: string | null;
  buildPlacementType: BuildingType | null;
  combat: CombatState;
  activeEvent: NarrativeEvent | null;
  pendingDiceRoll: DiceRollResult | null;
  logs: LogEntry[];
  nextEventTick: number;
  ticksElapsed: number;
  isGameOver: boolean;
  gameOverReason: string | null;
}
