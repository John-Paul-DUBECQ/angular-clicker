import { UnlockMethod } from '../unlocks/unlock-method';
import { UnlockUpgrade } from '../unlocks/unlock-upgrade';
import { VESSEL_WORKER_INDEX } from '../unlocks/vessel';
import { DishDefinition, dishUpgradeId } from './dish.model';
import { explorerLevelUnlock } from './kitchen-unlock';

function workerLevel(workerIndex: number, level: number, description: string): UnlockMethod {
  return UnlockMethod.custom(
    (context) => (context.getWorkerLevel(workerIndex) ?? 0) >= level,
    description,
    [{ workerIndex, level }]
  );
}

/**
 * Recettes. Un futur plat s'ajoute ici, avec son `unlockMethod`
 * et un `kind` déjà branché — ou un nouveau kind, voir `dish.model.ts`.
 */
export const LIST_DISH: DishDefinition[] = [
  {
    id: 'ragout-de-mosh',
    name: 'Ragoût de Mosh',
    description: 'Ce ragoût se prépare uniquement avec des morceaux de choix. La cuisson lente sublime la saveur de la viande.',
    ingredients: [
      { resourceId: 'bait', amount: 1 },
      { resourceId: 'mosh-tail', amount: 2 },
      { resourceId: 'detritus', amount: 2 },
      { resourceId: 'cargo-scrap', amount: 3 },
    ],
    effects: [
      UnlockUpgrade.temporary(dishUpgradeId('ragout-de-mosh'), 'monsterSpawnRateMultiplier', 0.25, 60),
    ],
    tags: ['Monstres'],
    baseDurationSeconds: 60,
    unlockMethod: explorerLevelUnlock(60),
    imageUrl: 'assets/img/Food/RagoutMosh.png',
  },
  {
    id: 'queue-grillee',
    name: 'Queue grillée',
    description: 'La queue des mosh est, à notre connaissance, d\'aucune utilité. Autant qu\'elle serve à quelque chose.',
    ingredients: [
      { resourceId: 'mosh-paw', amount: 3 },
      { resourceId: 'mosh-tooth', amount: 2 },
      { resourceId: 'mosh-tail', amount: 3 },
    ],
    effects: [
      UnlockUpgrade.temporary(dishUpgradeId('queue-grillee'), 'resourceDropMultiplier', 0.3, 45),
    ],
    tags: ['Ressources'],
    baseDurationSeconds: 45,
    unlockMethod: explorerLevelUnlock(70),
    imageUrl: 'assets/img/shadocks/mosh.png',
  },
  {
    id: 'space-cowboy',
    name: 'Space Cowboy',
    description: 'Un plat typique du siècle dernier; Et il aurait dû y rester.',
    ingredients: [
      { resourceId: 'food', amount: 2 },
      { resourceId: 'cargo-scrap', amount: 5 },
      { resourceId: 'hunter-beacon', amount: 1 },
      { resourceId: 'piyoko', amount: 1 },
    ],
    effects: [
      UnlockUpgrade.temporary(dishUpgradeId('space-cowboy'), 'damageMultiplier', 1.5, 40),
    ],
    tags: ['Combat'],
    baseDurationSeconds: 40,
    unlockMethod: explorerLevelUnlock(85),
  },
  
  {
    id: 'hollandais-volant',
    name: 'Hollandais volant',
    description: 'Plat nommé en référence au célèbre bâteau fantôme.',
    ingredients: [
      { resourceId: 'gribouy-ink', amount: 2 },
      { resourceId: 'food', amount: 1 },
    ],
    effects: [
      UnlockUpgrade.temporary(dishUpgradeId('hollandais-volant'), 'criticalChance', 0.05, 35),
      UnlockUpgrade.temporary(dishUpgradeId('hollandais-volant'), 'criticalDamage', 0.25, 35),
    ],
    tags: ['Combat'],
    baseDurationSeconds: 35,
    unlockMethod: explorerLevelUnlock(110),
  },
  // {
  //   id: 'gamelle-du-voyageur',
  //   name: 'Gamelle du voyageur',
  //   description: 'Un repas de route. Les expéditions et les pièges repartent plus vite.',
  //   ingredients: [
  //     { resourceId: 'food', amount: 2 },
  //     { resourceId: 'trap', amount: 1 },
  //     { resourceId: 'bait', amount: 1 },
  //   ],
  //   effects: [{ kind: 'adventure-cooldown', baseValue: 0.25 }],
  //   tags: ['Aventures'],
  //   baseDurationSeconds: 90,
  //   unlockMethod: explorerLevelUnlock(75),
  // },
  // {
  //   id: 'tourte-aux-tickets',
  //   name: 'Tourte aux tickets',
  //   description: 'Personne ne sait ce qu\'il y a dedans. Les missions paient mieux.',
  //   ingredients: [
  //     { resourceId: 'food', amount: 2 },
  //     { resourceId: 'detritus', amount: 1 },
  //   ],
  //   effects: [{ kind: 'ticket-reward', baseValue: 0.5 }],
  //   tags: ['Missions'],
  //   baseDurationSeconds: 60,
  //   unlockMethod: explorerLevelUnlock(70),
  // },
  // {
  //   id: 'bouillabaisse',
  //   name: 'Bouillabaisse',
  //   description: 'Le fond de mer, réduit jusqu\'à l\'essence.',
  //   ingredients: [
  //     { resourceId: 'sea-food', amount: 3 },
  //     { resourceId: 'shell', amount: 1 },
  //     { resourceId: 'mermaid-tail', amount: 1 },
  //   ],
  //   effects: [{ kind: 'essence-drop', baseValue: 0.4 }],
  //   tags: ['Essence'],
  //   baseDurationSeconds: 50,
  //   unlockMethod: explorerLevelUnlock(80),
  // },
  // {
  //   id: 'ration-de-chasseur',
  //   name: 'Ration de chasseur',
  //   description: 'Une conserve métallique. Les vaisseaux se montrent plus souvent.',
  //   ingredients: [
  //     { resourceId: 'cargo-scrap', amount: 2 },
  //     { resourceId: 'hunter-beacon', amount: 1 },
  //   ],
  //   effects: [{ kind: 'vessel-spawn-rate', baseValue: 0.3 }],
  //   tags: ['Vaisseaux'],
  //   baseDurationSeconds: 50,
  //   unlockMethod: UnlockMethod.all(
  //     explorerLevelUnlock(60),
  //     workerLevel(VESSEL_WORKER_INDEX, 10, 'Géomètre niveau 10')
  //   ),
  // },
  // {
  //   id: 'dessert-de-la-chance',
  //   name: 'Dessert de la chance',
  //   description: 'Chaque point de chance ajoute 0,01 % à la chance de coffre et multiplie les gains de la loterie.',
  //   ingredients: [
  //     { resourceId: 'peji-tongue', amount: 1 },
  //     { resourceId: 'mosh-tooth', amount: 2 },
  //     { resourceId: 'bulb', amount: 1 },
  //   ],
  //   effects: [{ kind: 'luck', baseValue: 8 }],
  //   tags: ['Chance'],
  //   baseDurationSeconds: 120,
  //   unlockMethod: explorerLevelUnlock(90),
  // },
];
