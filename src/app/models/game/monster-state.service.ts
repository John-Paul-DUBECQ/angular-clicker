import { Injectable, Optional } from '@angular/core';
import { WorkerAutoData } from '../worker-auto-model';
import { Monster } from '../monsters/monster.model';
import { listMonster } from '../monsters/list-monster';
import { isMonsterUnlocked, MONSTER_WORKER_INDEX } from '../unlocks/monster-unlock';
import { UnlockContext } from '../unlocks/unlock-method';
import { ResourcesService } from './resources.service';
import { GetShopMultiplierForWorker, WorkerStateService } from './worker-state.service';
import { MonsterRewardNotificationService } from './monster-reward-notification.service';
import { EssenceShopStateService } from './essence-shop-state.service';
import { ResourceReward } from '../resource';
import { listPlannedCombat } from '../monsters/list-planned-combat';
import {
  PlannedCombat,
  PlannedCombatEnemy,
  PlannedCombatHealthBars,
  PlannedCombatView,
} from '../monsters/planned-combat.model';
import {
  biomeOfZone,
  isMonsterBiomeId,
  isMonsterZoneId,
  MONSTER_BIOMES,
  MONSTER_ZONES,
  MonsterBiomeId,
  MonsterZoneId,
} from '../monsters/monster-biome.model';
import { EXPLORER_WORKER_INDEX, isExplorerUnlocked } from '../unlocks/explorer-unlock';
import { UnlockUpgradeService } from './unlock-upgrade.service';
import { MissionStateService } from './mission-state.service';
import { LotteryStateService } from './lottery-state.service';
import { KitchenStateService } from '../kitchen/kitchen-state.service';
import { emptyKitchenModifiers, scaleResourceAmount } from '../kitchen/dish.model';
import { PrimeStateService } from '../primes/prime-state.service';
import { PRIME_HP_PER_SECOND_MAX, PRIME_HP_PER_SECOND_MIN } from '../primes/prime.model';

/** Référence de difficulté pour calculer les récompenses selon les PV vaincus. */
const MONSTER_HP_BASE_SECONDS = 12;
/** Borne min/max du multiplicateur de PV des monstres normaux. */
const MONSTER_HP_MULT_MIN = 1.5;
const MONSTER_HP_MULT_MAX = 3.2;
/** Temps imparti : aléatoire entre ces deux valeurs (secondes). */
const MONSTER_TIME_LIMIT_MIN_SECONDS = 18;
const MONSTER_TIME_LIMIT_MAX_SECONDS = 42;
/** 1 chance sur BOSS_CHANCE = spawn "DANGER BOSS" (plus dur). */
const BOSS_CHANCE = 10;
/** Boss : PV et temps plus extrêmes. */
const BOSS_HP_MULT_MIN = 2.2;
const BOSS_HP_MULT_MAX = 3.5;
const BOSS_TIME_MIN_SECONDS = 15;
const BOSS_TIME_MAX_SECONDS = 28;
/** Récompense or de base (secondes de prod) ; scale avec difficulté de l’encounter. */
const MONSTER_KILL_REWARD_BASE_SECONDS = 45;
/** Base essence ; scale avec difficulté (temps restant + dureté encounter). */
const MONSTER_ESSENCE_BASE = 1;
const ENCOUNTER_FILL_SECONDS = 70;
const TICKS_PER_SECOND = 10;

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export interface CurrentMonsterView {
  monsterId: string;
  name: string;
  imageUrl?: string;
  currentHp: number;
  maxHp: number;
  healthBars?: {
    current: PlannedCombatHealthBars;
    max: PlannedCombatHealthBars;
  };
  timeLimitSeconds: number;
  remainingSeconds: number;
  damageMode?: PlannedCombat['damageMode'];
  plannedCombatEnemyNumber?: number;
  plannedCombatEnemyCount?: number;
  /** True si spawn "DANGER BOSS" (1/10, combat plus dur). */
  isBoss?: boolean;
  isPlannedCombat?: boolean;
  /** Combat lancé depuis le panneau des primes. */
  isPrime?: boolean;
}

@Injectable({ providedIn: 'root' })
export class MonsterStateService {
  private currentMonsterId: string | null = null;
  private currentHp = 0;
  private maxHp = 0;
  private currentHealthBars: PlannedCombatHealthBars = { click: 0, afk: 0, pet: 0 };
  private maxHealthBars: PlannedCombatHealthBars = { click: 0, afk: 0, pet: 0 };
  private spawnTime = 0;
  /** Temps imparti pour ce combat (ms) — aléatoire à chaque spawn. */
  private timeLimitMs = 30000;
  /** Temps imparti en secondes (pour la vue). */
  private timeLimitSeconds = 30;
  /** True si ce combat est un "DANGER BOSS" (1/10). */
  private isBoss = false;
  /** Jauge de rencontre (0–100). Quand elle atteint 100 %, un monstre spawn. */
  private encounterMeter = 0;
  /** Nombre de monstres demandés alors qu'un combat est déjà en cours. */
  private queuedMonsterCount = 0;
  private killCounts: Record<string, number> = {};
  private plannedCombatWins: Record<string, number> = {};
  private plannedCombatCooldownEnds: Record<string, number> = {};
  private currentPlannedCombatId: string | null = null;
  private currentPlannedCombatEnemyIndex = 0;
  private currentPrimeActive = false;
  private selectedZone: MonsterZoneId = 'forest';
  /** Horloge injectable pour simuler le temps réel quand l’onglet est inactif. */
  private nowProvider: (() => number) | null = null;

  setNowProvider(provider: (() => number) | null): void {
    this.nowProvider = provider;
  }

  private now(): number {
    return this.nowProvider ? this.nowProvider() : Date.now();
  }

  constructor(
    private resources: ResourcesService,
    private workerState: WorkerStateService,
    private rewardNotify: MonsterRewardNotificationService,
    private essenceShopState: EssenceShopStateService,
    private missionState: MissionStateService,
    private lotteryState: LotteryStateService,
    @Optional() private unlockUpgrades?: UnlockUpgradeService,
    @Optional() private kitchen?: KitchenStateService,
    @Optional() private primeState?: PrimeStateService
  ) {}

  /** True si la zone monstre est débloquée (Alchimiste niveau requis). */
  isMonsterUnlocked(workers: WorkerAutoData[], workersAvailable: WorkerAutoData[]): boolean {
    return isMonsterUnlocked(workers, workersAvailable);
  }

  /** Spawn un monstre : tiré selon probabilityToSpawn ; difficulté (PV) et récompenses scale avec lootMultiplier. 1/10 = "DANGER BOSS" en plus. */
  private spawnMonsterInternal(workers: WorkerAutoData[], workersAvailable: WorkerAutoData[], getShopMult: GetShopMultiplierForWorker): void {
    if (!this.isMonsterUnlocked(workers, workersAvailable)) return;

    const monsterLevel = workersAvailable[MONSTER_WORKER_INDEX]?.level ?? 0;
    const monster = this.pickMonsterForLevel(monsterLevel, this.selectedZone, workers, workersAvailable);
    if (!monster) return;
    this.beginWildEncounter(monster, getShopMult);
  }

  /**
   * Fait apparaître un monstre de la zone courante.
   * Sans identifiant, tirage du pool. Avec identifiant, seulement s'il en fait partie.
   * Refusé s'il y a déjà un monstre.
   */
  spawnChosenMonster(
    monsterId: string | undefined,
    workers: WorkerAutoData[],
    workersAvailable: WorkerAutoData[],
    getShopMult: GetShopMultiplierForWorker
  ): boolean {
    if (this.currentMonsterId != null || !this.isMonsterUnlocked(workers, workersAvailable)) return false;
    const monsterLevel = workersAvailable[MONSTER_WORKER_INDEX]?.level ?? 0;
    const eligible = this.eligibleMonsters(monsterLevel, this.selectedZone, workers, workersAvailable);
    const monster = monsterId
      ? eligible.find((entry) => entry.id === monsterId) ?? null
      : this.pickWeightedMonster(eligible);
    if (!monster) return false;
    this.beginWildEncounter(monster, getShopMult);
    return true;
  }

  getEligibleMonsters(workers: WorkerAutoData[], workersAvailable: WorkerAutoData[]): Monster[] {
    const monsterLevel = workersAvailable[MONSTER_WORKER_INDEX]?.level ?? 0;
    return this.eligibleMonsters(monsterLevel, this.selectedZone, workers, workersAvailable);
  }

  private beginWildEncounter(monster: Monster, getShopMult: GetShopMultiplierForWorker): void {
    this.currentPrimeActive = false;
    const lootMult = Math.max(0.1, monster.lootMultiplier ?? 1);
    this.clearHealthBars();
    this.isBoss = Math.random() < 1 / BOSS_CHANCE;
    const baseProduction = this.workerState.calculateClicksPerSecond(getShopMult);
    const shopStats = this.essenceShopState.getStats();
    const hpMultiplier = (this.isBoss
      ? randomBetween(BOSS_HP_MULT_MIN, BOSS_HP_MULT_MAX)
      : randomBetween(MONSTER_HP_MULT_MIN, MONSTER_HP_MULT_MAX)) * shopStats.hp;
    this.maxHp = this.encounterHp(
      baseProduction,
      MONSTER_HP_BASE_SECONDS,
      hpMultiplier,
      lootMult,
      monster.difficulty ?? 1
    );
    this.currentHp = this.maxHp;

    const baseTimeLimit = this.isBoss
      ? Math.floor(randomBetween(BOSS_TIME_MIN_SECONDS, BOSS_TIME_MAX_SECONDS))
      : Math.floor(randomBetween(MONSTER_TIME_LIMIT_MIN_SECONDS, MONSTER_TIME_LIMIT_MAX_SECONDS));
    this.timeLimitSeconds = Math.max(1, Math.floor(baseTimeLimit * shopStats.time));
    this.timeLimitMs = this.timeLimitSeconds * 1000;
    this.currentMonsterId = monster.id;
    this.spawnTime = this.now();
  }

  getPlannedCombats(workers: WorkerAutoData[], workersAvailable: WorkerAutoData[]): PlannedCombatView[] {
    return listPlannedCombat.map((combat) => ({
      ...combat,
      totalHp: combat.enemies.reduce((total, enemy) => total + this.getTotalHealth(enemy.healthBars), 0),
      unlocked: isExplorerUnlocked(workers, workersAvailable)
        && this.isBiomeUnlocked(combat.biome)
        && this.isPlannedCombatUnlocked(combat, workers, workersAvailable),
      wins: this.plannedCombatWins[combat.id] ?? 0,
      cooldownRemainingSeconds: Math.max(
        0,
        Math.ceil(((this.plannedCombatCooldownEnds[combat.id] ?? 0) - this.now()) / 1000)
      ),
    }));
  }

  startPlannedCombat(id: string, workers: WorkerAutoData[], workersAvailable: WorkerAutoData[]): boolean {
    const combat = listPlannedCombat.find((entry) => entry.id === id);
    if (
      !combat
      || combat.enemies.length === 0
      || !isExplorerUnlocked(workers, workersAvailable)
      || combat.biome !== this.selectedZone
      || !this.isBiomeUnlocked(combat.biome)
      || !this.isPlannedCombatUnlocked(combat, workers, workersAvailable)
    ) return false;
    if ((this.plannedCombatCooldownEnds[combat.id] ?? 0) > this.now()) return false;

    this.releaseCurrentEncounter();
    this.currentPlannedCombatId = combat.id;
    this.currentPlannedCombatEnemyIndex = 0;
    this.currentMonsterId = combat.id;
    this.setCurrentEnemyHealth(combat, 0);
    this.timeLimitSeconds = combat.timeLimitSeconds;
    this.timeLimitMs = combat.timeLimitSeconds * 1000;
    this.isBoss = true;
    this.spawnTime = this.now();
    return true;
  }

  /**
   * Coefficient de prime (5–20) ramené sur la plage des monstres normaux (1,5–3,2).
   * Le tirage de la prime reste le facteur de difficulté, le combat a la même échelle que le mode normal.
   */
  primeHpCoefficient(hpPerSecond: number): number {
    const span = PRIME_HP_PER_SECOND_MAX - PRIME_HP_PER_SECOND_MIN;
    const ratio = span <= 0 ? 0 : (hpPerSecond - PRIME_HP_PER_SECOND_MIN) / span;
    const t = Math.min(1, Math.max(0, ratio));
    return MONSTER_HP_MULT_MIN + t * (MONSTER_HP_MULT_MAX - MONSTER_HP_MULT_MIN);
  }

  /** PV = production × secondes × coefficient × butin × difficulté. */
  encounterHp(
    productionPerSecond: number,
    baseSeconds: number,
    coefficient: number,
    lootMultiplier: number,
    difficulty: number
  ): number {
    return Math.max(1, Math.floor(
      productionPerSecond
      * baseSeconds
      * coefficient
      * Math.max(0.1, lootMultiplier)
      * Math.max(0.1, difficulty)
    ));
  }

  /** Lance la cible d'une prime. Les PV suivent le calcul des monstres normaux. */
  startPrime(monster: Monster, timeLimitSeconds: number, hp: number): boolean {
    if (timeLimitSeconds <= 0 || hp <= 0) return false;
    this.releaseCurrentEncounter();
    this.currentPrimeActive = true;
    this.currentPlannedCombatId = null;
    this.currentPlannedCombatEnemyIndex = 0;
    this.clearHealthBars();
    this.currentMonsterId = monster.id;
    this.maxHp = Math.max(1, Math.floor(hp));
    this.currentHp = this.maxHp;
    this.timeLimitSeconds = Math.max(1, Math.floor(timeLimitSeconds));
    this.timeLimitMs = this.timeLimitSeconds * 1000;
    this.isBoss = false;
    this.spawnTime = this.now();
    return true;
  }

  usePlannedCombatBait(
    id: string,
    workers: WorkerAutoData[],
    workersAvailable: WorkerAutoData[]): boolean {
    const combat = listPlannedCombat.find((entry) => entry.id === id);
    const trapEncounter = combat?.trapEncounter;
    if (
      !combat
      || !trapEncounter
      || this.currentMonsterId != null
      || combat.biome !== this.selectedZone
      || !this.isBiomeUnlocked(combat.biome)
      || !isExplorerUnlocked(workers, workersAvailable)
      || !this.isPlannedCombatUnlocked(combat, workers, workersAvailable)
      || (this.plannedCombatWins[id] ?? 0) < trapEncounter.unlockWins
      || (this.plannedCombatCooldownEnds[id] ?? 0) > this.now()
      || !this.resources.spendResources([{ resourceId: 'trap', amount: trapEncounter.trapCost }])
    ) {
      return false;
    }

    const trapRewards = trapEncounter.rewards.map((reward) => this.scaleResourceReward(reward));
    trapRewards.forEach((reward) => this.resources.addResource(reward.resourceId, reward.amount));
    this.missionState.recordTrapUse();
    this.plannedCombatCooldownEnds[id] = this.now() + this.getPlannedCombatCooldownMs(combat);
    this.rewardNotify.notifyReward(0, 0, trapRewards);
    return true;
  }

  cancelPlannedCombat(workers: WorkerAutoData[], workersAvailable: WorkerAutoData[], getShopMult: GetShopMultiplierForWorker): boolean {
    if (this.currentPlannedCombatId == null) return false;

    this.currentMonsterId = null;
    this.currentPlannedCombatId = null;
    this.currentPlannedCombatEnemyIndex = 0;
    this.currentHp = 0;
    this.maxHp = 0;
    this.clearHealthBars();
    this.isBoss = false;

    if (!this.spawnQueuedMonster(workers, workersAvailable, getShopMult)) this.encounterMeter = 0;
    return true;
  }

  /** Abandonne une prime en cours sans retirer de respect. Le contrat reste au panneau. */
  cancelPrime(workers: WorkerAutoData[], workersAvailable: WorkerAutoData[], getShopMult: GetShopMultiplierForWorker): boolean {
    if (!this.currentPrimeActive) return false;

    this.currentPrimeActive = false;
    this.currentMonsterId = null;
    this.currentHp = 0;
    this.maxHp = 0;
    this.isBoss = false;
    this.clearHealthBars();

    if (!this.spawnQueuedMonster(workers, workersAvailable, getShopMult)) this.encounterMeter = 0;
    return true;
  }

  isBiomeUnlocked(biome: MonsterBiomeId): boolean {
    const definition = MONSTER_BIOMES.find((entry) => entry.id === biome);
    return !!definition && (
      definition.unlockAfterCombatId == null
      || (this.plannedCombatWins[definition.unlockAfterCombatId] ?? 0) > 0
    );
  }

  getUnlockedBiomes(): Record<MonsterBiomeId, boolean> {
    return {
      forest: this.isBiomeUnlocked('forest'),
      beach: this.isBiomeUnlocked('beach'),
      mine: this.isBiomeUnlocked('mine'),
    };
  }

  isZoneUnlocked(zoneId: MonsterZoneId): boolean {
    const definition = MONSTER_ZONES.find((entry) => entry.id === zoneId);
    return !!definition && (
      definition.unlockAfterCombatId == null
      || (this.plannedCombatWins[definition.unlockAfterCombatId] ?? 0) > 0
    );
  }

  getUnlockedZones(): Record<MonsterZoneId, boolean> {
    return {
      forest: this.isZoneUnlocked('forest'),
      beach: this.isZoneUnlocked('beach'),
      'forest-2': this.isZoneUnlocked('forest-2'),
      mine: this.isZoneUnlocked('mine'),
    };
  }

  private isPlannedCombatUnlocked(
    combat: PlannedCombat,
    workers: WorkerAutoData[],
    workersAvailable: WorkerAutoData[]
  ): boolean {
    const context: UnlockContext = {
      clicks: 0,
      getWorkerLevel: (workerIndex) => workersAvailable[workerIndex]?.level ?? workers[workerIndex]?.level ?? null,
      getPlannedCombatWins: (combatId) => this.plannedCombatWins[combatId] ?? 0,
    };
    return combat.unlockMethod?.isUnlocked(context) ?? true;
  }

  /** Tire un monstre parmi ceux débloqués, pondéré par probabilityToSpawn. */
  private pickMonsterForLevel(
    workerLevel: number,
    zone: MonsterZoneId,
    workers: WorkerAutoData[],
    workersAvailable: WorkerAutoData[]
  ): Monster | null {
    return this.pickWeightedMonster(this.eligibleMonsters(workerLevel, zone, workers, workersAvailable));
  }

  private eligibleMonsters(
    workerLevel: number,
    zone: MonsterZoneId,
    workers: WorkerAutoData[],
    workersAvailable: WorkerAutoData[]
  ): Monster[] {
    const explorer = workersAvailable[EXPLORER_WORKER_INDEX];
    const explorerLevel = explorer && workers.includes(explorer) ? explorer.level : 0;
    const context: UnlockContext = {
      clicks: 0,
      getWorkerLevel: (workerIndex) => {
        if (workerIndex === MONSTER_WORKER_INDEX) return workerLevel;
        if (workerIndex === EXPLORER_WORKER_INDEX) return explorerLevel;
        return null;
      },
    };
    return listMonster.filter((monster) => {
      const zones = monster.spawnZones.length > 0 ? monster.spawnZones : [monster.biome ?? 'forest'];
      return zones.includes(zone) && (monster.unlockMethod?.isUnlocked(context) ?? false);
    });
  }

  private pickWeightedMonster(eligible: Monster[]): Monster | null {
    if (eligible.length === 0) return null;
    if (eligible.length === 1) return eligible[0];
    const totalWeight = eligible.reduce((s, m) => s + (m.probabilityToSpawn ?? 1), 0);
    let r = Math.random() * totalWeight;
    for (const m of eligible) {
      const w = m.probabilityToSpawn ?? 1;
      if (r < w) return m;
      r -= w;
    }
    return eligible[eligible.length - 1];
  }

  /** Inflige des dégâts au monstre. Retourne true si le monstre est mort. */
  dealDamage(
    amount: number,
    workers: WorkerAutoData[],
    workersAvailable: WorkerAutoData[],
    getShopMult: GetShopMultiplierForWorker,
    source: 'click' | 'afk' | 'pet' = 'click'
  ): boolean {
    if (this.currentMonsterId == null) return false;
    if (this.currentPlannedCombatId != null) {
      const combat = listPlannedCombat.find((entry) => entry.id === this.currentPlannedCombatId);
      const damageMode = combat?.damageMode ?? 'any';
      if (damageMode !== 'any' && damageMode !== source) {
        return false;
      }
    } else {
      const monster = listMonster.find((entry) => entry.id === this.currentMonsterId);
      const damageMode = monster?.damageMode ?? 'any';
      if (damageMode !== 'any' && damageMode !== source) {
        return false;
      }
    }
    if (this.currentPlannedCombatId != null) {
      if (this.currentHealthBars[source] <= 0) return false;
      this.currentHealthBars[source] = Math.max(0, this.currentHealthBars[source] - amount);
      this.currentHp = this.getTotalHealth(this.currentHealthBars);
    } else {
      this.currentHp = Math.max(0, this.currentHp - amount);
    }
    if (this.currentHp <= 0) {
      if (this.currentPrimeActive) {
        this.finishPrime(true, workers, workersAvailable, getShopMult);
        return true;
      }
      this.missionState.recordMonsterKill();
      if (this.advanceToNextPlannedCombatEnemy()) return true;

      const remainingMs = this.spawnTime + this.timeLimitMs - this.now();
      const remainingSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
      this.onMonsterKill(remainingSeconds, workers, workersAvailable, getShopMult);
      this.currentMonsterId = null;
      this.currentPlannedCombatId = null;
      this.currentPlannedCombatEnemyIndex = 0;
      this.clearHealthBars();
      if (!this.spawnQueuedMonster(workers, workersAvailable, getShopMult)) this.encounterMeter = 0;
      return true;
    }
    return false;
  }

  private advanceToNextPlannedCombatEnemy(): boolean {
    if (this.currentPlannedCombatId == null) return false;
    const combat = listPlannedCombat.find((entry) => entry.id === this.currentPlannedCombatId);
    if (!combat) return false;

    const nextIndex = this.currentPlannedCombatEnemyIndex + 1;
    const nextEnemy = combat.enemies[nextIndex];
    if (!nextEnemy) return false;

    this.currentPlannedCombatEnemyIndex = nextIndex;
    this.setCurrentEnemyHealth(combat, nextIndex);
    return true;
  }

  private setCurrentEnemyHealth(combat: PlannedCombat, enemyIndex: number): void {
    const enemy = combat.enemies[enemyIndex];
    if (!enemy) {
      this.clearHealthBars();
      this.currentHp = 0;
      this.maxHp = 0;
      return;
    }
    this.maxHealthBars = { ...enemy.healthBars };
    this.currentHealthBars = { ...enemy.healthBars };
    this.maxHp = this.getTotalHealth(this.maxHealthBars);
    this.currentHp = this.maxHp;
  }

  private getTotalHealth(healthBars: PlannedCombatHealthBars): number {
    return healthBars.click + healthBars.afk + healthBars.pet;
  }

  /** Abandonne le combat affiché sans récompense, pour lancer une prime ou une aventure. */
  private releaseCurrentEncounter(): void {
    if (this.currentMonsterId == null) return;
    const wasPrime = this.currentPrimeActive;
    this.currentPrimeActive = false;
    this.currentMonsterId = null;
    this.currentPlannedCombatId = null;
    this.currentPlannedCombatEnemyIndex = 0;
    this.currentHp = 0;
    this.maxHp = 0;
    this.isBoss = false;
    this.clearHealthBars();
    if (wasPrime) this.primeState?.endFight();
  }

  private clearHealthBars(): void {
    this.currentHealthBars = { click: 0, afk: 0, pet: 0 };
    this.maxHealthBars = { click: 0, afk: 0, pet: 0 };
  }

  /**
   * Récompense : or + essence + 50 % des gains équivalents ; tout scale avec lootMultiplier du monstre.
   */
  private onMonsterKill(
    remainingSeconds: number,
    workers: WorkerAutoData[],
    workersAvailable: WorkerAutoData[],
    getShopMult: GetShopMultiplierForWorker
  ): void {
    if (this.currentPlannedCombatId != null) {
      this.onPlannedCombatKill(this.currentPlannedCombatId, workers, workersAvailable);
      return;
    }
    const monster = listMonster.find((m) => m.id === this.currentMonsterId);
    if (this.currentMonsterId != null) {
      this.killCounts[this.currentMonsterId] = (this.killCounts[this.currentMonsterId] ?? 0) + 1;
    }
    const lootMult = Math.max(0.1, monster?.lootMultiplier ?? 1);

    const baseProduction = this.workerState.calculateClicksPerSecond(getShopMult);
    const timeLimitSec = this.timeLimitMs / 1000;
    const difficultyTime = 1 + 2 * (1 - remainingSeconds / timeLimitSec);

    const encounterDifficulty = this.maxHp / Math.max(1, baseProduction * MONSTER_HP_BASE_SECONDS);
    const goldBase = baseProduction * MONSTER_KILL_REWARD_BASE_SECONDS;
    const goldMultiplier = 1 + (this.unlockUpgrades?.getBonus('monster', 'gold') ?? 0);
    const goldReward = Math.max(1, Math.floor(
      goldBase * (0.7 + 0.3 * Math.min(encounterDifficulty, 3)) * lootMult * goldMultiplier
    ));
    const gainsCompensation = Math.floor(0.5 * this.maxHp * lootMult);
    const totalGold = goldReward + gainsCompensation;
    this.resources.addClicks(totalGold);

    const essenceBase = MONSTER_ESSENCE_BASE * Math.min(encounterDifficulty / 2, 2) * lootMult;
    const essenceReward = Math.max(0, Math.floor(
      essenceBase * difficultyTime * this.essenceShopState.getEssenceMultiplier()
      * this.getKitchenModifiers().essenceDropMultiplier
    ) + this.essenceShopState.getFlatEssence());
    this.resources.addMonsterEssence(essenceReward);

    const dropsMultiplier = (1 + (this.unlockUpgrades?.getBonus('monster', 'drops') ?? 0))
      * this.getKitchenModifiers().resourceDropMultiplier;
    const resourceRewards: ResourceReward[] = (monster?.drops ?? []).map((drop) => ({
      resourceId: drop.resourceId,
      amount: Math.floor(drop.amount * dropsMultiplier) * lootMult
        + (Math.random() < ((drop.amount * dropsMultiplier) % 1) ? lootMult : 0),
  }));
    resourceRewards.forEach((reward) => this.resources.addResource(reward.resourceId, reward.amount));
    const context = this.getUnlockContext(workers, workersAvailable);
    const chestRewards = this.lotteryState.tryDropFromMonster(context);
    const eggRewards = this.lotteryState.tryDropEgg(monster, context);
    const bonusRewards = chestRewards.concat(eggRewards);
    this.rewardNotify.notifyReward(
      totalGold,
      essenceReward,
      resourceRewards.concat(bonusRewards),
      chestRewards.length > 0 ? 'Récompense et coffre !' : undefined
    );
  }

  private onPlannedCombatKill(
    combatId: string,
    workers: WorkerAutoData[],
    workersAvailable: WorkerAutoData[]
  ): void {
    const combat = listPlannedCombat.find((entry) => entry.id === combatId);
    if (!combat) return;
    const reward = (this.plannedCombatWins[combatId] ?? 0) === 0
      ? combat.firstReward
      : combat.repeatReward;
    this.plannedCombatWins[combatId] = (this.plannedCombatWins[combatId] ?? 0) + 1;
    this.missionState.recordPlannedMission();
    this.plannedCombatCooldownEnds[combatId] = this.now() + this.getPlannedCombatCooldownMs(combat);
    const clicks = Math.max(0, reward.clicks ?? 0);
    const essence = scaleResourceAmount(Math.max(0, reward.essence ?? 0), this.getKitchenModifiers().essenceDropMultiplier);
    const resources = (reward.resources ?? []).map((entry) => this.scaleResourceReward(entry));
    const context = this.getUnlockContext(workers, workersAvailable);
    const chestRewards = this.lotteryState.tryDropFromMonster(context);
    const eggRewards: ResourceReward[] = [];
    combat.enemies.forEach((enemy) => {
      const monster = listMonster.find((entry) => entry.name === enemy.name);
      this.lotteryState.tryDropEgg(monster, context).forEach((reward) => eggRewards.push(reward));
    });
    this.resources.addClicks(clicks);
    this.resources.addMonsterEssence(essence);
    resources.forEach((entry) => this.resources.addResource(entry.resourceId, entry.amount));
    const bonusRewards = chestRewards.concat(eggRewards);
    this.rewardNotify.notifyReward(
      clicks,
      essence,
      resources.concat(bonusRewards),
      chestRewards.length > 0 ? 'Récompense et coffre !' : undefined
    );
  }

  private getKitchenModifiers() {
    return this.kitchen?.getModifiers(this.now()) ?? emptyKitchenModifiers();
  }

  private getPlannedCombatCooldownMs(combat: PlannedCombat): number {
    return combat.cooldownSeconds * 1000 * this.getKitchenModifiers().adventureCooldownFactor;
  }

  private scaleResourceReward(reward: ResourceReward): ResourceReward {
    return {
      resourceId: reward.resourceId,
      amount: scaleResourceAmount(reward.amount, this.getKitchenModifiers().resourceDropMultiplier),
    };
  }

  private getUnlockContext(
    workers: WorkerAutoData[],
    workersAvailable: WorkerAutoData[]
  ): UnlockContext {
    return {
      clicks: 0,
      getWorkerLevel: (workerIndex) => workersAvailable[workerIndex]?.level ?? workers[workerIndex]?.level ?? null,
      getPlannedCombatWins: (combatId) => this.plannedCombatWins[combatId] ?? 0,
    };
  }

  getKillCounts(): Record<string, number> {
    return { ...this.killCounts };
  }

  setKillCounts(killCounts: Record<string, number> | undefined): void {
    this.killCounts = { ...(killCounts ?? {}) };
  }

  getPlannedCombatWins(): Record<string, number> {
    return { ...this.plannedCombatWins };
  }

  getPlannedCombatWinCount(combatId: string): number {
    return this.plannedCombatWins[combatId] ?? 0;
  }

  setPlannedCombatWins(wins: Record<string, number> | undefined): void {
    this.plannedCombatWins = { ...(wins ?? {}) };
  }

  getPlannedCombatCooldownEnds(): Record<string, number> {
    return { ...this.plannedCombatCooldownEnds };
  }

  setPlannedCombatCooldownEnds(cooldownEnds: Record<string, number> | undefined): void {
    this.plannedCombatCooldownEnds = { ...(cooldownEnds ?? {}) };
  }

  /** Tick : si monstre en cours → timeout ; sinon remplir la jauge rencontre et spawn à 100 %. */
  tick(
    workers: WorkerAutoData[],
    workersAvailable: WorkerAutoData[],
    getShopMult: GetShopMultiplierForWorker,
    additionalSpawnRateMultiplier = 1
  ): void {
    if (this.currentMonsterId != null) {
      const remaining = this.spawnTime + this.timeLimitMs - this.now();
      if (remaining <= 0) {
        const prime = this.currentPrimeActive;
        const wild = !prime && this.currentPlannedCombatId == null;
        const monsterId = this.currentMonsterId;
        this.currentPrimeActive = false;
        this.currentMonsterId = null;
        this.currentPlannedCombatId = null;
        this.currentPlannedCombatEnemyIndex = 0;
        this.isBoss = false;
        this.clearHealthBars();
        if (prime) this.primeState?.onPrimeResolved(false);
        else if (wild) this.primeState?.onWildDefeat(monsterId);
        if (!this.spawnQueuedMonster(workers, workersAvailable, getShopMult)) this.encounterMeter = 0;
      }
      return;
    }
    if (!this.isMonsterUnlocked(workers, workersAvailable)) return;
    const spawnRate = this.essenceShopState.getSpawnRateMultiplier()
      * Math.max(0, additionalSpawnRateMultiplier)
      * this.getKitchenModifiers().monsterSpawnRateMultiplier;
    this.encounterMeter = Math.min(100, this.encounterMeter + (100 * spawnRate) / (ENCOUNTER_FILL_SECONDS * TICKS_PER_SECOND));
    if (this.encounterMeter >= 100) {
      this.encounterMeter = 0;
      this.spawnMonsterInternal(workers, workersAvailable, getShopMult);
    }
  }

  /** Met un mob en attente si un combat est en cours, sinon le fait apparaître immédiatement. */
  forceSpawnNext(workers: WorkerAutoData[], workersAvailable: WorkerAutoData[], getShopMult: GetShopMultiplierForWorker, seconds = 0): void {
    if (this.currentMonsterId != null) {
      this.queuedMonsterCount += 1;
      this.addTimeToCurrentMonster(seconds);
      return;
    }
    this.encounterMeter = 100;
    this.tick(workers, workersAvailable, getShopMult);
  }

  /** Ajoute des secondes au temps imparti du combat en cours. */
  addTimeToCurrentMonster(seconds: number): void {
    if (this.currentMonsterId == null) return;
    this.timeLimitMs += seconds * 1000;
  }

  /** Vue du monstre actuel pour l’UI (ou null). */
  getEncounterMeterPercent(): number {
    if (this.currentMonsterId != null) return 100;
    return Math.min(100, Math.max(0, this.encounterMeter));
  }

  getCurrentMonsterView(workers: WorkerAutoData[], workersAvailable: WorkerAutoData[]): CurrentMonsterView | null {
    if (this.currentMonsterId == null) return null;
    const plannedCombat = this.currentPlannedCombatId == null
      ? null
      : listPlannedCombat.find((combat) => combat.id === this.currentPlannedCombatId);
    const plannedEnemy: PlannedCombatEnemy | undefined = plannedCombat?.enemies[this.currentPlannedCombatEnemyIndex];
    const monster = plannedCombat == null
      ? listMonster.find((m) => m.id === this.currentMonsterId)
      : plannedEnemy;
    if (!monster) return null;
    const remaining = Math.max(0, this.spawnTime + this.timeLimitMs - this.now());
    return {
      monsterId: monster.id,
      name: monster.name,
      imageUrl: monster.imageUrl,
      currentHp: this.currentHp,
      maxHp: this.maxHp,
      healthBars: plannedCombat ? {
        current: { ...this.currentHealthBars },
        max: { ...this.maxHealthBars },
      } : undefined,
      timeLimitSeconds: this.timeLimitSeconds,
      remainingSeconds: Math.ceil(remaining / 1000),
      damageMode: plannedCombat
        ? plannedCombat.damageMode ?? 'any'
        : listMonster.find((entry) => entry.id === monster.id)?.damageMode ?? 'any',
      isBoss: plannedCombat != null || this.isBoss,
      isPlannedCombat: plannedCombat != null,
      isPrime: this.currentPrimeActive,
      plannedCombatEnemyNumber: plannedCombat == null ? undefined : this.currentPlannedCombatEnemyIndex + 1,
      plannedCombatEnemyCount: plannedCombat?.enemies.length,
    };
  }

  hasCurrentMonster(): boolean {
    return this.currentMonsterId != null;
  }

  getQueuedMonsterCount(): number {
    return this.queuedMonsterCount;
  }

  getSelectedBiome(): MonsterBiomeId {
    return biomeOfZone(this.selectedZone);
  }

  getSelectedZone(): MonsterZoneId {
    return this.selectedZone;
  }

  setSelectedBiome(biome: MonsterBiomeId): void {
    if (!isMonsterBiomeId(biome) || !this.isBiomeUnlocked(biome)) return;
    const zone = MONSTER_ZONES.find((entry) => entry.id === biome);
    if (zone && this.isZoneUnlocked(zone.id)) this.selectedZone = zone.id;
  }

  setSelectedZone(zone: MonsterZoneId): void {
    if (isMonsterZoneId(zone) && this.isZoneUnlocked(zone)) this.selectedZone = zone;
  }

  private finishPrime(
    success: boolean,
    workers: WorkerAutoData[],
    workersAvailable: WorkerAutoData[],
    getShopMult: GetShopMultiplierForWorker
  ): void {
    this.currentPrimeActive = false;
    this.currentMonsterId = null;
    this.currentHp = 0;
    this.maxHp = 0;
    this.isBoss = false;
    this.clearHealthBars();
    if (success) this.missionState.recordMonsterKill();
    this.primeState?.onPrimeResolved(success);
    if (!this.spawnQueuedMonster(workers, workersAvailable, getShopMult)) this.encounterMeter = 0;
  }

  private spawnQueuedMonster(
    workers: WorkerAutoData[],
    workersAvailable: WorkerAutoData[],
    getShopMult: GetShopMultiplierForWorker
  ): boolean {
    if (this.queuedMonsterCount <= 0 || !this.isMonsterUnlocked(workers, workersAvailable)) return false;
    this.spawnMonsterInternal(workers, workersAvailable, getShopMult);
    if (this.currentMonsterId == null) return false;
    this.queuedMonsterCount -= 1;
    return true;
  }
}

