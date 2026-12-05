import { UnlockMethod, monsterKillCounter, musicSecondsCounter } from '../unlocks/unlock-method';
import { MINER_WORKER_INDEX, CRITICAL_HIT_LEVEL_REQUIRED } from '../unlocks/critical-hit';
import { SMITH_WORKER_INDEX, STREAK_LEVEL_REQUIRED } from '../unlocks/streak';
import { SUN_WORKER_INDEX, SUN_LEVEL_REQUIRED } from '../unlocks/sun-unlock';
import { POWER_WORKER_INDEX, POWER_LEVEL_REQUIRED } from '../unlocks/power-unlock';
import { MONSTER_WORKER_INDEX, MONSTER_LEVEL_REQUIRED } from '../unlocks/monster-unlock';
import { VESSEL_WORKER_INDEX, VESSEL_LEVEL_REQUIRED } from '../unlocks/vessel';
import { MUSIC_WORKER_INDEX, MUSIC_LEVEL_REQUIRED } from '../music/music.model';
import { FARMER_WORKER_INDEX } from '../monsters/egg.model';
import { HOUSE_LEVEL_REQUIRED } from '../unlocks/house-unlock';
import { ARCHITECT_WORKER_INDEX, PRIME_LEVEL_REQUIRED } from '../unlocks/prime-unlock';
import { EXPLORER_WORKER_INDEX, EXPLORER_LEVEL_REQUIRED } from '../unlocks/explorer-unlock';
import { KITCHEN_EXPLORER_INDEX, KITCHEN_EXPLORER_LEVEL } from '../kitchen/kitchen-unlock';
import { QuestDefinition, QuestReward } from './quest.model';

function reward(clicks: number, extra: Omit<QuestReward, 'clicks'> = {}): QuestReward {
  return { clicks, ...extra };
}

interface MainStep {
  id: string;
  name: string;
  description: string;
  objective: UnlockMethod;
  reward: QuestReward;
}

/** Chaîne des nouvelles fonctionnalités, dans l'ordre, à partir des coups critiques. */
const MAIN_STEPS: MainStep[] = [
  {
    id: 'main-critical-hit',
    name: 'Coups critiques',
    description: 'Le Mineur révèle comment frapper bien plus fort.',
    objective: UnlockMethod.workerLevel(MINER_WORKER_INDEX, CRITICAL_HIT_LEVEL_REQUIRED, 'Recruter le Mineur'),
    reward: reward(500),
  },
  {
    id: 'main-streak',
    name: 'Barre de série',
    description: 'Le Forgeron entretient une série de coups.',
    objective: UnlockMethod.workerLevel(SMITH_WORKER_INDEX, STREAK_LEVEL_REQUIRED, 'Amener le Forgeron au niveau 10'),
    reward: reward(2500),
  },
  {
    id: 'main-sun',
    name: 'Soleil',
    description: 'L\'Astrologue place un soleil en orbite.',
    objective: UnlockMethod.workerLevel(SUN_WORKER_INDEX, SUN_LEVEL_REQUIRED, 'Recruter l\'Astrologue'),
    reward: reward(10000),
  },
  {
    id: 'main-power',
    name: 'Pouvoirs',
    description: 'Le Magicien ouvre la réserve de mana.',
    objective: UnlockMethod.workerLevel(POWER_WORKER_INDEX, POWER_LEVEL_REQUIRED, 'Recruter le Magicien'),
    reward: reward(25000),
  },
  {
    id: 'main-monsters',
    name: 'Monstres',
    description: 'L\'Alchimiste fait apparaître des monstres à la place du clic.',
    objective: UnlockMethod.workerLevel(MONSTER_WORKER_INDEX, MONSTER_LEVEL_REQUIRED, 'Recruter l\'Alchimiste'),
    reward: reward(80000, { essence: 10 }),
  },
  {
    id: 'main-vessels',
    name: 'Vaisseaux',
    description: 'Le Géomètre appelle des vaisseaux qui traversent l\'écran.',
    objective: UnlockMethod.workerLevel(VESSEL_WORKER_INDEX, VESSEL_LEVEL_REQUIRED, 'Recruter le Géomètre'),
    reward: reward(200000),
  },
  {
    id: 'main-music',
    name: 'Musique',
    description: 'Le Magicien apprend à jouer un morceau.',
    objective: UnlockMethod.workerLevel(MUSIC_WORKER_INDEX, MUSIC_LEVEL_REQUIRED, 'Amener le Magicien au niveau 15'),
    reward: reward(350000),
  },
  {
    id: 'main-houses',
    name: 'Maisons',
    description: 'Le Fermier ouvre l\'onglet des maisons.',
    objective: UnlockMethod.workerLevel(FARMER_WORKER_INDEX, HOUSE_LEVEL_REQUIRED, 'Amener le Fermier au niveau 100'),
    reward: reward(500000),
  },
  {
    id: 'main-campaign',
    name: 'Campagne',
    description: 'Les aventures préparées s\'ouvrent.',
    objective: UnlockMethod.workerLevel(EXPLORER_WORKER_INDEX, EXPLORER_LEVEL_REQUIRED, 'Recruter l\'Architecte'),
    reward: reward(1000000, { essence: 25 }),
  },
  {
    id: 'main-primes',
    name: 'Panneau des primes',
    description: 'L\'Architecte affiche des primes dans les missions.',
    objective: UnlockMethod.workerLevel(ARCHITECT_WORKER_INDEX, PRIME_LEVEL_REQUIRED, 'Amener l\'Architecte au niveau 125'),
    reward: reward(2500000, { resources: [{ resourceId: 'ticket', amount: 5 }] }),
  },
  {
    id: 'main-kitchen',
    name: 'Cuisine',
    description: 'L\'Explorateur peut préparer des plats.',
    objective: UnlockMethod.workerLevel(KITCHEN_EXPLORER_INDEX, KITCHEN_EXPLORER_LEVEL, 'Amener l\'Explorateur au niveau 60'),
    reward: reward(5000000, { essence: 40 }),
  },
];

function mainQuests(): QuestDefinition[] {
  let previousId: string | undefined;
  return MAIN_STEPS.map((step) => {
    const quest: QuestDefinition = {
      id: step.id,
      name: step.name,
      description: step.description,
      main: true,
      unlockMethod: previousId ? UnlockMethod.questCompleted(previousId) : undefined,
      objectives: step.objective,
      reward: step.reward,
    };
    previousId = step.id;
    return quest;
  });
}

const PROFILE_QUESTS: QuestDefinition[] = [
  {
    id: 'profile-mosh-hunter',
    name: 'Chasse au Mosh',
    description: 'Le Mosh laisse des trophées à qui insiste.',
    unlockMethod: UnlockMethod.workerLevel(MONSTER_WORKER_INDEX, MONSTER_LEVEL_REQUIRED),
    objectives: UnlockMethod.counter(monsterKillCounter('monster1'), 25, 'Vaincre 25 Mosh'),
    reward: reward(100000, { essence: 15 }),
  },
  {
    id: 'profile-monster-slayer',
    name: 'Extermination',
    description: 'Peu importe la bête, le compte est le même.',
    unlockMethod: UnlockMethod.workerLevel(MONSTER_WORKER_INDEX, MONSTER_LEVEL_REQUIRED),
    objectives: UnlockMethod.monsterKills(100),
    reward: reward(250000, { essence: 30 }),
  },
  {
    id: 'profile-campaign',
    name: 'Paliers de campagne',
    description: 'Chaque aventure remportée une fois compte pour un palier.',
    unlockMethod: UnlockMethod.workerLevel(EXPLORER_WORKER_INDEX, EXPLORER_LEVEL_REQUIRED),
    objectives: UnlockMethod.campaignTiers(3),
    reward: reward(400000, { resources: [{ resourceId: 'ticket', amount: 8 }] }),
  },
  {
    id: 'profile-cook',
    name: 'Brigade',
    description: 'Les plats préparés, pas seulement goûtés.',
    unlockMethod: UnlockMethod.workerLevel(KITCHEN_EXPLORER_INDEX, KITCHEN_EXPLORER_LEVEL),
    objectives: UnlockMethod.dishesCooked(5),
    reward: reward(600000, { essence: 20 }),
  },
  {
    id: 'profile-vessels',
    name: 'Trafic aérien',
    description: 'Chaque vaisseau cliqué compte, quel que soit son type.',
    unlockMethod: UnlockMethod.workerLevel(VESSEL_WORKER_INDEX, VESSEL_LEVEL_REQUIRED),
    objectives: UnlockMethod.vesselsClicked(20),
    reward: reward(300000),
  },
  {
    id: 'profile-music',
    name: 'Répétition',
    description: 'Le temps de jeu de tous les morceaux s\'additionne.',
    unlockMethod: UnlockMethod.workerLevel(MUSIC_WORKER_INDEX, MUSIC_LEVEL_REQUIRED),
    objectives: UnlockMethod.musicMinutes(10),
    reward: reward(450000),
  },
  {
    id: 'profile-song',
    name: 'Cristal lointain',
    description: 'Rester sur ce morceau-là, pas un autre.',
    unlockMethod: UnlockMethod.workerLevel(MUSIC_WORKER_INDEX, MUSIC_LEVEL_REQUIRED),
    objectives: UnlockMethod.counter(
      musicSecondsCounter('cristal'),
      3 * 60,
      'Avoir joué Cristal lointain pendant 3 minutes'
    ),
    reward: reward(200000),
  },
  {
    id: 'profile-hunt-and-cook',
    name: 'Table de chasse',
    description: 'Deux conditions, les deux obligatoires.',
    unlockMethod: UnlockMethod.all(
      UnlockMethod.workerLevel(MONSTER_WORKER_INDEX, MONSTER_LEVEL_REQUIRED),
      UnlockMethod.workerLevel(KITCHEN_EXPLORER_INDEX, KITCHEN_EXPLORER_LEVEL)
    ),
    objectives: UnlockMethod.all(
      UnlockMethod.monsterKills(40),
      UnlockMethod.dishesCooked(2)
    ),
    reward: reward(800000, { essence: 25 }),
  },
  {
    id: 'event-monster-drive',
    name: 'Battue',
    description: 'Le compte repart de zéro au moment où la quête apparaît.',
    unlockMethod: UnlockMethod.workerLevel(MONSTER_WORKER_INDEX, MONSTER_LEVEL_REQUIRED),
    objectives: UnlockMethod.monsterKills(15, 'since-start'),
    reward: reward(120000, { resources: [{ resourceId: 'ticket', amount: 3 }] }),
  },
  {
    id: 'event-service',
    name: 'Service',
    description: 'Trois plats à partir de maintenant, les anciens ne comptent pas.',
    unlockMethod: UnlockMethod.workerLevel(KITCHEN_EXPLORER_INDEX, KITCHEN_EXPLORER_LEVEL),
    objectives: UnlockMethod.dishesCooked(3, 'since-start'),
    reward: reward(350000, { essence: 15 }),
  },
];

export const LIST_QUEST: QuestDefinition[] = [...mainQuests(), ...PROFILE_QUESTS];
