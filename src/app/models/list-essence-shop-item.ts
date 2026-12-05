import { EssenceShopItem } from './essence-shop-item';
import { UnlockUpgrade } from './unlocks/unlock-upgrade';

function level(upgrade: UnlockUpgrade): EssenceShopItem['unlockUpgrades'][number] {
  return { upgrade, scale: 'level' };
}

function triangular(upgrade: UnlockUpgrade): EssenceShopItem['unlockUpgrades'][number] {
  return { upgrade, scale: 'triangular' };
}

export const listEssenceShopItem: EssenceShopItem[] = [
  {
    id: 'spawn-more-less-loot',
    name: 'Appât spectral',
    description: 'Les monstres apparaissent plus souvent, mais leur butin d’essence baisse.',
    unlockUpgrades: [
      level(UnlockUpgrade.permanent('monster', 'spawn-rate', 0.01)),
      triangular(UnlockUpgrade.permanent('monster', 'essence', -0.06)),
    ],
    basePrice: 25,
    priceGrowth: 1.25,
    price: 10,
    level: 0,
    bought: false,
  },
  {
    id: 'spawn-less-more-loot',
    name: 'Brume d’éther',
    description: 'Les monstres apparaissent moins souvent, mais rapportent plus d’essence.',
    unlockUpgrades: [
      level(UnlockUpgrade.permanent('monster', 'spawn-rate', -0.02)),
      triangular(UnlockUpgrade.permanent('monster', 'essence', 0.06)),
    ],
    basePrice: 25,
    priceGrowth: 1.25,
    price: 35,
    level: 0,
    bought: false,
  },
  {
    id: 'more-hp-more-loot',
    name: 'Carapace vorace',
    description: 'Les monstres ont plus de vie 10%. Chaque niveau ajoute de l’essence, sans pourcentage.',
    unlockUpgrades: [
      level(UnlockUpgrade.permanent('monster', 'hp', 0.10)),
      level(UnlockUpgrade.permanent('monster', 'essence-flat', 3)),
    ],
    basePrice: 50,
    priceGrowth: 1.35,
    price: 50,
    level: 0,
    bought: false,
  },
  {
    id: 'less-hp-less-loot',
    name: 'Faim artificielle',
    description: 'Les monstres ont moins de vie, et rapportent moins d’essence.',
    unlockUpgrades: [
      level(UnlockUpgrade.permanent('monster', 'hp', -0.10)),
      triangular(UnlockUpgrade.permanent('monster', 'essence', -0.01)),
    ],
    basePrice: 45,
    priceGrowth: 1.35,
    price: 45,
    level: 0,
    bought: false,
  },
  {
    id: 'less-time-more-loot',
    name: 'Sablier brisé',
    description: 'Le temps pour tuer l’ennemi baisse, et son essence augmente.',
    unlockUpgrades: [
      level(UnlockUpgrade.permanent('monster', 'time', -0.08)),
      triangular(UnlockUpgrade.permanent('monster', 'essence', 0.05)),
    ],
    basePrice: 65,
    priceGrowth: 1.35,
    price: 65,
    level: 0,
    bought: false,
  },
  {
    id: 'more-time-less-loot',
    name: 'Sablier généreux',
    description: 'Le temps pour tuer l’ennemi augmente, mais son essence baisse.',
    unlockUpgrades: [
      level(UnlockUpgrade.permanent('monster', 'time', 0.11)),
      triangular(UnlockUpgrade.permanent('monster', 'essence', -0.02)),
    ],
    basePrice: 55,
    priceGrowth: 1.35,
    price: 55,
    level: 0,
    bought: false,
  },
];
