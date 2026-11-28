import { Monster } from '../../monsters/monster.model';
import { ResourceReward } from '../../resource';
import { UnlockMethod } from '../../unlocks/unlock-method';

/** Type de récompense au clic sur un vaisseau. Null : seulement les ressources. */
export type VesselRewardType = 'clicks' | 'tempBonus' | 'spawnMonster';

/** Vaisseau qui traverse l'écran (gauche → droite). Clic = récompense (or, buff temporaire, ou spawn mob). */
export interface Vessel {
  id: string;
  name: string;
  description: string;
  imageUrl?: string;
  doesAppearInGame: boolean;
  /** Poids pour le tirage au sort (comme probabilityToSpawn). */
  probabilityToSpawn?: number;
  /** Vitesse de déplacement en % de la largeur par seconde (défaut 25). */
  speed?: number;
  /** Type de récompense au clic. Null : le clic ne donne que les ressources. */
  rewardType: VesselRewardType | null;
  unlockMethod?: UnlockMethod;
  /** Pour 'clicks' : montant en or (ou facteur × prod base). Pour 'tempBonus' : durée en secondes (mult x2 fixe). Pour 'spawnMonster' : ignoré (utilise probabilityToSpawnMonster). */
  rewardValue?: number;
  /** Chance 0–1 de faire apparaître un mob spécial au clic (pour rewardType 'spawnMonster'). */
  probabilityToSpawnMonster?: number;
  /** Ressource propre au vaisseau, obtenue lorsqu'on clique dessus. */
  resourceReward?: ResourceReward[];
  /** Monstre à faire spawner (optionnel, sinon spawn normal). */
  monster?: Monster | null;
}
  