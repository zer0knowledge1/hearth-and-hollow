import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  BuildingType,
  CombatAbility,
  GameState,
  WorkType,
} from '../engine/types';
import { BUILDABLE_TYPES, BUILDING_DEFS } from '../engine/buildings';
import { canAfford } from '../engine/colonySim';
import { getActiveCombatant } from '../engine/combatSim';
import { getAbilitySummary } from '../engine/dice';
import { hasCoverBonus, hasHighGround } from '../engine/pathfinding';
import { COLORS } from '../theme';

type ColonyTab = 'exiles' | 'build' | 'camp' | 'log';

interface BottomDockProps {
  state: GameState;
  onSelectColonist: (id: string) => void;
  onToggleWork: (colonistId: string, work: WorkType) => void;
  onSelectBuildType: (type: BuildingType | null) => void;
  onSelectAbility: (ability: CombatAbility) => void;
  onEndTurn: () => void;
  onTriggerEvent: () => void;
  onTriggerRaid: () => void;
  onSaveGame: () => void;
  saveToast: string | null;
}

const WORK_LABELS: Array<{ key: WorkType; label: string; icon: string }> = [
  { key: 'build', label: 'Build', icon: '🔨' },
  { key: 'chop', label: 'Chop', icon: '🪓' },
  { key: 'mine', label: 'Mine', icon: '⛏️' },
  { key: 'forage', label: 'Forage', icon: '🌿' },
  { key: 'heal', label: 'Heal', icon: '🩹' },
];

export function BottomDock({
  state,
  onSelectColonist,
  onToggleWork,
  onSelectBuildType,
  onSelectAbility,
  onEndTurn,
  onTriggerEvent,
  onTriggerRaid,
  onSaveGame,
  saveToast,
}: BottomDockProps) {
  const [tab, setTab] = useState<ColonyTab>('exiles');

  if (state.combat.active) {
    const active = getActiveCombatant(state);
    const isPlayerTurn = active && !active.participant.isEnemy && active.colonist;
    const col = active?.colonist;
    const cover = col ? hasCoverBonus(state.tiles, state.buildings, col.x, col.y) : false;
    const highGround = col ? hasHighGround(state.tiles, state.buildings, col.x, col.y) : false;

    return (
      <View style={[styles.dock, styles.dockCombat]}>
        {isPlayerTurn && col ? (
          <>
            <View style={styles.combatHeader}>
              <View style={styles.combatIdentity}>
                <Text style={styles.combatAvatar}>{col.avatar}</Text>
                <View>
                  <Text style={styles.combatName}>
                    {col.name} <Text style={styles.combatClass}>Lv.{col.level} {col.charClass}</Text>
                  </Text>
                  <Text style={styles.combatSub}>
                    ♥ {col.hp}/{col.maxHp} • AC {col.ac + (cover ? 2 : 0)}
                    {cover ? ' (Cover +2)' : ''}
                    {highGround ? ' • High Ground +2' : ''}
                  </Text>
                </View>
              </View>

              <Pressable style={styles.endTurnBtn} onPress={onEndTurn}>
                <Text style={styles.endTurnText}>End Turn ⏭</Text>
              </Pressable>
            </View>

            {/* Action Economy Pips */}
            <View style={styles.pipRow}>
              <View style={[styles.pip, !state.combat.actionUsed && styles.pipActionReady]}>
                <Text style={styles.pipText}>
                  {state.combat.actionUsed ? '○ Action Used' : '● Action'}
                </Text>
              </View>
              <View style={[styles.pip, !state.combat.bonusActionUsed && styles.pipBonusReady]}>
                <Text style={styles.pipText}>
                  {state.combat.bonusActionUsed ? '○ Bonus Used' : '▲ Bonus'}
                </Text>
              </View>
              <View style={[styles.pip, state.combat.remainingMovement > 0 && styles.pipMoveReady]}>
                <Text style={styles.pipText}>👣 Move: {state.combat.remainingMovement}</Text>
              </View>
            </View>

            {/* Ability Hotbar */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.abilityRow}
            >
              {col.abilities.map((ab) => {
                const selected = state.combat.selectedAbilityId === ab.id;
                const cd = col.cooldowns[ab.id] ?? 0;
                const costSpent =
                  (ab.cost === 'action' && state.combat.actionUsed) ||
                  (ab.cost === 'bonus' && state.combat.bonusActionUsed);
                const disabled = cd > 0 || costSpent;

                return (
                  <Pressable
                    key={ab.id}
                    disabled={disabled}
                    onPress={() => onSelectAbility(ab)}
                    style={[
                      styles.abilityCard,
                      selected && styles.abilityCardSelected,
                      disabled && styles.abilityCardDisabled,
                    ]}
                  >
                    <View style={styles.abilityTop}>
                      <Text style={styles.abilityIcon}>{ab.icon}</Text>
                      <Text
                        style={[
                          styles.costTag,
                          ab.cost === 'bonus' ? styles.costBonus : styles.costAction,
                        ]}
                      >
                        {ab.cost === 'bonus' ? 'BONUS' : 'ACT'}
                      </Text>
                    </View>
                    <Text style={styles.abilityName} numberOfLines={1}>
                      {ab.name}
                    </Text>
                    <Text style={styles.abilityMeta}>
                      {cd > 0
                        ? `CD ${cd}t`
                        : ab.damageDice
                        ? `${ab.damageDice} • Rng ${ab.range}`
                        : `Heal ${ab.healDice}`}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </>
        ) : (
          <View style={styles.enemyTurnBox}>
            <Text style={styles.enemyTurnText}>
              ⚔️ {active?.enemy?.name ?? 'Enemy'} is taking its turn...
            </Text>
          </View>
        )}
      </View>
    );
  }

  // COLONY MODE DOCK
  const selectedCol =
    state.colonists.find((c) => c.id === state.selectedColonistId) ?? state.colonists[0];

  return (
    <View style={styles.dock}>
      {/* Tab Strip */}
      <View style={styles.tabRow}>
        {(
          [
            { id: 'exiles', label: '🧙 Exiles' },
            { id: 'build', label: '🔨 Build' },
            { id: 'camp', label: '🎲 Frontier' },
            { id: 'log', label: '📜 Log' },
          ] as Array<{ id: ColonyTab; label: string }>
        ).map((t) => {
          const active = tab === t.id;
          return (
            <Pressable
              key={t.id}
              onPress={() => {
                setTab(t.id);
                if (t.id !== 'build') onSelectBuildType(null);
              }}
              style={[styles.tabBtn, active && styles.tabBtnActive]}
            >
              <Text style={[styles.tabText, active && styles.tabTextActive]}>
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Tab Content */}
      {tab === 'exiles' && selectedCol && (
        <View style={styles.panel}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.colonistStrip}
          >
            {state.colonists.map((c) => {
              const isSel = c.id === selectedCol.id;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => onSelectColonist(c.id)}
                  style={[
                    styles.colChip,
                    isSel && { borderColor: c.accentColor, backgroundColor: COLORS.surfaceElevated },
                  ]}
                >
                  <Text style={styles.colAvatar}>{c.avatar}</Text>
                  <View>
                    <Text style={styles.colChipName}>{c.name}</Text>
                    <Text style={styles.colChipJob} numberOfLines={1}>
                      {c.currentJob.label}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.colDetail}>
            <View style={styles.needsRow}>
              <NeedBadge label="HP" value={`${selectedCol.hp}/${selectedCol.maxHp}`} good={selectedCol.hp > selectedCol.maxHp * 0.4} />
              <NeedBadge label="Food" value={`${Math.round(selectedCol.hunger)}%`} good={selectedCol.hunger > 35} />
              <NeedBadge label="Rest" value={`${Math.round(selectedCol.rest)}%`} good={selectedCol.rest > 30} />
              <NeedBadge
                label="Mood"
                value={selectedCol.mentalBreak !== 'none' ? selectedCol.mentalBreak.toUpperCase() : `${Math.round(selectedCol.mood)}%`}
                good={selectedCol.mood > 35 && selectedCol.mentalBreak === 'none'}
              />
            </View>
            <Text style={styles.statLine}>
              Lv.{selectedCol.level} {selectedCol.charClass} • {getAbilitySummary(selectedCol.stats)}
            </Text>
            <View style={styles.workRow}>
              {WORK_LABELS.map((w) => {
                const enabled = selectedCol.workPriorities[w.key];
                return (
                  <Pressable
                    key={w.key}
                    onPress={() => onToggleWork(selectedCol.id, w.key)}
                    style={[styles.workPill, enabled && styles.workPillOn]}
                  >
                    <Text style={[styles.workPillText, enabled && styles.workPillTextOn]}>
                      {w.icon} {w.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      )}

      {tab === 'build' && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.buildRow}
        >
          {BUILDABLE_TYPES.map((type) => {
            const def = BUILDING_DEFS[type];
            const affordable = canAfford(state.resources, def.cost);
            const active = state.buildPlacementType === type;
            const costStr = Object.entries(def.cost)
              .map(([k, v]) => `${v} ${k.slice(0, 3)}`)
              .join(' • ');

            return (
              <Pressable
                key={type}
                onPress={() => onSelectBuildType(active ? null : type)}
                style={[
                  styles.buildCard,
                  active && styles.buildCardActive,
                  !affordable && styles.buildCardDim,
                ]}
              >
                <Text style={styles.buildIcon}>{def.icon}</Text>
                <Text style={styles.buildName}>{def.shortLabel}</Text>
                <Text style={styles.buildCost} numberOfLines={1}>
                  {costStr}
                </Text>
                <Text style={styles.buildDesc} numberOfLines={2}>
                  {def.description}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      {tab === 'camp' && (
        <View style={styles.campActions}>
          <Pressable style={styles.campBtnGold} onPress={onTriggerEvent}>
            <Text style={styles.campBtnTitle}>🎲 Scout Frontier Event</Text>
            <Text style={styles.campBtnSub}>Trigger a BG3 d20 encounter</Text>
          </Pressable>
          <Pressable style={styles.campBtnCrimson} onPress={onTriggerRaid}>
            <Text style={styles.campBtnTitle}>⚔️ Provoke Hollow Raid</Text>
            <Text style={styles.campBtnSub}>Test your walls in turn-based combat</Text>
          </Pressable>
          <Pressable style={styles.campBtnNeutral} onPress={onSaveGame}>
            <Text style={styles.campBtnTitle}>
              {saveToast ?? '💾 Save Colony'}
            </Text>
            <Text style={styles.campBtnSub}>Store progress locally</Text>
          </Pressable>
        </View>
      )}

      {tab === 'log' && (
        <ScrollView style={styles.logList} contentContainerStyle={{ gap: 5 }}>
          {state.logs.slice(0, 14).map((entry) => (
            <Text
              key={entry.id}
              style={[
                styles.logLine,
                entry.tone === 'good' && { color: '#86EFAC' },
                entry.tone === 'warn' && { color: '#FCD34D' },
                entry.tone === 'combat' && { color: '#FCA5A5' },
                entry.tone === 'roll' && { color: '#D8B4FE' },
              ]}
            >
              [D{entry.day}] {entry.text}
            </Text>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

function NeedBadge({ label, value, good }: { label: string; value: string; good: boolean }) {
  return (
    <View style={[styles.needBadge, !good && styles.needBadgeWarn]}>
      <Text style={styles.needLabel}>{label}</Text>
      <Text style={[styles.needVal, !good && { color: '#FCA5A5' }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  dock: {
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 10,
    minHeight: 174,
  },
  dockCombat: {
    borderTopColor: COLORS.crimson,
    backgroundColor: '#190F13',
  },
  tabRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 8,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 9,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  tabBtnActive: {
    borderColor: COLORS.gold,
    backgroundColor: '#282015',
  },
  tabText: {
    color: COLORS.textMuted,
    fontSize: 11.5,
    fontWeight: '700',
  },
  tabTextActive: {
    color: COLORS.gold,
  },
  panel: {
    gap: 6,
  },
  colonistStrip: {
    flexDirection: 'row',
    gap: 6,
  },
  colChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bg,
  },
  colAvatar: {
    fontSize: 16,
  },
  colChipName: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '700',
  },
  colChipJob: {
    color: COLORS.textMuted,
    fontSize: 10,
    maxWidth: 96,
  },
  colDetail: {
    backgroundColor: COLORS.bg,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 8,
    gap: 6,
  },
  needsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  needBadge: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 7,
    paddingVertical: 4,
    paddingHorizontal: 6,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  needBadgeWarn: {
    borderColor: COLORS.crimson,
    backgroundColor: COLORS.crimsonDark,
  },
  needLabel: {
    color: COLORS.textDim,
    fontSize: 9.5,
    fontWeight: '700',
  },
  needVal: {
    color: COLORS.text,
    fontSize: 11.5,
    fontWeight: '800',
  },
  statLine: {
    color: COLORS.textMuted,
    fontSize: 10.5,
    textAlign: 'center',
  },
  workRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  workPill: {
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  workPillOn: {
    borderColor: COLORS.emerald,
    backgroundColor: '#122922',
  },
  workPillText: {
    color: COLORS.textDim,
    fontSize: 10.5,
    fontWeight: '700',
  },
  workPillTextOn: {
    color: '#A7F3D0',
  },
  buildRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  buildCard: {
    width: 122,
    backgroundColor: COLORS.bg,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    padding: 8,
    gap: 2,
  },
  buildCardActive: {
    borderColor: COLORS.gold,
    backgroundColor: '#292014',
  },
  buildCardDim: {
    opacity: 0.55,
  },
  buildIcon: {
    fontSize: 20,
  },
  buildName: {
    color: COLORS.text,
    fontWeight: '800',
    fontSize: 12.5,
  },
  buildCost: {
    color: COLORS.gold,
    fontSize: 10.5,
    fontWeight: '700',
  },
  buildDesc: {
    color: COLORS.textMuted,
    fontSize: 10,
    lineHeight: 13,
  },
  campActions: {
    flexDirection: 'row',
    gap: 8,
  },
  campBtnGold: {
    flex: 1,
    backgroundColor: '#292014',
    borderWidth: 1,
    borderColor: COLORS.borderGold,
    borderRadius: 12,
    padding: 10,
    justifyContent: 'center',
  },
  campBtnCrimson: {
    flex: 1,
    backgroundColor: '#2C1216',
    borderWidth: 1,
    borderColor: COLORS.crimson,
    borderRadius: 12,
    padding: 10,
    justifyContent: 'center',
  },
  campBtnNeutral: {
    flex: 1,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 10,
    justifyContent: 'center',
  },
  campBtnTitle: {
    color: COLORS.text,
    fontWeight: '800',
    fontSize: 12,
  },
  campBtnSub: {
    color: COLORS.textMuted,
    fontSize: 10,
    marginTop: 3,
  },
  logList: {
    maxHeight: 126,
    backgroundColor: COLORS.bg,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 8,
  },
  logLine: {
    color: COLORS.textMuted,
    fontSize: 11.5,
    lineHeight: 16,
  },
  combatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  combatIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  combatAvatar: {
    fontSize: 22,
  },
  combatName: {
    color: COLORS.gold,
    fontWeight: '800',
    fontSize: 14,
  },
  combatClass: {
    color: COLORS.textMuted,
    fontWeight: '600',
    fontSize: 11.5,
  },
  combatSub: {
    color: COLORS.textMuted,
    fontSize: 11,
  },
  endTurnBtn: {
    backgroundColor: COLORS.ember,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#FB923C',
  },
  endTurnText: {
    color: '#FFF',
    fontWeight: '800',
    fontSize: 12,
  },
  pipRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 8,
  },
  pip: {
    flex: 1,
    paddingVertical: 4,
    borderRadius: 7,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  pipActionReady: {
    borderColor: COLORS.emerald,
    backgroundColor: '#112922',
  },
  pipBonusReady: {
    borderColor: COLORS.ember,
    backgroundColor: '#2B1910',
  },
  pipMoveReady: {
    borderColor: COLORS.cyan,
    backgroundColor: '#102533',
  },
  pipText: {
    color: COLORS.text,
    fontSize: 10.5,
    fontWeight: '700',
  },
  abilityRow: {
    flexDirection: 'row',
    gap: 8,
  },
  abilityCard: {
    width: 116,
    backgroundColor: COLORS.bg,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    padding: 8,
    gap: 2,
  },
  abilityCardSelected: {
    borderColor: COLORS.gold,
    backgroundColor: '#2B2114',
  },
  abilityCardDisabled: {
    opacity: 0.4,
  },
  abilityTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  abilityIcon: {
    fontSize: 18,
  },
  costTag: {
    fontSize: 9,
    fontWeight: '900',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 5,
    overflow: 'hidden',
  },
  costAction: {
    backgroundColor: '#13382C',
    color: '#6EE7B7',
  },
  costBonus: {
    backgroundColor: '#3B1E10',
    color: '#FDBA74',
  },
  abilityName: {
    color: COLORS.text,
    fontWeight: '800',
    fontSize: 12,
  },
  abilityMeta: {
    color: COLORS.textMuted,
    fontSize: 10.5,
  },
  enemyTurnBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 36,
  },
  enemyTurnText: {
    color: '#FCA5A5',
    fontWeight: '800',
    fontSize: 15,
  },
});
