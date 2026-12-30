import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Difficulty } from '../engine/types';
import { COLORS } from '../theme';

interface TitleScreenProps {
  hasSave: boolean;
  onNewGame: (colonyName: string, difficulty: Difficulty) => void;
  onContinue: () => void;
}

const DIFFICULTIES: Array<{ key: Difficulty; desc: string }> = [
  { key: 'Storyteller', desc: 'More starting supplies & gentler raids.' },
  { key: 'Tactician', desc: 'Balanced RimWorld survival & BG3 tactics.' },
  { key: 'Honour', desc: 'Scarce rations, lethal foes, high stakes.' },
];

export function TitleScreen({ hasSave, onNewGame, onContinue }: TitleScreenProps) {
  const [colonyName, setColonyName] = useState('Ashfall Haven');
  const [difficulty, setDifficulty] = useState<Difficulty>('Tactician');
  const [showGuide, setShowGuide] = useState(false);

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.emblem}>
        <Text style={styles.emblemIcon}>🔥⚔️🎲</Text>
      </View>

      <Text style={styles.title}>HEARTH &amp; HOLLOW</Text>
      <Text style={styles.subtitle}>Dark Fantasy Colony Sim • Tactical d20 RPG</Text>

      <View style={styles.card}>
        <Text style={styles.sectionLabel}>COLONY NAME</Text>
        <TextInput
          value={colonyName}
          onChangeText={setColonyName}
          placeholder="Ashfall Haven"
          placeholderTextColor={COLORS.textDim}
          style={styles.input}
          maxLength={24}
        />

        <Text style={[styles.sectionLabel, { marginTop: 14 }]}>DIFFICULTY</Text>
        <View style={styles.diffRow}>
          {DIFFICULTIES.map((d) => {
            const active = difficulty === d.key;
            return (
              <Pressable
                key={d.key}
                onPress={() => setDifficulty(d.key)}
                style={[styles.diffPill, active && styles.diffPillActive]}
              >
                <Text style={[styles.diffTitle, active && styles.diffTitleActive]}>
                  {d.key}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.diffDesc}>
          {DIFFICULTIES.find((d) => d.key === difficulty)?.desc}
        </Text>

        <Pressable
          style={styles.primaryBtn}
          onPress={() => onNewGame(colonyName.trim() || 'Ashfall Haven', difficulty)}
        >
          <Text style={styles.primaryBtnText}>🔥 Kindle New Haven</Text>
        </Pressable>

        {hasSave && (
          <Pressable style={styles.secondaryBtn} onPress={onContinue}>
            <Text style={styles.secondaryBtnText}>📜 Continue Saved Colony</Text>
          </Pressable>
        )}
      </View>

      <Pressable
        style={styles.guideToggle}
        onPress={() => setShowGuide((v) => !v)}
      >
        <Text style={styles.guideToggleText}>
          {showGuide ? '▲ Hide Field Guide' : '▼ How to Play (RimWorld × BG3)'}
        </Text>
      </Pressable>

      {showGuide && (
        <View style={styles.guideCard}>
          <Text style={styles.guideItem}>
            • <Text style={styles.bold}>Colony Mode:</Text> Your four exiled heroes chop timber, mine iron, forage rations, and construct blueprints autonomously. Watch their Hunger, Rest, and Mood—or risk Mental Breaks!
          </Text>
          <Text style={styles.guideItem}>
            • <Text style={styles.bold}>Tactical d20 Combat:</Text> When raiders or cultists strike, the map locks into turn-based combat. Your Palisades grant +2 AC Cover and Watchtowers grant +2 High Ground!
          </Text>
          <Text style={styles.guideItem}>
            • <Text style={styles.bold}>Branching Events &amp; Inspiration:</Text> Roll d20 skill checks (Persuasion, Arcana, Medicine, Intimidation). Spend ✨ Inspiration earned from Shrines &amp; roleplay to reroll failed checks.
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
    paddingBottom: 40,
  },
  emblem: {
    alignSelf: 'center',
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1.5,
    borderColor: COLORS.borderGold,
    borderRadius: 24,
    paddingHorizontal: 20,
    paddingVertical: 10,
    marginBottom: 14,
  },
  emblemIcon: {
    fontSize: 28,
    letterSpacing: 6,
  },
  title: {
    fontSize: 30,
    fontWeight: '900',
    color: COLORS.gold,
    textAlign: 'center',
    letterSpacing: 3,
  },
  subtitle: {
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 22,
    letterSpacing: 0.6,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.goldMuted,
    letterSpacing: 1.2,
    marginBottom: 6,
  },
  input: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '600',
  },
  diffRow: {
    flexDirection: 'row',
    gap: 8,
  },
  diffPill: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
  },
  diffPillActive: {
    borderColor: COLORS.gold,
    backgroundColor: '#2A2116',
  },
  diffTitle: {
    color: COLORS.textMuted,
    fontWeight: '700',
    fontSize: 12,
  },
  diffTitleActive: {
    color: COLORS.gold,
  },
  diffDesc: {
    color: COLORS.textMuted,
    fontSize: 12,
    marginTop: 8,
    marginBottom: 16,
  },
  primaryBtn: {
    backgroundColor: COLORS.ember,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#FB923C',
  },
  primaryBtnText: {
    color: '#FFF',
    fontWeight: '800',
    fontSize: 16,
    letterSpacing: 0.5,
  },
  secondaryBtn: {
    marginTop: 10,
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.borderGold,
  },
  secondaryBtnText: {
    color: COLORS.gold,
    fontWeight: '700',
    fontSize: 15,
  },
  guideToggle: {
    marginTop: 16,
    alignSelf: 'center',
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  guideToggleText: {
    color: COLORS.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  guideCard: {
    marginTop: 6,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 10,
  },
  guideItem: {
    color: COLORS.textMuted,
    fontSize: 12.5,
    lineHeight: 18,
  },
  bold: {
    color: COLORS.gold,
    fontWeight: '700',
  },
});
