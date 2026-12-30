import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { GameSpeed, GameState } from '../engine/types';
import { COLORS } from '../theme';

interface TopHudProps {
  state: GameState;
  onSetSpeed: (speed: GameSpeed) => void;
  onExitToTitle: () => void;
}

const PHASE_ICON: Record<GameState['timePhase'], string> = {
  Dawn: '🌅',
  Day: '☀️',
  Dusk: '🌇',
  'Blood Moon': '🌑',
};

export function TopHud({ state, onSetSpeed, onExitToTitle }: TopHudProps) {
  const inCombat = state.combat.active;

  return (
    <View style={[styles.container, inCombat && styles.containerCombat]}>
      {/* Row 1: Colony / Time / Speed */}
      <View style={styles.topRow}>
        <Pressable onPress={onExitToTitle} style={styles.titlePill}>
          <Text style={styles.colonyName} numberOfLines={1}>
            {inCombat ? `⚔️ R${state.combat.round}` : state.colonyName}
          </Text>
          <Text style={styles.dayText}>
            Day {state.day} • {PHASE_ICON[state.timePhase]} {state.timePhase}
          </Text>
        </Pressable>

        <View style={styles.rightControls}>
          <View style={styles.inspPill}>
            <Text style={styles.inspText}>✨ {state.inspiration}/4</Text>
          </View>

          {!inCombat && (
            <View style={styles.speedRow}>
              {([0, 1, 2] as GameSpeed[]).map((spd) => {
                const active = state.speed === spd;
                return (
                  <Pressable
                    key={spd}
                    onPress={() => onSetSpeed(spd)}
                    style={[styles.speedBtn, active && styles.speedBtnActive]}
                  >
                    <Text style={[styles.speedText, active && styles.speedTextActive]}>
                      {spd === 0 ? '⏸' : `${spd}×`}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      </View>

      {/* Row 2: Either Resources Bar OR BG3 Initiative Tracker */}
      {inCombat ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.initRow}
        >
          {state.combat.turnOrder.map((p, idx) => {
            const isCurrent = idx === state.combat.currentTurnIndex;
            const col = p.isEnemy ? null : state.colonists.find((c) => c.id === p.id);
            const enemy = p.isEnemy ? state.enemies.find((e) => e.id === p.id) : null;
            const alive = p.isEnemy ? enemy?.isAlive : !col?.isDowned;
            if (!alive) return null;

            return (
              <View
                key={p.id}
                style={[
                  styles.initChip,
                  p.isEnemy ? styles.initEnemy : styles.initAlly,
                  isCurrent && styles.initActive,
                ]}
              >
                <Text style={styles.initIcon}>{p.isEnemy ? enemy?.icon : col?.avatar}</Text>
                <View>
                  <Text style={styles.initName} numberOfLines={1}>
                    {p.isEnemy ? enemy?.name.split(' ')[0] : col?.name}
                  </Text>
                  <Text style={styles.initHp}>
                    ♥ {p.isEnemy ? enemy?.hp : col?.hp}/{p.isEnemy ? enemy?.maxHp : col?.maxHp}
                  </Text>
                </View>
              </View>
            );
          })}
        </ScrollView>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.resRow}
        >
          <ResChip icon="🪵" value={state.resources.timber} label="Wood" />
          <ResChip icon="🪨" value={state.resources.stone} label="Stone" />
          <ResChip icon="⛓️" value={state.resources.iron} label="Iron" />
          <ResChip
            icon="🍖"
            value={state.resources.rations}
            label="Food"
            warn={state.resources.rations < 8}
          />
          <ResChip icon="🌿" value={state.resources.herbs} label="Herbs" />
          <ResChip icon="🪙" value={state.resources.gold} label="Gold" />
        </ScrollView>
      )}
    </View>
  );
}

function ResChip({
  icon,
  value,
  label,
  warn,
}: {
  icon: string;
  value: number;
  label: string;
  warn?: boolean;
}) {
  return (
    <View style={[styles.resChip, warn && styles.resChipWarn]}>
      <Text style={styles.resIcon}>{icon}</Text>
      <Text style={[styles.resVal, warn && styles.resValWarn]}>{value}</Text>
      <Text style={styles.resLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingHorizontal: 10,
    paddingTop: 6,
    paddingBottom: 8,
    gap: 6,
  },
  containerCombat: {
    borderBottomColor: COLORS.crimson,
    backgroundColor: '#1B1014',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  titlePill: {
    flex: 1,
  },
  colonyName: {
    color: COLORS.gold,
    fontWeight: '800',
    fontSize: 14,
    letterSpacing: 0.4,
  },
  dayText: {
    color: COLORS.textMuted,
    fontSize: 11,
  },
  rightControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  inspPill: {
    backgroundColor: '#251D31',
    borderWidth: 1,
    borderColor: COLORS.violet,
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  inspText: {
    color: '#E9D5FF',
    fontSize: 11,
    fontWeight: '700',
  },
  speedRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.bg,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  speedBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  speedBtnActive: {
    backgroundColor: COLORS.borderGold,
  },
  speedText: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  speedTextActive: {
    color: '#FFF',
  },
  resRow: {
    flexDirection: 'row',
    gap: 6,
  },
  resChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 3,
    gap: 4,
  },
  resChipWarn: {
    borderColor: COLORS.crimson,
    backgroundColor: COLORS.crimsonDark,
  },
  resIcon: {
    fontSize: 11,
  },
  resVal: {
    color: COLORS.text,
    fontWeight: '800',
    fontSize: 12,
  },
  resValWarn: {
    color: '#FCA5A5',
  },
  resLabel: {
    color: COLORS.textDim,
    fontSize: 10,
  },
  initRow: {
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 2,
  },
  initChip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1.5,
    gap: 5,
  },
  initAlly: {
    backgroundColor: '#19222B',
    borderColor: '#334E68',
  },
  initEnemy: {
    backgroundColor: '#2B1519',
    borderColor: '#7F1D1D',
  },
  initActive: {
    borderColor: COLORS.gold,
    backgroundColor: '#332515',
  },
  initIcon: {
    fontSize: 15,
  },
  initName: {
    color: COLORS.text,
    fontSize: 11,
    fontWeight: '700',
  },
  initHp: {
    color: COLORS.textMuted,
    fontSize: 10,
  },
});
