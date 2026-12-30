import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { DiceRollResult } from '../engine/types';
import { formatModifier } from '../engine/dice';
import { COLORS } from '../theme';

interface DiceRollModalProps {
  roll: DiceRollResult | null;
  inspirationCount: number;
  onConfirm: () => void;
  onRerollInspiration: () => void;
}

export function DiceRollModal({
  roll,
  inspirationCount,
  onConfirm,
  onRerollInspiration,
}: DiceRollModalProps) {
  const [displayNum, setDisplayNum] = useState<number>(20);
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    if (!roll) return;
    setSettled(false);
    let ticks = 0;
    const interval = setInterval(() => {
      ticks++;
      if (ticks >= 9) {
        clearInterval(interval);
        setDisplayNum(roll.chosenRoll);
        setSettled(true);
      } else {
        setDisplayNum(Math.floor(Math.random() * 20) + 1);
      }
    }, 55);
    return () => clearInterval(interval);
  }, [roll?.id]);

  if (!roll) return null;

  const badgeColor = roll.isNat20
    ? COLORS.gold
    : roll.isNat1
    ? COLORS.crimson
    : roll.success
    ? COLORS.emerald
    : COLORS.crimson;

  return (
    <Modal visible transparent animationType="fade">
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>{roll.title}</Text>
          <Text style={styles.subtitle}>{roll.subtitle}</Text>

          {/* Animated D20 Die */}
          <View style={[styles.dieShell, settled && { borderColor: badgeColor }]}>
            <Text style={styles.dieLabel}>d20</Text>
            <Text style={[styles.dieNumber, settled && { color: badgeColor }]}>
              {displayNum}
            </Text>
            {settled && roll.d20Rolls.length === 2 && (
              <Text style={styles.advText}>
                {roll.advantageState === 'advantage' ? 'Advantage' : 'Disadvantage'} (
                {roll.d20Rolls.join(', ')})
              </Text>
            )}
          </View>

          {settled ? (
            <>
              <View style={styles.mathRow}>
                <Text style={styles.mathText}>
                  {roll.chosenRoll} {formatModifier(roll.modifier)} ={' '}
                  <Text style={[styles.totalText, { color: badgeColor }]}>{roll.total}</Text>
                  {roll.dc !== undefined ? `  (DC ${roll.dc})` : ''}
                </Text>
                <Text style={styles.modBreakdown}>{roll.modifierLabel}</Text>
              </View>

              <View style={[styles.resultBanner, { borderColor: badgeColor }]}>
                <Text style={[styles.resultText, { color: badgeColor }]}>
                  {roll.isNat20
                    ? '✨ CRITICAL SUCCESS (NAT 20)!'
                    : roll.isNat1
                    ? '💀 CRITICAL MISS (NAT 1)'
                    : roll.success
                    ? '✓ SUCCESS'
                    : '✕ FAILED'}
                </Text>
                {roll.damageTotal !== undefined && (
                  <Text style={styles.dmgText}>
                    Damage: {roll.damageTotal} ({roll.damageDetail})
                  </Text>
                )}
              </View>

              <View style={styles.btnRow}>
                {roll.canUseInspiration && inspirationCount > 0 && (
                  <Pressable style={styles.inspBtn} onPress={onRerollInspiration}>
                    <Text style={styles.inspBtnText}>
                      ✨ Reroll ({inspirationCount})
                    </Text>
                  </Pressable>
                )}
                <Pressable style={styles.confirmBtn} onPress={onConfirm}>
                  <Text style={styles.confirmBtnText}>Continue</Text>
                </Pressable>
              </View>
            </>
          ) : (
            <Text style={styles.rollingHint}>Rolling fate...</Text>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 4, 8, 0.82)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: COLORS.borderGold,
    padding: 20,
    alignItems: 'center',
  },
  title: {
    color: COLORS.gold,
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
  },
  subtitle: {
    color: COLORS.textMuted,
    fontSize: 12,
    marginTop: 4,
    textAlign: 'center',
  },
  dieShell: {
    marginVertical: 18,
    width: 112,
    height: 112,
    borderRadius: 24,
    borderWidth: 2.5,
    borderColor: COLORS.borderGold,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dieLabel: {
    color: COLORS.textDim,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  dieNumber: {
    color: COLORS.text,
    fontSize: 42,
    fontWeight: '900',
  },
  advText: {
    color: COLORS.cyan,
    fontSize: 9.5,
    fontWeight: '700',
  },
  mathRow: {
    alignItems: 'center',
    marginBottom: 12,
  },
  mathText: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '700',
  },
  totalText: {
    fontSize: 18,
    fontWeight: '900',
  },
  modBreakdown: {
    color: COLORS.textMuted,
    fontSize: 11,
    marginTop: 2,
  },
  resultBanner: {
    width: '100%',
    borderWidth: 1,
    borderRadius: 10,
    backgroundColor: COLORS.bg,
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: 'center',
    marginBottom: 16,
  },
  resultText: {
    fontWeight: '900',
    fontSize: 14,
    letterSpacing: 0.6,
  },
  dmgText: {
    color: '#FDBA74',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 3,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  inspBtn: {
    flex: 1,
    backgroundColor: '#2E1A47',
    borderWidth: 1,
    borderColor: COLORS.violet,
    borderRadius: 11,
    paddingVertical: 12,
    alignItems: 'center',
  },
  inspBtnText: {
    color: '#E9D5FF',
    fontWeight: '800',
    fontSize: 13,
  },
  confirmBtn: {
    flex: 1,
    backgroundColor: COLORS.ember,
    borderRadius: 11,
    paddingVertical: 12,
    alignItems: 'center',
  },
  confirmBtnText: {
    color: '#FFF',
    fontWeight: '800',
    fontSize: 14,
  },
  rollingHint: {
    color: COLORS.textMuted,
    fontStyle: 'italic',
    marginVertical: 16,
  },
});
