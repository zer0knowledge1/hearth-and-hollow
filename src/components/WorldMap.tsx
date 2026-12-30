import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { GameState } from '../engine/types';
import { BUILDING_DEFS } from '../engine/buildings';
import { chebyshevDist } from '../engine/pathfinding';
import { getActiveCombatant } from '../engine/combatSim';
import { COLORS, TERRAIN_COLORS } from '../theme';

interface WorldMapProps {
  state: GameState;
  onTilePress: (x: number, y: number) => void;
}

const TERRAIN_GLYPH: Record<string, string> = {
  forest: '🌲',
  iron_vein: '⛏️',
  stone: '🪨',
  ruin: '🏛️',
  marsh: '🌫️',
  water: '〰️',
};

export function WorldMap({ state, onTilePress }: WorldMapProps) {
  const [tileSize, setTileSize] = useState(40);

  const activeCombatant = useMemo(() => getActiveCombatant(state), [state]);
  const activeCol = activeCombatant?.colonist ?? null;
  const selectedAbility = useMemo(() => {
    if (!activeCol || !state.combat.selectedAbilityId) return null;
    return activeCol.abilities.find((a) => a.id === state.combat.selectedAbilityId) ?? null;
  }, [activeCol, state.combat.selectedAbilityId]);

  const reachableSet = useMemo(() => {
    const s = new Set<string>();
    for (const p of state.combat.reachableTiles) {
      s.add(`${p.x},${p.y}`);
    }
    return s;
  }, [state.combat.reachableTiles]);

  const colonistByTile = useMemo(() => {
    const map = new Map<string, (typeof state.colonists)[number]>();
    for (const c of state.colonists) {
      map.set(`${c.x},${c.y}`, c);
    }
    return map;
  }, [state.colonists]);

  const enemyByTile = useMemo(() => {
    const map = new Map<string, (typeof state.enemies)[number]>();
    for (const e of state.enemies) {
      if (e.isAlive) map.set(`${e.x},${e.y}`, e);
    }
    return map;
  }, [state.enemies]);

  const isNight = state.timePhase === 'Blood Moon';
  const isDusk = state.timePhase === 'Dusk';

  return (
    <View style={styles.wrapper}>
      {/* Floating Zoom & Placement Banner */}
      <View style={styles.overlayTop} pointerEvents="box-none">
        {state.buildPlacementType ? (
          <View style={styles.bannerGold}>
            <Text style={styles.bannerText}>
              Tap any tile to place {BUILDING_DEFS[state.buildPlacementType].name}
            </Text>
          </View>
        ) : state.combat.active && state.combat.combatLog[0] ? (
          <View style={styles.bannerCombat}>
            <Text style={styles.bannerText} numberOfLines={1}>
              {state.combat.combatLog[0]}
            </Text>
          </View>
        ) : (
          <View />
        )}

        <View style={styles.zoomControls}>
          <Pressable
            onPress={() => setTileSize((s) => Math.min(54, s + 6))}
            style={styles.zoomBtn}
          >
            <Text style={styles.zoomText}>+</Text>
          </Pressable>
          <Pressable
            onPress={() => setTileSize((s) => Math.max(28, s - 6))}
            style={styles.zoomBtn}
          >
            <Text style={styles.zoomText}>−</Text>
          </Pressable>
        </View>
      </View>

      {/* Scrollable 2D Panning Map */}
      <ScrollView
        style={styles.scrollOuter}
        contentContainerStyle={styles.scrollInner}
        maximumZoomScale={2}
        minimumZoomScale={0.7}
      >
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View
            style={[
              styles.grid,
              {
                width: state.mapWidth * tileSize,
                height: state.mapHeight * tileSize,
              },
            ]}
          >
            {state.tiles.map((row, y) => (
              <View key={`row_${y}`} style={styles.row}>
                {row.map((tile, x) => {
                  const key = `${x},${y}`;
                  const building = tile.buildingId ? state.buildings[tile.buildingId] : null;
                  const col = colonistByTile.get(key);
                  const enemy = enemyByTile.get(key);

                  const isReachable = state.combat.active && reachableSet.has(key);
                  const inAbilityRange =
                    state.combat.active &&
                    activeCol &&
                    selectedAbility &&
                    selectedAbility.targetType !== 'self' &&
                    chebyshevDist(activeCol.x, activeCol.y, x, y) <= selectedAbility.range &&
                    !(activeCol.x === x && activeCol.y === y);

                  const isSelectedCol = col && col.id === state.selectedColonistId;

                  return (
                    <Pressable
                      key={key}
                      onPress={() => onTilePress(x, y)}
                      style={[
                        styles.tile,
                        {
                          width: tileSize,
                          height: tileSize,
                          backgroundColor: TERRAIN_COLORS[tile.terrain],
                        },
                        isReachable && styles.tileReachable,
                        inAbilityRange &&
                          (enemy || selectedAbility?.targetType === 'tile_aoe') &&
                          styles.tileAttackRange,
                        inAbilityRange &&
                          selectedAbility?.targetType === 'ally' &&
                          col &&
                          styles.tileHealRange,
                        tile.burningTurns > 0 && styles.tileBurning,
                        isSelectedCol && styles.tileSelected,
                      ]}
                    >
                      {/* Terrain or Building */}
                      {building ? (
                        <View style={styles.buildingWrap}>
                          <Text
                            style={[
                              styles.glyph,
                              { fontSize: tileSize * 0.48 },
                              !building.isComplete && styles.blueprintOpacity,
                            ]}
                          >
                            {BUILDING_DEFS[building.type].icon}
                          </Text>
                          {!building.isComplete && (
                            <View style={styles.progressBarBg}>
                              <View
                                style={[
                                  styles.progressBarFill,
                                  {
                                    width: `${Math.round(
                                      (building.progress / building.workRequired) * 100
                                    )}%`,
                                  },
                                ]}
                              />
                            </View>
                          )}
                        </View>
                      ) : TERRAIN_GLYPH[tile.terrain] ? (
                        <Text
                          style={[
                            styles.terrainGlyph,
                            { fontSize: tileSize * 0.44 },
                          ]}
                        >
                          {TERRAIN_GLYPH[tile.terrain]}
                        </Text>
                      ) : null}

                      {/* Burning fire overlay */}
                      {tile.burningTurns > 0 && (
                        <Text style={[styles.fireOverlay, { fontSize: tileSize * 0.36 }]}>
                          🔥
                        </Text>
                      )}

                      {/* Colonist Token */}
                      {col && (
                        <View
                          style={[
                            styles.unitToken,
                            {
                              borderColor: col.isDowned
                                ? COLORS.crimson
                                : col.accentColor,
                              width: tileSize * 0.82,
                              height: tileSize * 0.82,
                              borderRadius: tileSize * 0.41,
                            },
                          ]}
                        >
                          <Text style={{ fontSize: tileSize * 0.42 }}>
                            {col.isDowned ? '☠️' : col.avatar}
                          </Text>
                          <View style={styles.hpBarBg}>
                            <View
                              style={[
                                styles.hpBarFill,
                                {
                                  width: `${Math.max(
                                    0,
                                    Math.round((col.hp / col.maxHp) * 100)
                                  )}%`,
                                  backgroundColor:
                                    col.hp / col.maxHp < 0.35
                                      ? COLORS.crimson
                                      : COLORS.emerald,
                                },
                              ]}
                            />
                          </View>
                        </View>
                      )}

                      {/* Enemy Token */}
                      {enemy && (
                        <View
                          style={[
                            styles.unitToken,
                            styles.enemyToken,
                            {
                              width: tileSize * 0.82,
                              height: tileSize * 0.82,
                              borderRadius: tileSize * 0.41,
                            },
                          ]}
                        >
                          <Text style={{ fontSize: tileSize * 0.42 }}>{enemy.icon}</Text>
                          <View style={styles.hpBarBg}>
                            <View
                              style={[
                                styles.hpBarFill,
                                {
                                  width: `${Math.max(
                                    0,
                                    Math.round((enemy.hp / enemy.maxHp) * 100)
                                  )}%`,
                                  backgroundColor: COLORS.crimson,
                                },
                              ]}
                            />
                          </View>
                        </View>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            ))}

            {/* Subtle Blood Moon / Dusk atmosphere tint */}
            {(isNight || isDusk) && (
              <View
                pointerEvents="none"
                style={[
                  StyleSheet.absoluteFill,
                  {
                    backgroundColor: isNight
                      ? 'rgba(42, 8, 22, 0.24)'
                      : 'rgba(60, 28, 12, 0.12)',
                  },
                ]}
              />
            )}
          </View>
        </ScrollView>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    backgroundColor: '#0A080C',
    position: 'relative',
  },
  overlayTop: {
    position: 'absolute',
    top: 8,
    left: 10,
    right: 10,
    zIndex: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  bannerGold: {
    flex: 1,
    backgroundColor: 'rgba(35, 27, 16, 0.92)',
    borderWidth: 1,
    borderColor: COLORS.gold,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  bannerCombat: {
    flex: 1,
    backgroundColor: 'rgba(42, 12, 16, 0.92)',
    borderWidth: 1,
    borderColor: COLORS.crimson,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  bannerText: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '700',
  },
  zoomControls: {
    flexDirection: 'row',
    gap: 6,
  },
  zoomBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: 'rgba(23, 19, 26, 0.92)',
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomText: {
    color: COLORS.gold,
    fontSize: 18,
    fontWeight: '800',
    lineHeight: 20,
  },
  scrollOuter: {
    flex: 1,
  },
  scrollInner: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  grid: {
    borderWidth: 1.5,
    borderColor: COLORS.borderGold,
    borderRadius: 6,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
  },
  tile: {
    borderWidth: 0.5,
    borderColor: 'rgba(255,255,255,0.05)',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  tileReachable: {
    backgroundColor: 'rgba(56, 189, 248, 0.24)',
    borderColor: 'rgba(56, 189, 248, 0.65)',
  },
  tileAttackRange: {
    backgroundColor: 'rgba(220, 38, 38, 0.34)',
    borderColor: COLORS.crimson,
    borderWidth: 1,
  },
  tileHealRange: {
    backgroundColor: 'rgba(16, 185, 129, 0.30)',
    borderColor: COLORS.emerald,
    borderWidth: 1,
  },
  tileBurning: {
    borderColor: COLORS.ember,
    borderWidth: 1,
  },
  tileSelected: {
    borderColor: COLORS.gold,
    borderWidth: 1.5,
  },
  buildingWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    height: '100%',
  },
  glyph: {
    textAlign: 'center',
  },
  terrainGlyph: {
    opacity: 0.85,
  },
  blueprintOpacity: {
    opacity: 0.45,
  },
  progressBarBg: {
    position: 'absolute',
    bottom: 2,
    left: 3,
    right: 3,
    height: 3,
    backgroundColor: 'rgba(0,0,0,0.7)',
    borderRadius: 2,
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: COLORS.gold,
    borderRadius: 2,
  },
  fireOverlay: {
    position: 'absolute',
    top: 1,
    right: 1,
  },
  unitToken: {
    position: 'absolute',
    backgroundColor: 'rgba(15, 12, 18, 0.92)',
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  enemyToken: {
    borderColor: COLORS.crimson,
    backgroundColor: 'rgba(56, 12, 16, 0.92)',
  },
  hpBarBg: {
    position: 'absolute',
    bottom: -3,
    left: 2,
    right: 2,
    height: 4,
    backgroundColor: '#111',
    borderRadius: 2,
    overflow: 'hidden',
  },
  hpBarFill: {
    height: '100%',
  },
});
