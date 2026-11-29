import { UnlockMethod } from './unlocks/unlock-method';
import { FamiliarPassiveUpgradeType } from './monsters/monster.model';

export interface EssenceShopItem {
  id: string;
  name: string;
  description: string;
  effectType: EssenceShopEffectType;
  effectValue: number;
  /** percent : bonus en % qui grossit avec le niveau. flat : essence ajoutée par niveau. */
  secondaryEssenceMode?: 'percent' | 'flat';
  /** Multiplicateur d'essence du premier niveau (1,08 = +8 %). Ignoré en mode flat. */
  secondaryEssenceMultiplier?: number;
  /** Essence ajoutée par niveau quand secondaryEssenceMode vaut flat. */
  secondaryEssenceFlat?: number;
  /** Renforce un passif de familier. Le pourcentage grossit aussi avec le niveau. */
  passiveUpgrade?: {
    upgradeId: string;
    type: FamiliarPassiveUpgradeType;
    perLevel: number;
  };
  basePrice: number;
  priceGrowth: number;
  price: number;
  level: number;
  imageUrl?: string;
  bought: boolean;
  /** Conditions cumulables nécessaires pour afficher/acheter l'item. */
  unlockMethod?: UnlockMethod;
}

export type EssenceShopEffectType =
  | 'spawnRate'
  | 'essence'
  | 'hp'
  | 'time'
  | 'passive';

/** Poids cumulé d'un bonus en % : le niveau n ajoute n fois le bonus du premier niveau. */
export function scaledLevelWeight(level: number): number {
  return level * (level + 1) / 2;
}

/** Points de pourcentage déjà obtenus. Au niveau 0, aperçu du premier achat. */
export function totalPercentAdded(multiplier: number, level: number): number {
  const weight = level <= 0 ? 1 : scaledLevelWeight(level);
  return Math.round((multiplier - 1) * weight * 100);
}

/** Pourcentage linéaire : un niveau ajoute une fois le bonus, sans cumul triangulaire. */
export function linearPercentAdded(multiplier: number, level: number): number {
  const steps = Math.max(1, level);
  return Math.round((multiplier - 1) * steps * 100);
}
