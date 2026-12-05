import { UnlockMethod } from './unlocks/unlock-method';
import { UnlockUpgrade } from './unlocks/unlock-upgrade';

/** Comment la valeur d'un bonus d'essence grandit avec le niveau. */
export type UnlockUpgradeScale = 'level' | 'triangular';

export interface ScaledUnlockUpgrade {
  upgrade: UnlockUpgrade;
  /** level : valeur × niveau. triangular : valeur × n(n+1)/2. */
  scale: UnlockUpgradeScale;
}

export interface EssenceShopItem {
  id: string;
  name: string;
  description: string;
  /** Bonus permanents. La valeur de chaque upgrade est le gain d'un palier, avant l'échelle. */
  unlockUpgrades: ScaledUnlockUpgrade[];
  basePrice: number;
  priceGrowth: number;
  price: number;
  level: number;
  imageUrl?: string;
  bought: boolean;
  /** Conditions cumulables nécessaires pour afficher/acheter l'item. */
  unlockMethod?: UnlockMethod;
}

/** Poids cumulé d'un bonus en % : le niveau n ajoute n fois le bonus du premier niveau. */
export function scaledLevelWeight(level: number): number {
  return level * (level + 1) / 2;
}

/** Valeur déjà obtenue, échelle comprise. Au niveau 0, le total est nul. */
export function scaledUpgradeTotal(entry: ScaledUnlockUpgrade, level: number): number {
  if (level <= 0) return 0;
  const steps = entry.scale === 'triangular' ? scaledLevelWeight(level) : level;
  return entry.upgrade.value * steps;
}
