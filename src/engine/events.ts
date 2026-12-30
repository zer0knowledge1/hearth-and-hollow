import {
  DiceRollResult,
  GameState,
  NarrativeEvent,
} from './types';
import { getBestColonistForSkill, getSkillModifier, rollD20Check } from './dice';
import { appendLog, canAfford, spendResources } from './colonySim';
import { createRecruitColonist } from './characters';
import { startCombatEncounter } from './combatSim';

const EVENT_TEMPLATES: NarrativeEvent[] = [
  {
    id: 'evt_weeping_merchant',
    title: 'The Weeping Peddler',
    speaker: 'Old Morwen',
    speakerIcon: '🧳',
    body: 'A lantern-lit cart rattles out of the fog. Old Morwen clutches a rusted lockbox, weeping soot. "My guards fled the Hollow. Spare rations, or strike a bargain before the Blood Moon rises?"',
    choices: [
      {
        id: 'persuade',
        label: 'Bargain for her Iron & Herbs',
        skillCheck: { skill: 'Persuasion', dc: 12 },
        description: 'Convince Morwen that your palisades are worth a steep discount.',
      },
      {
        id: 'intimidate',
        label: 'Demand a Toll for Safe Passage',
        skillCheck: { skill: 'Intimidation', dc: 13 },
        description: 'Use Kael’s grim reputation to claim her supplies without paying.',
      },
      {
        id: 'trade',
        label: 'Fair Trade (15 Gold → +12 Iron, +6 Herbs)',
        cost: { gold: 15 },
        description: 'Honest coin for frontier iron and poultices.',
      },
      {
        id: 'dismiss',
        label: 'Send her down the road',
        description: 'Keep your gates shut and conserve supplies.',
      },
    ],
  },
  {
    id: 'evt_wounded_deserter',
    title: 'Blood at the Gate',
    speaker: 'Wounded Deserter',
    speakerIcon: '🩹',
    body: 'A bloodied frontier scout collapses beside your perimeter. Arrows fletched with black crow-feathers jut from their shoulder. "Please... the Bone Wardens are hunting me. Patch me up and my blade is yours."',
    choices: [
      {
        id: 'heal_recruit',
        label: 'Bind their wounds & recruit them',
        skillCheck: { skill: 'Medicine', dc: 12 },
        description: 'Stabilize the scout to gain a permanent new colonist!',
      },
      {
        id: 'insight',
        label: 'Check if it is a trap',
        skillCheck: { skill: 'Insight', dc: 11 },
        description: 'Read their eyes for cultist deception and glean tactical intel.',
      },
      {
        id: 'turn_away',
        label: 'Refuse entry',
        description: 'Too many mouths to feed. Leave them to the moor.',
      },
    ],
  },
  {
    id: 'evt_blood_envoy',
    title: 'Envoy of the Blood Moon',
    speaker: 'Acolyte Vane',
    speakerIcon: '🩸',
    body: 'Three hooded cultists halt just beyond torchlight. Their leader raises a chaliced skull. "Tithe 20 Gold to the Red Eclipse, exiles, or your hearthfire will be drowned in ash."',
    choices: [
      {
        id: 'arcana',
        label: 'Disrupt their blood-ward sigil',
        skillCheck: { skill: 'Arcana', dc: 13 },
        description: 'Unravel their ritual magic to shatter their nerve.',
      },
      {
        id: 'deception',
        label: 'Bluff about a garrison inside',
        skillCheck: { skill: 'Deception', dc: 13 },
        description: 'Convince them an armed company waits behind your walls.',
      },
      {
        id: 'tribute',
        label: 'Pay Tribute (20 Gold)',
        cost: { gold: 20 },
        description: 'Buy peace for another night.',
      },
      {
        id: 'fight',
        label: 'Draw Steel! (Enter Tactical Combat)',
        description: 'Meet the Blood Cultists on the field of battle.',
      },
    ],
  },
  {
    id: 'evt_whispering_obelisk',
    title: 'The Whispering Obelisk',
    speaker: 'Ancient Monolith',
    speakerIcon: '🗿',
    body: 'While clearing brush, your exiles uncover a black rune-carved spire humming with forgotten voices. The runes pulse in rhythm with your heartbeats.',
    choices: [
      {
        id: 'religion',
        label: 'Perform a Ward of Silence',
        skillCheck: { skill: 'Religion', dc: 13 },
        description: 'Sanctify the stone to earn Inspiration and calm colonist minds.',
      },
      {
        id: 'investigation',
        label: 'Pry open the hidden reliquary',
        skillCheck: { skill: 'Investigation', dc: 12 },
        description: 'Search the base for ancient gold and forged iron.',
      },
      {
        id: 'leave',
        label: 'Bury it in ash and walk away',
        description: 'Some relics are better left sleeping.',
      },
    ],
  },
  {
    id: 'evt_campfire_quarrel',
    title: 'Embers of Dissent',
    speaker: 'Campfire Council',
    speakerIcon: '🔥',
    body: 'Tempers flare around the Hearthfire as rations thin and shadows lengthen. Two exiles argue fiercely over whether to fortify deeper or raid the ruins at dawn.',
    choices: [
      {
        id: 'rally',
        label: 'Deliver a rallying oath',
        skillCheck: { skill: 'Persuasion', dc: 11 },
        description: 'Unite the camp for a major Mood boost and +1 Inspiration.',
      },
      {
        id: 'feast',
        label: 'Double Rations Tonight (8 Rations)',
        cost: { rations: 8 },
        description: 'Warm bellies silence bitter tongues (+18 Mood to all).',
      },
      {
        id: 'ignore',
        label: 'Let them vent',
        description: 'Save supplies, though morale may dip.',
      },
    ],
  },
];

export function triggerStorytellerEvent(
  state: GameState,
  rng: () => number = Math.random
): GameState {
  if (state.combat.active || state.activeEvent || state.isGameOver) return state;

  // 30% chance of an immediate raid after day 1
  if (state.day >= 2 && rng() < 0.32) {
    return startCombatEncounter(state, 'Hollow Border Raid', undefined, rng);
  }

  const template = EVENT_TEMPLATES[Math.floor(rng() * EVENT_TEMPLATES.length)];
  const event: NarrativeEvent = {
    ...template,
    choices: template.choices.map((c) => ({ ...c })),
  };

  return {
    ...state,
    activeEvent: event,
    logs: appendLog(state.logs, state.day, `Story Event: ${event.title}`, 'info'),
  };
}

function applyChoiceOutcome(
  state: GameState,
  event: NarrativeEvent,
  choiceId: string,
  roll?: DiceRollResult
): GameState {
  const succeeded = roll ? roll.success : true;
  let resources = { ...state.resources };
  let inspiration = state.inspiration;
  let colonists = [...state.colonists];
  let logs = state.logs;
  const effects: string[] = [];
  let outcomeTitle = succeeded ? 'Success' : 'Failure';
  let outcomeText = '';
  let triggerCombat: { title: string; enemies: ('blood_cultist' | 'raider_brigand' | 'hollow_stalker')[] } | null = null;

  if (event.id === 'evt_weeping_merchant') {
    if (choiceId === 'persuade') {
      if (succeeded) {
        resources.iron += 12;
        resources.herbs += 6;
        effects.push('+12 Iron', '+6 Herbs', '+5 Mood');
        colonists = colonists.map((c) => ({ ...c, mood: Math.min(100, c.mood + 5) }));
        outcomeText = 'Morwen smiles through her tears and unloads crates of frontier iron and dried sage.';
      } else {
        outcomeText = 'Morwen clutches her reins tighter and hurries into the fog without trading.';
        effects.push('No supplies gained');
      }
    } else if (choiceId === 'intimidate') {
      if (succeeded) {
        resources.gold += 25;
        resources.rations += 10;
        effects.push('+25 Gold', '+10 Rations', '-6 Mood (guilt)');
        colonists = colonists.map((c) => ({ ...c, mood: Math.max(0, c.mood - 6) }));
        outcomeText = 'She drops a heavy pouch and a sack of salted meat before fleeing into the dark.';
      } else {
        outcomeText = 'Her hidden crossbowmen loose a warning volley and vanish! Your camp is rattled.';
        colonists = colonists.map((c) => ({ ...c, mood: Math.max(0, c.mood - 8) }));
        effects.push('-8 Mood');
      }
    } else if (choiceId === 'trade') {
      resources = spendResources(resources, { gold: 15 });
      resources.iron += 12;
      resources.herbs += 6;
      effects.push('-15 Gold', '+12 Iron', '+6 Herbs');
      outcomeText = 'Coin changes hands cleanly. Morwen blesses your Hearthfire before departing.';
    } else {
      outcomeText = 'The gates stay barred. Her lantern fades into the moor.';
      effects.push('Camp stays hidden');
    }
  } else if (event.id === 'evt_wounded_deserter') {
    if (choiceId === 'heal_recruit') {
      if (succeeded && colonists.length < 6) {
        const hearth = Object.values(state.buildings).find((b) => b.type === 'hearth');
        const sx = (hearth?.x ?? 8) + 1;
        const sy = (hearth?.y ?? 8) + 1;
        const recruit = createRecruitColonist(sx, sy, colonists.length);
        colonists = [...colonists, recruit];
        inspiration = Math.min(4, inspiration + 1);
        effects.push(`Recruited ${recruit.name} (${recruit.charClass})`, '+1 Inspiration');
        outcomeText = `You extract the blackened shaft and bind the wound. ${recruit.name} swears an oath to ${state.colonyName}!`;
      } else if (succeeded) {
        resources.gold += 20;
        resources.iron += 8;
        effects.push('+20 Gold', '+8 Iron');
        outcomeText = 'Your camp is full, so the grateful scout leaves their spare iron and coin before heading south.';
      } else {
        resources.herbs = Math.max(0, resources.herbs - 2);
        effects.push('-2 Herbs', '-5 Mood');
        colonists = colonists.map((c) => ({ ...c, mood: Math.max(0, c.mood - 5) }));
        outcomeText = 'The black venom proves too swift. You bury them beyond the palisade in grim silence.';
      }
    } else if (choiceId === 'insight') {
      if (succeeded) {
        inspiration = Math.min(4, inspiration + 1);
        resources.gold += 14;
        effects.push('+1 Inspiration', '+14 Gold');
        outcomeText = 'They are genuine—and their map reveals a hidden Bone Warden cache nearby.';
      } else {
        outcomeText = 'Suspicion clouds your judgment. The scout limps away before you decide.';
        effects.push('Opportunity missed');
      }
    } else {
      outcomeText = 'You bar the gate. By dawn, only crows remain outside.';
      colonists = colonists.map((c) => ({ ...c, mood: Math.max(0, c.mood - 5) }));
      effects.push('-5 Mood');
    }
  } else if (event.id === 'evt_blood_envoy') {
    if (choiceId === 'arcana' || choiceId === 'deception') {
      if (succeeded) {
        inspiration = Math.min(4, inspiration + 1);
        resources.gold += 18;
        effects.push('+1 Inspiration', '+18 Gold', 'Cultists retreat!');
        outcomeText = 'Acolyte Vane recoils in dread, dropping a gilded censer as the cultists melt into the fog.';
      } else {
        outcomeText = 'Vane laughs coldly. "Your bluff fails, exiles. Take their heads!"';
        effects.push('Tactical Combat!');
        triggerCombat = {
          title: 'Blood-Moon Ambush',
          enemies: ['blood_cultist', 'raider_brigand'],
        };
      }
    } else if (choiceId === 'tribute') {
      resources = spendResources(resources, { gold: 20 });
      effects.push('-20 Gold', 'Raid averted');
      outcomeText = 'The cultists pocket your gold and vanish beneath the crimson clouds.';
    } else {
      triggerCombat = {
        title: 'Blood-Moon Envoy Battle',
        enemies: ['blood_cultist', 'blood_cultist', 'hollow_stalker'],
      };
      outcomeText = 'Steel rings out! Initiative is rolled!';
    }
  } else if (event.id === 'evt_whispering_obelisk') {
    if (choiceId === 'religion') {
      if (succeeded) {
        inspiration = Math.min(4, inspiration + 1);
        colonists = colonists.map((c) => ({ ...c, mood: Math.min(100, c.mood + 14) }));
        effects.push('+1 Inspiration', '+14 Mood to all');
        outcomeText = 'Golden runes replace the crimson script. A serene warmth settles over the haven.';
      } else {
        colonists = colonists.map((c) => ({ ...c, mood: Math.max(0, c.mood - 10) }));
        effects.push('-10 Mood');
        outcomeText = 'The whispers surge louder before dying out, leaving every exile shaken.';
      }
    } else if (choiceId === 'investigation') {
      if (succeeded) {
        resources.gold += 28;
        resources.iron += 10;
        effects.push('+28 Gold', '+10 Iron');
        outcomeText = 'A concealed compartment clicks open, revealing ancient coins and meteoric iron!';
      } else {
        effects.push('Trigger trap: -4 HP to party');
        colonists = colonists.map((c) => ({ ...c, hp: Math.max(1, c.hp - 4) }));
        outcomeText = 'A necrotic ward snaps shut, searing hands before the stone goes dark.';
      }
    } else {
      outcomeText = 'You shovel ash over the monolith. Better safe than cursed.';
      effects.push('No effect');
    }
  } else if (event.id === 'evt_campfire_quarrel') {
    if (choiceId === 'rally') {
      if (succeeded) {
        inspiration = Math.min(4, inspiration + 1);
        colonists = colonists.map((c) => ({ ...c, mood: Math.min(100, c.mood + 15) }));
        effects.push('+1 Inspiration', '+15 Mood to all');
        outcomeText = 'Your words cut through the gloom. Hands clasp over the Hearthfire in renewed resolve.';
      } else {
        colonists = colonists.map((c) => ({ ...c, mood: Math.max(0, c.mood - 6) }));
        effects.push('-6 Mood');
        outcomeText = 'The speech rings hollow. Exiles return to their bunks muttering.';
      }
    } else if (choiceId === 'feast') {
      resources = spendResources(resources, { rations: 8 });
      colonists = colonists.map((c) => ({
        ...c,
        hunger: Math.min(100, c.hunger + 30),
        mood: Math.min(100, c.mood + 18),
      }));
      effects.push('-8 Rations', '+30 Hunger', '+18 Mood');
      outcomeText = 'Hot stew and stories turn bitterness into laughter beneath the stars.';
    } else {
      colonists = colonists.map((c) => ({ ...c, mood: Math.max(0, c.mood - 8) }));
      effects.push('-8 Mood');
      outcomeText = 'The argument dies down, leaving a frosty silence over the camp.';
    }
  }

  logs = appendLog(
    logs,
    state.day,
    `${event.title}: ${effects.join(', ') || outcomeTitle}`,
    succeeded ? 'good' : 'warn'
  );

  if (triggerCombat) {
    return startCombatEncounter(
      { ...state, resources, inspiration, colonists, logs, activeEvent: null },
      triggerCombat.title,
      triggerCombat.enemies
    );
  }

  return {
    ...state,
    resources,
    inspiration,
    colonists,
    logs,
    activeEvent: {
      ...event,
      resolvedOutcome: {
        title: outcomeTitle,
        text: outcomeText,
        roll,
        effectsSummary: effects,
      },
      pendingRollContext: undefined,
    },
  };
}

export function selectNarrativeChoice(
  state: GameState,
  choiceId: string,
  rng: () => number = Math.random
): GameState {
  const event = state.activeEvent;
  if (!event || event.resolvedOutcome) return state;

  const choice = event.choices.find((c) => c.id === choiceId);
  if (!choice) return state;

  if (choice.cost && !canAfford(state.resources, choice.cost)) {
    return state;
  }

  if (choice.skillCheck) {
    const best = getBestColonistForSkill(state.colonists, choice.skillCheck.skill);
    if (!best) return state;

    const roll = rollD20Check({
      title: `${best.colonist.name} • ${choice.skillCheck.skill}`,
      subtitle: `${event.title} (DC ${choice.skillCheck.dc})`,
      dc: choice.skillCheck.dc,
      modifier: best.modifier,
      modifierLabel: best.label,
      canUseInspiration: state.inspiration > 0,
      rng,
    });

    return {
      ...state,
      pendingDiceRoll: roll,
      activeEvent: {
        ...event,
        pendingRollContext: {
          choiceId,
          colonistId: best.colonist.id,
          skill: choice.skillCheck.skill,
          dc: choice.skillCheck.dc,
        },
      },
    };
  }

  return applyChoiceOutcome(state, event, choiceId);
}

export function rerollWithInspiration(
  state: GameState,
  rng: () => number = Math.random
): GameState {
  const ctx = state.activeEvent?.pendingRollContext;
  if (!ctx || state.inspiration <= 0) return state;

  const col = state.colonists.find((c) => c.id === ctx.colonistId);
  if (!col) return state;
  const modInfo = getSkillModifier(col, ctx.skill);

  const nextInspiration = state.inspiration - 1;
  const roll = rollD20Check({
    title: `${col.name} • ${ctx.skill} (Inspired!)`,
    subtitle: `${state.activeEvent!.title} (DC ${ctx.dc})`,
    dc: ctx.dc,
    modifier: modInfo.total,
    modifierLabel: modInfo.label,
    canUseInspiration: nextInspiration > 0,
    rng,
  });

  return {
    ...state,
    inspiration: nextInspiration,
    pendingDiceRoll: roll,
    logs: appendLog(state.logs, state.day, `Spent 1 Inspiration to reroll ${ctx.skill}!`, 'roll'),
  };
}

export function confirmDiceRoll(state: GameState): GameState {
  const roll = state.pendingDiceRoll;
  if (!roll) return state;

  const ctx = state.activeEvent?.pendingRollContext;
  if (state.activeEvent && ctx) {
    return applyChoiceOutcome(
      { ...state, pendingDiceRoll: null },
      state.activeEvent,
      ctx.choiceId,
      roll
    );
  }

  return { ...state, pendingDiceRoll: null };
}

export function dismissNarrativeEvent(state: GameState): GameState {
  return {
    ...state,
    activeEvent: null,
    pendingDiceRoll: null,
  };
}
