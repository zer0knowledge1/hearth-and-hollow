import AsyncStorage from '@react-native-async-storage/async-storage';
import { GameState } from './types';

const SAVE_KEY = '@hearth_and_hollow_save_v1';

export async function saveGameState(state: GameState): Promise<boolean> {
  try {
    const serialized = JSON.stringify(state);
    await AsyncStorage.setItem(SAVE_KEY, serialized);
    return true;
  } catch {
    return false;
  }
}

export async function loadGameState(): Promise<GameState | null> {
  try {
    const raw = await AsyncStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GameState;
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.tiles)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function hasSavedGame(): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(SAVE_KEY);
    return raw !== null;
  } catch {
    return false;
  }
}

export async function clearSavedGame(): Promise<void> {
  try {
    await AsyncStorage.removeItem(SAVE_KEY);
  } catch {
    // ignore storage errors
  }
}
