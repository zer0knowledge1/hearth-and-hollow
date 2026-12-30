import React, { useCallback, useEffect, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  BuildingType,
  CombatAbility,
  Difficulty,
  GameSpeed,
  GameState,
  WorkType,
} from './src/engine/types';
import { createInitialGameState } from './src/engine/mapGen';
import {
  placeBuildingBlueprint,
  stepColonyTick,
  toggleColonistWork,
} from './src/engine/colonySim';
import {
  advanceCombatTurn,
  executeCombatAbility,
  getActiveCombatant,
  moveActiveColonist,
  runEnemyTurn,
  startCombatEncounter,
} from './src/engine/combatSim';
import {
  confirmDiceRoll,
  dismissNarrativeEvent,
  rerollWithInspiration,
  selectNarrativeChoice,
  triggerStorytellerEvent,
} from './src/engine/events';
import { hasSavedGame, loadGameState, saveGameState } from './src/engine/storage';
import { TitleScreen } from './src/components/TitleScreen';
import { TopHud } from './src/components/TopHud';
import { WorldMap } from './src/components/WorldMap';
import { BottomDock } from './src/components/BottomDock';
import { DiceRollModal } from './src/components/DiceRollModal';
import { NarrativeModal } from './src/components/NarrativeModal';
import { COLORS } from './src/theme';

function tapHaptic(style: Haptics.ImpactFeedbackStyle = Haptics.ImpactFeedbackStyle.Light) {
  if (Platform.OS !== 'web') {
    Haptics.impactAsync(style).catch(() => {});
  }
}

export default function App() {
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [hasSave, setHasSave] = useState(false);
  const [saveToast, setSaveToast] = useState<string | null>(null);
  const [noticeToast, setNoticeToast] = useState<string | null>(null);

  useEffect(() => {
    hasSavedGame().then(setHasSave);
  }, []);

  const flashNotice = useCallback((msg: string) => {
    setNoticeToast(msg);
    setTimeout(() => {
      setNoticeToast((prev) => (prev === msg ? null : prev));
    }, 2200);
  }, []);

  // RimWorld real-time colony simulation loop
  useEffect(() => {
    if (
      !gameState ||
      gameState.speed === 0 ||
      gameState.combat.active ||
      gameState.activeEvent ||
      gameState.pendingDiceRoll ||
      gameState.isGameOver
    ) {
      return;
    }

    const intervalMs = gameState.speed === 2 ? 420 : 850;
    const timer = setInterval(() => {
      setGameState((prev) => {
        if (!prev || prev.combat.active || prev.activeEvent || prev.speed === 0) return prev;
        let next = stepColonyTick(prev);
        if (next.ticksElapsed >= next.nextEventTick) {
          next = {
            ...next,
            nextEventTick: next.ticksElapsed + 26 + Math.floor(Math.random() * 14),
          };
          next = triggerStorytellerEvent(next);
        }
        return next;
      });
    }, intervalMs);

    return () => clearInterval(timer);
  }, [
    gameState?.speed,
    gameState?.combat.active,
    Boolean(gameState?.activeEvent),
    Boolean(gameState?.pendingDiceRoll),
    gameState?.isGameOver,
  ]);

  // BG3 Enemy AI turn runner
  useEffect(() => {
    if (!gameState || !gameState.combat.active || gameState.pendingDiceRoll) return;
    const active = getActiveCombatant(gameState);
    if (!active || !active.participant.isEnemy) return;

    const timer = setTimeout(() => {
      setGameState((prev) => (prev && prev.combat.active ? runEnemyTurn(prev) : prev));
    }, 550);

    return () => clearTimeout(timer);
  }, [
    gameState?.combat.active,
    gameState?.combat.currentTurnIndex,
    gameState?.combat.round,
    Boolean(gameState?.pendingDiceRoll),
  ]);

  const handleNewGame = useCallback((colonyName: string, difficulty: Difficulty) => {
    tapHaptic(Haptics.ImpactFeedbackStyle.Medium);
    setGameState(createInitialGameState(colonyName, difficulty));
  }, []);

  const handleContinue = useCallback(async () => {
    tapHaptic(Haptics.ImpactFeedbackStyle.Medium);
    const loaded = await loadGameState();
    if (loaded) {
      setGameState(loaded);
    } else {
      flashNotice('Saved colony could not be loaded.');
    }
  }, [flashNotice]);

  const handleSaveGame = useCallback(async () => {
    if (!gameState) return;
    const ok = await saveGameState(gameState);
    setHasSave(ok);
    setSaveToast(ok ? '✓ Saved!' : 'Save Failed');
    setTimeout(() => setSaveToast(null), 1600);
  }, [gameState]);

  const handleExitToTitle = useCallback(async () => {
    if (gameState && !gameState.isGameOver) {
      await saveGameState(gameState);
      setHasSave(true);
    }
    setGameState(null);
  }, [gameState]);

  const handleTilePress = useCallback(
    (x: number, y: number) => {
      if (!gameState) return;

      // 1. Tactical Combat interactions
      if (gameState.combat.active) {
        const active = getActiveCombatant(gameState);
        if (!active || active.participant.isEnemy || !active.colonist) return;

        const col = active.colonist;
        const ability = col.abilities.find(
          (a) => a.id === gameState.combat.selectedAbilityId
        );
        const enemyAtTile = gameState.enemies.find(
          (e) => e.isAlive && e.x === x && e.y === y
        );
        const allyAtTile = gameState.colonists.find((c) => c.x === x && c.y === y);

        // Execute selected ability if tapping an appropriate target
        if (
          ability &&
          ((ability.targetType === 'enemy' && enemyAtTile) ||
            (ability.targetType === 'ally' && allyAtTile) ||
            ability.targetType === 'tile_aoe')
        ) {
          const res = executeCombatAbility(gameState, ability, x, y);
          if (res.error) {
            flashNotice(res.error);
          } else {
            tapHaptic(Haptics.ImpactFeedbackStyle.Heavy);
            setGameState(res.state);
          }
          return;
        }

        // Otherwise attempt tactical movement
        const moved = moveActiveColonist(gameState, x, y);
        if (moved !== gameState) {
          tapHaptic(Haptics.ImpactFeedbackStyle.Light);
          setGameState(moved);
        }
        return;
      }

      // 2. Colony Build Placement mode
      if (gameState.buildPlacementType) {
        const res = placeBuildingBlueprint(
          gameState,
          gameState.buildPlacementType,
          x,
          y
        );
        if (res.ok) {
          tapHaptic(Haptics.ImpactFeedbackStyle.Medium);
          setGameState(res.state);
        } else if (res.reason) {
          flashNotice(res.reason);
        }
        return;
      }

      // 3. Select a colonist if tapping their tile
      const tappedCol = gameState.colonists.find((c) => c.x === x && c.y === y);
      if (tappedCol) {
        tapHaptic(Haptics.ImpactFeedbackStyle.Light);
        setGameState((prev) =>
          prev ? { ...prev, selectedColonistId: tappedCol.id } : prev
        );
      }
    },
    [gameState, flashNotice]
  );

  const handleSelectAbility = useCallback(
    (ability: CombatAbility) => {
      if (!gameState || !gameState.combat.active) return;
      const active = getActiveCombatant(gameState);
      if (!active || active.participant.isEnemy || !active.colonist) return;

      if (ability.targetType === 'self') {
        const res = executeCombatAbility(
          gameState,
          ability,
          active.colonist.x,
          active.colonist.y
        );
        if (res.error) flashNotice(res.error);
        else {
          tapHaptic(Haptics.ImpactFeedbackStyle.Medium);
          setGameState(res.state);
        }
        return;
      }

      tapHaptic(Haptics.ImpactFeedbackStyle.Light);
      setGameState((prev) =>
        prev
          ? {
              ...prev,
              combat: { ...prev.combat, selectedAbilityId: ability.id },
            }
          : prev
      );
    },
    [gameState, flashNotice]
  );

  const handleSetSpeed = useCallback((speed: GameSpeed) => {
    setGameState((prev) => (prev ? { ...prev, speed } : prev));
  }, []);

  const handleToggleWork = useCallback((colonistId: string, work: WorkType) => {
    tapHaptic(Haptics.ImpactFeedbackStyle.Light);
    setGameState((prev) => (prev ? toggleColonistWork(prev, colonistId, work) : prev));
  }, []);

  const handleSelectBuildType = useCallback((type: BuildingType | null) => {
    setGameState((prev) => (prev ? { ...prev, buildPlacementType: type } : prev));
  }, []);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <StatusBar style="light" />
        {!gameState ? (
          <TitleScreen
            hasSave={hasSave}
            onNewGame={handleNewGame}
            onContinue={handleContinue}
          />
        ) : (
          <View style={styles.gameContainer}>
            <TopHud
              state={gameState}
              onSetSpeed={handleSetSpeed}
              onExitToTitle={handleExitToTitle}
            />

            <WorldMap state={gameState} onTilePress={handleTilePress} />

            {noticeToast && (
              <View style={styles.toast}>
                <Text style={styles.toastText}>{noticeToast}</Text>
              </View>
            )}

            <BottomDock
              state={gameState}
              onSelectColonist={(id) =>
                setGameState((prev) => (prev ? { ...prev, selectedColonistId: id } : prev))
              }
              onToggleWork={handleToggleWork}
              onSelectBuildType={handleSelectBuildType}
              onSelectAbility={handleSelectAbility}
              onEndTurn={() => {
                tapHaptic(Haptics.ImpactFeedbackStyle.Light);
                setGameState((prev) => (prev ? advanceCombatTurn(prev) : prev));
              }}
              onTriggerEvent={() => {
                tapHaptic(Haptics.ImpactFeedbackStyle.Medium);
                setGameState((prev) => (prev ? triggerStorytellerEvent(prev) : prev));
              }}
              onTriggerRaid={() => {
                tapHaptic(Haptics.ImpactFeedbackStyle.Heavy);
                setGameState((prev) =>
                  prev ? startCombatEncounter(prev, 'Frontier Hollow Raid') : prev
                );
              }}
              onSaveGame={handleSaveGame}
              saveToast={saveToast}
            />

            <NarrativeModal
              state={gameState}
              onSelectChoice={(choiceId) => {
                tapHaptic(Haptics.ImpactFeedbackStyle.Medium);
                setGameState((prev) => (prev ? selectNarrativeChoice(prev, choiceId) : prev));
              }}
              onDismiss={() =>
                setGameState((prev) => (prev ? dismissNarrativeEvent(prev) : prev))
              }
            />

            <DiceRollModal
              roll={gameState.pendingDiceRoll}
              inspirationCount={gameState.inspiration}
              onConfirm={() => {
                tapHaptic(Haptics.ImpactFeedbackStyle.Light);
                setGameState((prev) => (prev ? confirmDiceRoll(prev) : prev));
              }}
              onRerollInspiration={() => {
                tapHaptic(Haptics.ImpactFeedbackStyle.Heavy);
                setGameState((prev) => (prev ? rerollWithInspiration(prev) : prev));
              }}
            />

            <Modal visible={gameState.isGameOver} transparent animationType="fade">
              <View style={styles.gameOverBackdrop}>
                <View style={styles.gameOverCard}>
                  <Text style={styles.gameOverTitle}>THE HEARTH HAS DIED</Text>
                  <Text style={styles.gameOverBody}>
                    {gameState.gameOverReason ?? 'Your colony has fallen to the Hollow.'}
                  </Text>
                  <Pressable
                    style={styles.gameOverBtn}
                    onPress={() => setGameState(null)}
                  >
                    <Text style={styles.gameOverBtnText}>Return to Title</Text>
                  </Pressable>
                </View>
              </View>
            </Modal>
          </View>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  gameContainer: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  toast: {
    position: 'absolute',
    top: 108,
    alignSelf: 'center',
    backgroundColor: 'rgba(23, 19, 26, 0.96)',
    borderWidth: 1,
    borderColor: COLORS.gold,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 7,
    zIndex: 50,
  },
  toastText: {
    color: COLORS.gold,
    fontWeight: '700',
    fontSize: 12,
  },
  gameOverBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 4, 8, 0.88)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  gameOverCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#1B1014',
    borderWidth: 1.5,
    borderColor: COLORS.crimson,
    borderRadius: 16,
    padding: 22,
    alignItems: 'center',
    gap: 12,
  },
  gameOverTitle: {
    color: COLORS.crimson,
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: 1.5,
  },
  gameOverBody: {
    color: COLORS.text,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  gameOverBtn: {
    marginTop: 6,
    backgroundColor: COLORS.ember,
    borderRadius: 10,
    paddingHorizontal: 22,
    paddingVertical: 12,
  },
  gameOverBtnText: {
    color: '#FFF',
    fontWeight: '800',
    fontSize: 14,
  },
});
