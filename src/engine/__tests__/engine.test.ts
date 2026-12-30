// @ts-nocheck
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  abilityModifier,
  rollD20Check,
  rollDiceExpression,
} from '../dice';
import { createInitialGameState } from '../mapGen';
import {
  placeBuildingBlueprint,
  stepColonyTick,
} from '../colonySim';
import {
  advanceCombatTurn,
  executeCombatAbility,
  getActiveCombatant,
  moveActiveColonist,
  startCombatEncounter,
} from '../combatSim';
import {
  confirmDiceRoll,
  rerollWithInspiration,
  selectNarrativeChoice,
  triggerStorytellerEvent,
} from '../events';
import { findPath } from '../pathfinding';

test('d20 dice mechanics: ability modifiers, advantage, crit, and damage expressions', () => {
  assert.equal(abilityModifier(10), 0);
  assert.equal(abilityModifier(16), 3);
  assert.equal(abilityModifier(8), -1);

  // Deterministic RNG returning 0.99 -> rolls 20 (Nat 20)
  const nat20 = rollD20Check({
    title: 'Test Check',
    subtitle: 'DC 25',
    dc: 25,
    modifier: 1,
    modifierLabel: 'STR +1',
    rng: () => 0.99,
  });
  assert.equal(nat20.isNat20, true);
  assert.equal(nat20.success, true);

  // Advantage picks higher of two rolls
  let calls = 0;
  const adv = rollD20Check({
    title: 'Advantage Test',
    subtitle: 'DC 15',
    dc: 15,
    modifier: 2,
    modifierLabel: 'DEX +2',
    advantageState: 'advantage',
    rng: () => {
      calls++;
      return calls === 1 ? 0.1 : 0.85; // 3 vs 18
    },
  });
  assert.equal(adv.d20Rolls.length, 2);
  assert.equal(adv.chosenRoll, 18);
  assert.equal(adv.total, 20);
  assert.equal(adv.success, true);

  const critDmg = rollDiceExpression('1d8+2', { crit: true, rng: () => 0.5 });
  assert.equal(critDmg.total, 12); // two d8s rolling 5 each + 2
});

test('map generation, blueprint placement, and autonomous RimWorld colony simulation', () => {
  let state = createInitialGameState('Test Haven', 'Tactician', 4242);
  assert.equal(state.colonists.length, 4);
  assert.equal(Object.keys(state.buildings).length, 2); // Hearth + starter Bunk

  // Find an empty buildable tile near center
  const targetX = 9;
  const targetY = 8;
  state.tiles[targetY][targetX].terrain = 'soil';
  state.tiles[targetY][targetX].buildingId = null;

  const placed = placeBuildingBlueprint(state, 'wall', targetX, targetY);
  assert.equal(placed.ok, true);
  state = placed.state;
  const wallId = state.tiles[targetY][targetX].buildingId!;
  assert.ok(wallId);
  assert.equal(state.buildings[wallId].isComplete, false);

  // Simulate ticks until colonists construct the wall
  for (let i = 0; i < 40; i++) {
    state = stepColonyTick(state);
  }
  assert.equal(state.buildings[wallId].isComplete, true);
  assert.ok(state.ticksElapsed === 40);
});

test('A* pathfinding routes around impassable walls', () => {
  const state = createInitialGameState('Path Haven', 'Tactician', 1234);
  // Clear a 5x5 patch and place a wall at (4,4)
  for (let y = 2; y <= 6; y++) {
    for (let x = 2; x <= 6; x++) {
      state.tiles[y][x].terrain = 'soil';
      state.tiles[y][x].buildingId = null;
    }
  }
  const wallId = 'test_wall';
  state.buildings[wallId] = {
    id: wallId,
    type: 'wall',
    x: 4,
    y: 4,
    hp: 45,
    maxHp: 45,
    progress: 12,
    workRequired: 12,
    isComplete: true,
  };
  state.tiles[4][4].buildingId = wallId;

  const path = findPath(state.tiles, state.buildings, { x: 3, y: 4 }, { x: 5, y: 4 });
  assert.ok(path.length >= 4);
  assert.equal(path.some((p) => p.x === 4 && p.y === 4), false);
});

test('BG3 tactical combat: initiative, movement, attack rolls, and victory resolution', () => {
  let state = createInitialGameState('Combat Haven', 'Tactician', 999);
  state = startCombatEncounter(state, 'Test Ambush', ['hollow_stalker'], () => 0.6);
  assert.equal(state.combat.active, true);
  assert.equal(state.enemies.length, 1);

  // Ensure a colonist turn is active
  let active = getActiveCombatant(state);
  let guard = 0;
  while (active?.participant.isEnemy && guard < 10) {
    state = advanceCombatTurn(state, () => 0.5);
    active = getActiveCombatant(state);
    guard++;
  }
  assert.ok(active && !active.participant.isEnemy && active.colonist);

  // Move colonist to a reachable tile
  if (state.combat.reachableTiles.length > 0) {
    const dest = state.combat.reachableTiles[0];
    const moved = moveActiveColonist(state, dest.x, dest.y);
    const updatedCol = moved.colonists.find((c) => c.id === active!.colonist!.id)!;
    assert.equal(updatedCol.x, dest.x);
    assert.equal(updatedCol.y, dest.y);
    state = moved;
  }

  // Place enemy adjacent and strike with guaranteed Nat 20
  const actor = getActiveCombatant(state)!.colonist!;
  state.enemies[0].x = actor.x + 1;
  state.enemies[0].y = actor.y;
  state.enemies[0].hp = 5;

  const res = executeCombatAbility(state, actor.abilities[0], actor.x + 1, actor.y, () => 0.99);
  assert.equal(res.error, undefined);
  assert.ok(res.roll?.isNat20);
  // Enemy had 5 HP, so lethal hit ends combat with victory
  assert.equal(res.state.combat.active, false);
  assert.ok(res.state.resources.gold > state.resources.gold);
});

test('BG3 narrative events with skill checks and Inspiration reroll', () => {
  let state = createInitialGameState('Story Haven', 'Tactician', 555);
  state = triggerStorytellerEvent(state, () => 0.01); // First event: Weeping Peddler
  assert.ok(state.activeEvent);

  const skillChoice = state.activeEvent!.choices.find((c) => c.skillCheck);
  assert.ok(skillChoice);

  // Force a Nat 1 fail
  state = selectNarrativeChoice(state, skillChoice!.id, () => 0.01);
  assert.ok(state.pendingDiceRoll);
  assert.equal(state.pendingDiceRoll!.success, false);
  assert.equal(state.pendingDiceRoll!.canUseInspiration, true);

  // Spend Inspiration to reroll a Nat 20!
  const prevInsp = state.inspiration;
  state = rerollWithInspiration(state, () => 0.99);
  assert.equal(state.inspiration, prevInsp - 1);
  assert.equal(state.pendingDiceRoll!.success, true);

  // Confirm roll to apply narrative outcome
  state = confirmDiceRoll(state);
  assert.equal(state.pendingDiceRoll, null);
  assert.ok(state.activeEvent?.resolvedOutcome);
});
