import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { GameState } from '../engine/types';
import { formatModifier, getBestColonistForSkill } from '../engine/dice';
import { canAfford } from '../engine/colonySim';
import { COLORS } from '../theme';

interface NarrativeModalProps {
  state: GameState;
  onSelectChoice: (choiceId: string) => void;
  onDismiss: () => void;
}

export function NarrativeModal({
  state,
  onSelectChoice,
  onDismiss,
}: NarrativeModalProps) {
  const event = state.activeEvent;
  if (!event || state.pendingDiceRoll) return null;

  return (
    <Modal visible transparent animationType="slide">
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.speakerIcon}>{event.speakerIcon}</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{event.title}</Text>
              <Text style={styles.speaker}>{event.speaker}</Text>
            </View>
          </View>

          <ScrollView style={styles.bodyScroll} contentContainerStyle={{ gap: 10 }}>
            {event.resolvedOutcome ? (
              <View style={styles.outcomeBox}>
                <Text style={styles.outcomeTitle}>{event.resolvedOutcome.title}</Text>
                <Text style={styles.bodyText}>{event.resolvedOutcome.text}</Text>
                <View style={styles.effectsWrap}>
                  {event.resolvedOutcome.effectsSummary.map((ef, i) => (
                    <View key={i} style={styles.effectChip}>
                      <Text style={styles.effectText}>{ef}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : (
              <>
                <Text style={styles.bodyText}>{event.body}</Text>

                <View style={styles.choicesWrap}>
                  {event.choices.map((ch) => {
                    const affordable = !ch.cost || canAfford(state.resources, ch.cost);
                    const best = ch.skillCheck
                      ? getBestColonistForSkill(state.colonists, ch.skillCheck.skill)
                      : null;

                    return (
                      <Pressable
                        key={ch.id}
                        disabled={!affordable}
                        onPress={() => onSelectChoice(ch.id)}
                        style={[styles.choiceBtn, !affordable && styles.choiceDisabled]}
                      >
                        <View style={styles.choiceTop}>
                          <Text style={styles.choiceLabel}>{ch.label}</Text>
                          {ch.skillCheck && best && (
                            <View style={styles.skillBadge}>
                              <Text style={styles.skillBadgeText}>
                                🎲 {ch.skillCheck.skill} DC {ch.skillCheck.dc} •{' '}
                                {best.colonist.name} ({formatModifier(best.modifier)})
                              </Text>
                            </View>
                          )}
                        </View>
                        <Text style={styles.choiceDesc}>{ch.description}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            )}
          </ScrollView>

          {event.resolvedOutcome && (
            <Pressable style={styles.closeBtn} onPress={onDismiss}>
              <Text style={styles.closeBtnText}>Return to {state.colonyName}</Text>
            </Pressable>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 4, 8, 0.80)',
    justifyContent: 'flex-end',
    padding: 12,
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: COLORS.borderGold,
    padding: 16,
    maxHeight: '82%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingBottom: 10,
  },
  speakerIcon: {
    fontSize: 30,
  },
  title: {
    color: COLORS.gold,
    fontSize: 18,
    fontWeight: '900',
  },
  speaker: {
    color: COLORS.textMuted,
    fontSize: 12,
  },
  bodyScroll: {
    flexGrow: 0,
  },
  bodyText: {
    color: COLORS.text,
    fontSize: 14,
    lineHeight: 20,
  },
  choicesWrap: {
    gap: 8,
    marginTop: 6,
  },
  choiceBtn: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  choiceDisabled: {
    opacity: 0.45,
  },
  choiceTop: {
    gap: 5,
  },
  choiceLabel: {
    color: COLORS.gold,
    fontWeight: '800',
    fontSize: 14,
  },
  skillBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#251C33',
    borderWidth: 1,
    borderColor: COLORS.violet,
    borderRadius: 7,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  skillBadgeText: {
    color: '#E9D5FF',
    fontSize: 11,
    fontWeight: '700',
  },
  choiceDesc: {
    color: COLORS.textMuted,
    fontSize: 12,
  },
  outcomeBox: {
    backgroundColor: COLORS.bg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 12,
    gap: 10,
  },
  outcomeTitle: {
    color: COLORS.gold,
    fontWeight: '900',
    fontSize: 15,
  },
  effectsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  effectChip: {
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.borderGold,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  effectText: {
    color: COLORS.text,
    fontSize: 11.5,
    fontWeight: '700',
  },
  closeBtn: {
    marginTop: 14,
    backgroundColor: COLORS.ember,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  closeBtnText: {
    color: '#FFF',
    fontWeight: '800',
    fontSize: 15,
  },
});
