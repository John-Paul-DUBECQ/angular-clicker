import { Injectable } from '@angular/core';
import { WorkerAutoData } from '../worker-auto-model';
import { Game } from './game';
import { isSunUnlocked, getSunUpgradeStats, SUN_WORKER_INDEX } from '../unlocks/sun-unlock';
import {
  getCriticalHitStats,
  isCriticalHitUnlocked,
  MINER_WORKER_INDEX,
} from '../unlocks/critical-hit';
import { getManaStatsFromPowerWorker, isPowerUnlocked, POWER_WORKER_INDEX } from '../unlocks/power-unlock';
import { DAMAGE_DOUBLE_POWER_ID } from '../powers/effects/damage-double.effect';
import { WEAKNESS_POWER_ID } from '../powers/effects/weakness-power-effect';
import { StreakStateService } from '../unlocks/streak-state.service';
import { DEFAULT_MAX_MANA, ResourcesService } from './resources.service';
import { WorkerStateService, WorkerUpgradePricePreview } from './worker-state.service';
import { ShopStateService } from './shop-state.service';
import { PowerStateService } from './power-state.service';
import { MonsterStateService } from './monster-state.service';
import { VesselService } from './vessel.service';
import { getVesselUpgradeStats, isVesselUnlocked, VESSEL_WORKER_INDEX } from '../unlocks/vessel';
import { getSmithLevel, getStreakStats, SMITH_WORKER_INDEX } from '../unlocks/streak';
import { formatNumberValue } from '../../pipes/format-number.pipe';
import { LorePayload } from '../lore/lore-notification.service';
import { EssenceShopStateService } from './essence-shop-state.service';
import { HouseStateService } from './house-state.service';
import { listMonster } from '../monsters/list-monster';
import { FamiliarAction, Monster } from '../monsters/monster.model';
import { isMonsterBiomeId, isMonsterZoneId, MonsterBiomeId, MonsterZoneId } from '../monsters/monster-biome.model';
import { FamiliarStateService } from './familiar-state.service';
import { FamiliarSaveData } from '../monsters/familiar.model';
import { PRIME_MERCHANTS } from '../primes/prime.model';
import { isExplorerUnlocked } from '../unlocks/explorer-unlock';
import { HOUSE_LEVEL_REQUIRED } from '../unlocks/house-unlock';
import { MissionSaveData } from '../missions/mission.model';
import { MissionStateService } from './mission-state.service';
import {
  CAMPAIGN_TIERS_COUNTER,
  MONSTER_KILLS_COUNTER,
  UnlockContext,
} from '../unlocks/unlock-method';
import { QuestStateService } from '../quests/quest-state.service';
import { QuestSaveData } from '../quests/quest.model';
import { listResourceTrade } from '../list-resource-trade';
import {
  getMaxResourceTradeQuantity,
  getResourceTradeCost,
  ResourceTradeView,
} from '../resource-trade';
import { LotteryStateService } from './lottery-state.service';
import { LOTTERY_UNLOCK_METHOD } from '../monsters/lottery.model';
import { areEggsUnlocked, isEggResourceId } from '../monsters/egg.model';
import { ResourceReward } from '../resource';
import { GameReward, RewardService, hasRewardGain } from '../reward';
import { KitchenSaveData, KitchenStateService } from '../kitchen/kitchen-state.service';
import { KITCHEN_EXPLORER_INDEX } from '../kitchen/kitchen-unlock';
import { PrimeStateService } from '../primes/prime-state.service';
import { FeatureColorSettings, mergeFeatureColors } from '../feature-colors';
import { PrimeSaveData } from '../primes/prime.model';
import { ARCHITECT_WORKER_INDEX, PRIME_LEVEL_REQUIRED } from '../unlocks/prime-unlock';
import { MusicStateService } from '../music/music-state.service';
import { MusicSaveData } from '../music/music.model';

const TICKS_PER_SECOND = 10;
const TICK_MS = 1000 / TICKS_PER_SECOND;
/** Au-delà, on simule 2 h puis on abandonne le surplus pour ne pas figer l’onglet. */
const MAX_CATCH_UP_TICKS = TICKS_PER_SECOND * 60 * 60 * 2;

export interface WorkerInfoLine {
  label: string;
  value: string;
}

export interface WorkerInfoStats {
  lines: WorkerInfoLine[];
}

export interface NavigationNotificationState {
  seenShopItemKeys: string[];
  seenHouseIds: string[];
  seenDishIds: string[];
  essenceShopSeen: boolean;
  lotterySeen?: boolean;
}

export interface SaveData {
  version: number;
  clicks: number;
  mana: number;
  workersAvailable: WorkerAutoData[];
  workerIndicesOwned: number[];
  shopItemsBought: boolean[];
  essenceShopItemsBought: boolean[];
  essenceShopLevels?: number[];
  houseLevels?: number[];
  baitCooldownSeconds?: number;
  powerCooldowns?: Record<string, number>;
  streakState?: { barCurrent?: number; phase?: 'filling' | 'active' };
  resourceAmounts?: Record<string, number>;
  monsterEssence: number;
  totalManualClicks: number;
  loreHistory: LorePayload[];
  monsterKillCounts?: Record<string, number>;
  plannedCombatWins?: Record<string, number>;
  plannedCombatCooldownEnds?: Record<string, number>;
  selectedBiome?: MonsterBiomeId;
  selectedZone?: MonsterZoneId;
  familiars?: FamiliarSaveData;
  lotteryLastActivation?: number;
  lotteryUnlockNotified?: boolean;
  bonusLuck?: number;
  navigationNotificationState?: NavigationNotificationState;
  missions?: MissionSaveData;
  resourceTradeCounts?: Record<string, number>;
  showDamageNumbers?: boolean;
  showCriticalHitNumbers?: boolean;
  kitchenStock?: Record<string, number>;
  kitchenBuffEndsAt?: Record<string, number>;
  primes?: PrimeSaveData;
  featureColors?: FeatureColorSettings;
  music?: MusicSaveData;
  quests?: QuestSaveData;
}

@Injectable({ providedIn: 'root' })
export class GameStateService {
  private tickIntervalId: ReturnType<typeof setInterval> | null = null;
  private lastTickAt = Date.now();
  private simulatedNow = Date.now();
  private catchingUp = false;

  private saveIntervalId: ReturnType<typeof setInterval> | null = null;

  private loreHistory: LorePayload[] = [];
  private navigationNotificationState: NavigationNotificationState = {
    seenShopItemKeys: [],
    seenHouseIds: [],
    seenDishIds: [],
    essenceShopSeen: false,
    lotterySeen: false,
  };
  private showDamageNumbers = false;
  private showCriticalHitNumbers = true;
  private featureColors: FeatureColorSettings = mergeFeatureColors();
  private resourceTradeCounts: Record<string, number> = {};
  private lotteryUnlockNotified = false;

  constructor(
    private resources: ResourcesService,
    private workerState: WorkerStateService,
    private shopState: ShopStateService,
    private essenceShopState: EssenceShopStateService,
    private houseState: HouseStateService,
    private powerState: PowerStateService,
    private streakState: StreakStateService,
    private monsterState: MonsterStateService,
    private lotteryState: LotteryStateService,
    private vesselState: VesselService,
    private missionState: MissionStateService,
    private rewards: RewardService,
    private kitchen: KitchenStateService,
    private primeState: PrimeStateService,
    private familiarState: FamiliarStateService,
    private music: MusicStateService,
    private questState: QuestStateService
  ) {
    this.monsterState.setNowProvider(() => (this.catchingUp ? this.simulatedNow : Date.now()));
    this.startTickLoop();
    this.startAutoSave();
    this.loadFromLocalStorage();
  }

  private getShopMult = (workerIndex: number): number =>
    this.shopState.getShopMultiplierForWorker(workerIndex);

  private getDamageMultiplier(): number {
    return this.powerState.getDamageMultiplier()
      * this.kitchen.getModifiers().damageMultiplier
      * this.music.getModifiers().damageMultiplier;
  }

  /** Multiplicateur d'un coup critique, sans le bonus de musique. */
  private getBaseCriticalDamageFactor(): number {
    const workers = this.workerState.getWorkers();
    const workersAvailable = this.workerState.getWorkersAvailable();
    const kitchenModifiers = this.kitchen.getModifiers();
    const solarBonuses = this.houseState.getSolarBonuses();
    const minerLevel = workersAvailable[MINER_WORKER_INDEX]?.level ?? 0;
    const { totalMultiplier } = getCriticalHitStats(minerLevel);
    const shopDamageBonus = this.shopState.getUnlockBonus('critical-hit', 'damage');
    return (isCriticalHitUnlocked(workers, workersAvailable) ? totalMultiplier : 1)
      * (1 + shopDamageBonus)
      * (1 + kitchenModifiers.criticalDamageBonus)
      * solarBonuses.criticalDamageMultiplier;
  }

  /** Or gagné par seconde hors combat : c'est le revenu AFK affiché. */
  private afkGoldPerSecond(): number {
    const workers = this.workerState.getWorkers();
    const workersAvailable = this.workerState.getWorkersAvailable();
    const damageMult = this.getDamageMultiplier();
    const streakMult = this.streakState.getMultiplier(workers, workersAvailable);
    const solarBonuses = this.houseState.getSolarBonuses();
    const baseAutoPerSecond =
      this.workerState.calculateClicksPerSecond(this.getShopMult) * damageMult;
    const baseClickValue =
      this.workerState.getCurrentClickValue(this.getShopMult) * damageMult;
    const solarAutoPerSecond = baseAutoPerSecond * solarBonuses.autoDamageMultiplier;
    const solarExchange = this.houseState.getSolarDamageExchange(baseClickValue, solarAutoPerSecond);
    return (baseAutoPerSecond + solarExchange.autoDamageBonus)
      * solarBonuses.autoDamageMultiplier
      * streakMult;
  }

  private getKitchenSaveData(): KitchenSaveData {
    return this.kitchen.getSaveData();
  }

  private getUnlockContext(): UnlockContext {
    return {
      clicks: this.resources.getClicks(),
      totalManualClicks: this.resources.getTotalManualClicks(),
      getWorkerLevel: (workerIndex) => this.workerState.getWorkerLevel(workerIndex),
      getPlannedCombatWins: (combatId) => this.monsterState.getPlannedCombatWinCount(combatId),
      getRespect: () => this.primeState.getRespect(),
      getFamiliarLevel: (monsterId) => this.familiarState.getLevel(monsterId),
      getCounter: (counterId) => this.getProfileCounter(counterId),
      getQuestCompleted: (questId) => this.questState.isClaimed(questId),
    };
  }

  private getProfileCounter(counterId: string): number {
    if (counterId === MONSTER_KILLS_COUNTER) {
      return Object.values(this.monsterState.getKillCounts()).reduce((total, count) => total + count, 0);
    }
    if (counterId.startsWith(`${MONSTER_KILLS_COUNTER}:`)) {
      const monsterId = counterId.slice(MONSTER_KILLS_COUNTER.length + 1);
      return this.monsterState.getKillCounts()[monsterId] ?? 0;
    }
    if (counterId === CAMPAIGN_TIERS_COUNTER) {
      return Object.values(this.monsterState.getPlannedCombatWins()).filter((wins) => wins >= 1).length;
    }
    return this.questState.getCounter(counterId);
  }

  private isPrimeBoardUnlocked(): boolean {
    return (this.workerState.getWorkerLevel(ARCHITECT_WORKER_INDEX) ?? 0) >= PRIME_LEVEL_REQUIRED;
  }

  private primeNow(): number {
    return this.catchingUp ? this.simulatedNow : Date.now();
  }

  private startTickLoop(): void {
    if (this.tickIntervalId != null) return;
    this.lastTickAt = Date.now();
    this.tickIntervalId = setInterval(() => this.catchUpTicks(), TICK_MS);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') this.catchUpTicks();
      });
    }
  }

  /**
   * Le navigateur ralentit ou suspend les timers quand l’onglet est en arrière-plan.
   * On rejoue les ticks manqués à partir du temps réel, combats inclus.
   */
  private catchUpTicks(): void {
    const now = Date.now();
    let ticks = Math.floor((now - this.lastTickAt) / TICK_MS);
    if (ticks <= 0) return;
    const capped = ticks > MAX_CATCH_UP_TICKS;
    if (capped) ticks = MAX_CATCH_UP_TICKS;

    const batchRewards = ticks >= TICKS_PER_SECOND;
    if (batchRewards) this.rewards.beginBatch();
    this.catchingUp = true;
    let monsterDied = false;
    try {
      for (let i = 0; i < ticks; i++) {
        this.simulatedNow = this.lastTickAt + (i + 1) * TICK_MS;
        if (this.runGameTick()) monsterDied = true;
      }
    } finally {
      this.catchingUp = false;
      if (batchRewards) this.rewards.endBatch();
    }

    this.lastTickAt = capped ? now : this.lastTickAt + ticks * TICK_MS;
    if (monsterDied) this.saveToLocalStorage();
  }

  private runGameTick(): boolean {
    const workers = this.workerState.getWorkers();
    const workersAvailable = this.workerState.getWorkersAvailable();
    const streakMult = this.streakState.getMultiplier(workers, workersAvailable);
    const damageMult = this.getDamageMultiplier();
    const solarBonuses = this.houseState.getSolarBonuses();
    const baseAutoPerSecond =
      this.workerState.calculateClicksPerSecond(this.getShopMult) * damageMult;
    const baseClickValue =
      this.workerState.getCurrentClickValue(this.getShopMult) * damageMult;
    const solarAutoPerSecond =
      baseAutoPerSecond * solarBonuses.autoDamageMultiplier;
    const solarExchange =
      this.houseState.getSolarDamageExchange(baseClickValue, solarAutoPerSecond);
    const music = this.music.getModifiers();
    let autoPerTick =
      ((baseAutoPerSecond + solarExchange.autoDamageBonus)
        * solarBonuses.autoDamageMultiplier
        * streakMult) / TICKS_PER_SECOND;
    if (music.forceCritical) {
      autoPerTick *= this.getBaseCriticalDamageFactor() * music.criticalDamageMultiplier;
    }
    const zoneBiome = this.monsterState.getSelectedBiome();
    const playerDamageMultiplier = this.familiarState.getPlayerDamageMultiplier(zoneBiome);
    const petPerTick = this.familiarState.getPetDamagePerSecond(zoneBiome) / TICKS_PER_SECOND;
    let monsterDied = false;
    if (this.monsterState.hasCurrentMonster()) {
      monsterDied = this.monsterState.dealDamage(
        autoPerTick * playerDamageMultiplier,
        workers,
        workersAvailable,
        this.getShopMult,
        'afk'
      );
      if (!monsterDied && petPerTick > 0) {
        monsterDied = this.monsterState.dealDamage(petPerTick, workers, workersAvailable, this.getShopMult, 'pet');
      }
    } else {
      this.resources.addClicks(autoPerTick);
    }
    this.resources.tickManaRegen();
    this.streakState.tick(TICKS_PER_SECOND, workers, workersAvailable);
    this.primeState.tick(
      this.primeNow(),
      this.monsterState.getSelectedBiome(),
      this.isPrimeBoardUnlocked(),
      this.houseState.getPrimeHouseBonuses(),
      this.workerState.getBaseProductionPerSecond()
    );
    this.music.tick(this.primeNow());
    const playingSongId = this.music.getPlayingSongId();
    if (playingSongId) this.questState.addMusicSeconds(playingSongId, TICK_MS / 1000);
    const musicSpawn = this.music.getModifiers().constantMonsters ? 1000 : 1;
    this.monsterState.tick(
      workers,
      workersAvailable,
      this.getShopMult,
      solarBonuses.monsterSpawnRateMultiplier * musicSpawn
    );
    this.houseState.tick(1 / TICKS_PER_SECOND, () => {
      this.resources.addResource('bait', 1);
    });
    this.vesselState.tick(workers, workersAvailable);
    if (this.familiarState.consumeAutoEgg(this.simulatedNow)) {
      this.familiarState.placeNextStockedEgg(this.getUnlockContext());
    }
    return monsterDied;
  }

  getState(): Game {
    const clicks = this.resources.getClicks();
    const workers = this.workerState.getWorkers();
    const workersAvailable = this.workerState.getWorkersAvailable();
    const damageMult = this.getDamageMultiplier();
    const streakMultiplier = this.streakState.getMultiplier(workers, workersAvailable);
    const solarBonuses = this.houseState.getSolarBonuses();
    const baseAutoPerSecond =
      this.workerState.calculateClicksPerSecond(this.getShopMult) * damageMult;
    const baseClickValue =
      this.workerState.getCurrentClickValue(this.getShopMult) * damageMult;
    const solarAutoPerSecond =
      baseAutoPerSecond * solarBonuses.autoDamageMultiplier;
    const solarExchange =
      this.houseState.getSolarDamageExchange(baseClickValue, solarAutoPerSecond);
    const valueAutoPerSecond =
      (baseAutoPerSecond + solarExchange.autoDamageBonus)
      * solarBonuses.autoDamageMultiplier
      * streakMultiplier;
    const clickValue = baseClickValue + solarExchange.clickDamageBonus;
    const workerViews = this.workerState.getWorkersView(clicks, this.getShopMult);
    const workersAvailableViews = this.workerState.getWorkersAvailableView(clicks, this.getShopMult);
    [...workerViews, ...workersAvailableViews]
      .filter((worker) => worker.workerType === 'click')
      .forEach((worker) => {
        worker.totalClickDamage = clickValue;
      });
    const getWorkerLevel = (i: number) => this.workerState.getWorkerLevel(i);
    const streakView = this.streakState.getView(workers, workersAvailable);
    const architectLevel = this.workerState.getWorkerLevel(7) ?? 0;
    const farmerLevel = this.workerState.getWorkerLevel(1) ?? 0;
    const astrologueLevel = this.workerState.getWorkerLevel(SUN_WORKER_INDEX) ?? 0;
    const vesselUnlocked = isVesselUnlocked(workers, workersAvailable);
    const missionsUnlocked = this.monsterState.isBiomeUnlocked('beach');
    const missionSlots = this.missionState.getView(missionsUnlocked, this.getUnlockContext());

    const damageBuffActive = this.powerState.isDamageBuffActive();
    const damageBuffEnd = this.powerState.getDamageBuffEndTime();
    const damageBuffRemainingSeconds = damageBuffActive
      ? Math.max(0, Math.ceil((damageBuffEnd - Date.now()) / 1000))
      : undefined;

    const weaknessBuffActive = this.powerState.isWeaknessBuffActive();
    const weaknessBuffEnd = this.powerState.getWeaknessBuffEndTime();
    const now = Date.now();
    const DAMAGE_BUFF_DURATION_MS = 60 * 1000;
    const WEAKNESS_BUFF_DURATION_MS = 60 * 1000;
    const powerEffectRemainingPercent: Record<string, number> = {};
    if (damageBuffActive && damageBuffEnd > now) {
      powerEffectRemainingPercent[DAMAGE_DOUBLE_POWER_ID] = Math.max(
        0,
        Math.min(100, (100 * (damageBuffEnd - now)) / DAMAGE_BUFF_DURATION_MS)
      );
    }
    if (weaknessBuffActive && weaknessBuffEnd > now) {
      powerEffectRemainingPercent[WEAKNESS_POWER_ID] = Math.max(
        0,
        Math.min(100, (100 * (weaknessBuffEnd - now)) / WEAKNESS_BUFF_DURATION_MS)
      );
    }

    const powerWorkerLevel =
      workersAvailable[POWER_WORKER_INDEX]?.level ?? 0;

    const powerManaStats = getManaStatsFromPowerWorker(powerWorkerLevel);
    const effectiveMaxMana =
      DEFAULT_MAX_MANA +
      powerManaStats.manaMax +
      this.shopState.getManaMaxBonus();
    const baseManaRegenPerSecond = 0.5;
    const effectiveRegenPerSecond =
      baseManaRegenPerSecond +
      powerManaStats.manaRegen +
      this.shopState.getManaRegenBonus();
    this.resources.setMaxMana(effectiveMaxMana);
    this.resources.setManaRegenPerTick(effectiveRegenPerSecond / TICKS_PER_SECOND);

    return {
      clicks,
      mana: this.resources.getMana(),
      maxMana: this.resources.getMaxMana(),
      totalManualClicks: this.resources.getTotalManualClicks(),
      workers: workerViews,
      workersAvailable: workersAvailableViews,
      clickValue,
      valueAutoPerSecond,
      shopItems: this.shopState.getShopItemsView(
        getWorkerLevel,
        (combatId) => this.monsterState.getPlannedCombatWinCount(combatId),
        () => this.primeState.getRespect()
      ),
      powersAvailable: this.powerState.getPowersAvailableView(),
      sunUnlocked: isSunUnlocked(workers, workersAvailable),
      sunDamageMultiplier: (() => {
        if (!isSunUnlocked(workers, workersAvailable)) return undefined;
        const astrologue = workersAvailable[SUN_WORKER_INDEX];
        return this.getSunStats(astrologue?.level ?? 0).damageMultiplier;
      })(),
      sunSpeedFactor: (() => {
        if (!isSunUnlocked(workers, workersAvailable)) return undefined;
        const astrologue = workersAvailable[SUN_WORKER_INDEX];
        return this.getSunStats(astrologue?.level ?? 0).speedFactor;
      })(),
      sunSizeFactor: (() => {
        if (!isSunUnlocked(workers, workersAvailable)) return undefined;
        const astrologue = workersAvailable[SUN_WORKER_INDEX];
        return this.getSunStats(astrologue?.level ?? 0).sizeFactor;
      })(),
      solarAreaExpanded: this.houseState.isSolarHubUnlocked(),
      activeSolarColor: solarBonuses.activeColor ?? undefined,
      powerUnlocked: isPowerUnlocked(workers, workersAvailable),
      criticalHitUnlocked: isCriticalHitUnlocked(workers, workersAvailable),
      streakUnlocked: streakView.streakUnlocked,
      streakBarCurrent: streakView.streakBarCurrent,
      streakBarMax: streakView.streakBarMax,
      streakActive: streakView.streakActive,
      streakDamageMultiplier: streakView.streakDamageMultiplier,
      damageBuffActive,
      damageBuffMultiplier: damageBuffActive ? this.powerState.getDamageMultiplier() : undefined,
      damageBuffRemainingSeconds,
      weaknessBuffActive,
      powerEffectRemainingPercent: Object.keys(powerEffectRemainingPercent).length
        ? powerEffectRemainingPercent
        : undefined,
      monsterUnlocked: this.monsterState.isMonsterUnlocked(workers, workersAvailable),
      explorerUnlocked: isExplorerUnlocked(workers, workersAvailable),
      selectedBiome: this.monsterState.getSelectedBiome(),
      selectedZone: this.monsterState.getSelectedZone(),
      unlockedBiomes: this.monsterState.getUnlockedBiomes(),
      unlockedZones: this.monsterState.getUnlockedZones(),
      currentMonster: this.monsterState.getCurrentMonsterView(workers, workersAvailable),
      queuedMonsterCount: this.monsterState.getQueuedMonsterCount(),
      encounterMeterPercent: this.monsterState.getEncounterMeterPercent(),
      monsterEssence: this.resources.getMonsterEssence(),
      essenceShopUnlocked: architectLevel >= 1,
      essenceShopItems: this.essenceShopState.getItemsView(),
      essenceShopStats: this.essenceShopState.getStats(),
      housesUnlocked: farmerLevel >= HOUSE_LEVEL_REQUIRED,
      houses: farmerLevel >= HOUSE_LEVEL_REQUIRED || vesselUnlocked || astrologueLevel >= 75
        ? this.houseState.getHousesView(
          workersAvailable[VESSEL_WORKER_INDEX]?.level ?? 0,
          astrologueLevel,
          this.workerState.getWorkerLevel(KITCHEN_EXPLORER_INDEX) ?? 0,
          this.workerState.getWorkerLevel(ARCHITECT_WORKER_INDEX) ?? 0
        )
        : undefined,
      resources: this.resources.getResourceStocks().filter((resource) =>
        areEggsUnlocked((workerIndex) => this.workerState.getWorkerLevel(workerIndex))
        || !isEggResourceId(resource.id)
      ),
      plannedCombats: this.monsterState.getPlannedCombats(workers, workersAvailable),
      missionsUnlocked,
      missionSlots,
      primeBoard: this.primeState.getView(
        this.primeNow(),
        this.monsterState.getSelectedBiome(),
        this.isPrimeBoardUnlocked(),
        this.getUnlockContext(),
        this.houseState.getPrimeHouseBonuses(),
        this.workerState.getBaseProductionPerSecond(),
        this.afkGoldPerSecond()
      ),
      resourceTrades: this.getResourceTradesView(),
      lottery: this.lotteryView(),
      music: this.music.getView(Date.now(), this.getUnlockContext()),
      kitchen: this.kitchen.getView(this.getUnlockContext()),
      missionSlotsUnlocked: this.missionState.getUnlockedSlots(),
      nextMissionSlotCost: this.missionState.getNextSlotCost(),
      vesselUnlocked,
      activeVessels: this.vesselState.getActiveVesselsView(),
      acteActual: 1,
      loreHistory: this.loreHistory,
      monsterKillCounts: this.monsterState.getKillCounts(),
      showDamageNumbers: this.showDamageNumbers,
      showCriticalHitNumbers: this.showCriticalHitNumbers,
      featureColors: this.featureColors,
      breeding: this.familiarState.getView(
        this.monsterState.getSelectedBiome(),
        this.getUnlockContext(),
        this.monsterState.getEligibleMonsters(workers, workersAvailable).map((monster) => ({
          id: monster.id,
          name: monster.name,
        })),
        PRIME_MERCHANTS
          .filter((merchant) => !this.primeState.getPresentMerchantIds(this.primeNow()).includes(merchant.id))
          .map((merchant) => ({ id: merchant.id, name: merchant.name })),
        this.lotteryView().luck
      ),
      quests: this.questState.getView(this.getUnlockContext()),
    };
  }

  click(valueMultiplier = 1, clientX?: number, clientY?: number): void {
    this.resources.incrementTotalManualClicks();
    if (this.familiarState.advanceIncubation()) this.saveToLocalStorage();
    const workers = this.workerState.getWorkers();
    const workersAvailable = this.workerState.getWorkersAvailable();
    const damageMultiplier = this.getDamageMultiplier();
    const solarBonuses = this.houseState.getSolarBonuses();
    const kitchenModifiers = this.kitchen.getModifiers();
    const baseClickValue =
      this.workerState.getCurrentClickValue(this.getShopMult) * damageMultiplier;
    const baseAutoPerSecond =
      this.workerState.calculateClicksPerSecond(this.getShopMult) * damageMultiplier;
    const solarAutoPerSecond =
      baseAutoPerSecond * solarBonuses.autoDamageMultiplier;
    const solarExchange =
      this.houseState.getSolarDamageExchange(baseClickValue, solarAutoPerSecond);
    let value = baseClickValue + solarExchange.clickDamageBonus;

    let criticalHit = false;
    const criticalHitUnlocked = isCriticalHitUnlocked(workers, workersAvailable);
    const shopChanceBonus = this.shopState.getUnlockBonus('critical-hit', 'chance');
    const sunChanceBonus = this.shopState.getUnlockBonus('sun', 'chance');
    if (
      criticalHitUnlocked
      || solarBonuses.criticalChanceBonus > 0
      || shopChanceBonus > 0
      || sunChanceBonus > 0
      || kitchenModifiers.criticalChanceBonus > 0
    ) {
      const miner = workersAvailable[MINER_WORKER_INDEX];
      const minerLevel = miner?.level ?? 0;
      const { totalChance, totalMultiplier } = getCriticalHitStats(minerLevel);
      const shopDamageBonus = this.shopState.getUnlockBonus('critical-hit', 'damage');
      const houseChanceBonus = this.houseState.getCriticalHitChanceBonus();
      const criticalChance = (criticalHitUnlocked ? totalChance : 0)
        + shopChanceBonus
        + houseChanceBonus
        + sunChanceBonus
        + solarBonuses.criticalChanceBonus
        + kitchenModifiers.criticalChanceBonus;
      const criticalMultiplier = (criticalHitUnlocked ? totalMultiplier : 1)
        * (1 + shopDamageBonus)
        * (1 + kitchenModifiers.criticalDamageBonus)
        * solarBonuses.criticalDamageMultiplier;
      if (Math.random() < criticalChance) {
        value *= criticalMultiplier;
        criticalHit = true;
      }
    }

    const music = this.music.getModifiers();
    if (music.forceCritical && !criticalHit) {
      value *= this.getBaseCriticalDamageFactor();
      criticalHit = true;
    }
    if (criticalHit) value *= music.criticalDamageMultiplier;

    this.streakState.onClick(workers, workersAvailable, solarBonuses.streakClickMultiplier);
    value *= this.streakState.getMultiplier(workers, workersAvailable);

    if (this.monsterState.isMonsterUnlocked(workers, workersAvailable) && this.monsterState.hasCurrentMonster()) {
      const damage = value * valueMultiplier;
      const zoneDamage = damage * this.familiarState.getPlayerDamageMultiplier(
        this.monsterState.getSelectedBiome()
      );
      if (criticalHit) {
        if (this.showCriticalHitNumbers) this.showCriticalHit(zoneDamage, clientX, clientY);
      } else if (this.showDamageNumbers) {
        this.showDamage(zoneDamage, clientX, clientY);
      }
      if (this.monsterState.dealDamage(zoneDamage, workers, workersAvailable, this.getShopMult, 'click')) {
        this.saveToLocalStorage();
      }
      this.resources.addManaOnClick(0.5 + solarBonuses.manaPerClickBonus);
      return;
    }

    const damage = value * valueMultiplier;
    if (criticalHit) {
      if (this.showCriticalHitNumbers) this.showCriticalHit(damage, clientX, clientY);
    } else if (this.showDamageNumbers) {
      this.showDamage(damage, clientX, clientY);
    }
    this.resources.addClicks(value * valueMultiplier * solarBonuses.clickRewardMultiplier);
    this.resources.addManaOnClick(0.5 + solarBonuses.manaPerClickBonus);
  }

  clickSun(event?: MouseEvent): void {
    const workers = this.workerState.getWorkers();
    const workersAvailable = this.workerState.getWorkersAvailable();
    if (!isSunUnlocked(workers, workersAvailable)) return;
    const astrologue = workersAvailable[SUN_WORKER_INDEX];
    const sunMult = this.getSunStats(astrologue?.level ?? 0).damageMultiplier;
    this.click(sunMult, event?.clientX, event?.clientY);
  }

  showCriticalHit(value: number, clientX?: number, clientY?: number): void {
    this.showDamage(value, clientX, clientY, 'critical-hit-popup');
  }

  private showDamage(value: number, clientX?: number, clientY?: number, className = 'damage-popup'): void {
    const x = clientX ?? window.innerWidth / 2;
    const y = clientY ?? window.innerHeight / 2;
    const criticalHitPopup = document.createElement('div');
    criticalHitPopup.className = className;
    criticalHitPopup.innerHTML = formatNumberValue(value, 2);
    criticalHitPopup.style.left = `${x}px`;
    criticalHitPopup.style.top = `${y}px`;
    document.body.appendChild(criticalHitPopup);
    setTimeout(() => criticalHitPopup.remove(), 1000);
  }

  upgradeWorker(workerIndex: number, levels: number | 'max' = 1): boolean {
    return this.workerState.upgradeWorker(workerIndex, this.getShopMult, levels);
  }

  getWorkerUpgradePricePreview(
    workerIndex: number,
    levels: number | 'max'
  ): WorkerUpgradePricePreview {
    return this.workerState.getUpgradePricePreview(workerIndex, levels);
  }

  /**
   * Retourne les stats à afficher dans le popup "Infos" du worker (ex. Mineur : chance critique, dégâts critique).
   */
  getWorkerInfoStats(workerIndex: number): WorkerInfoStats {
    const workers = this.workerState.getWorkers();
    const workersAvailable = this.workerState.getWorkersAvailable();
    const lines: WorkerInfoLine[] = [];

    if (workerIndex === MINER_WORKER_INDEX) {
      const miner = workersAvailable[MINER_WORKER_INDEX];
      const minerLevel = miner?.level ?? 0;
      const { totalChance, totalMultiplier } = getCriticalHitStats(minerLevel);
      const shopChanceBonus = this.shopState.getUnlockBonus('critical-hit', 'chance');
      const shopDamageBonus = this.shopState.getUnlockBonus('critical-hit', 'damage');
      const houseChanceBonus = this.houseState.getCriticalHitChanceBonus();
      const sunChanceBonus = this.shopState.getUnlockBonus('sun', 'chance');
      const kitchenModifiers = this.kitchen.getModifiers();
      const chancePercent = (
        totalChance + shopChanceBonus + houseChanceBonus + sunChanceBonus
        + kitchenModifiers.criticalChanceBonus
      ) * 100;
      lines.push(
        { label: 'Chance de coup critique', value: `${chancePercent.toFixed(1)} %` },
        { label: 'Dégâts critique', value: `×${(totalMultiplier * (1 + shopDamageBonus) * (1 + kitchenModifiers.criticalDamageBonus)).toFixed(2)}` }
      );
    }

    if (workerIndex === SMITH_WORKER_INDEX) {
      const smithLevel = getSmithLevel(workers, workersAvailable);
      const stats = getStreakStats(
        smithLevel,
        undefined,
        this.streakState.getUpgradeBonuses()
      );
      lines.push(
        { label: 'Multiplicateur streak', value: `×${stats.damageMultiplier}` },
        { label: 'Clics pour activer la barre', value: `${stats.numberOfClicksRequiredForBar}` },
        { label: 'Descente barre (par s)', value: `${stats.speedOfDecreaseOfBar}` }
      );
    }

    if (workerIndex === SUN_WORKER_INDEX) {
      const astrologue = workersAvailable[SUN_WORKER_INDEX];
      const level = astrologue?.level ?? 0;
      const sun = this.getSunStats(level);
      lines.push(
        { label: 'Dégâts clic soleil', value: `×${sun.damageMultiplier}` },
        { label: 'Vitesse rotation soleil', value: `${(100 / sun.speedFactor).toFixed(0)} %` },
        { label: 'Taille soleil', value: `${(sun.sizeFactor * 100).toFixed(0)} %` }
      );
    }

    if (workerIndex === POWER_WORKER_INDEX) {
      const magicien = workersAvailable[POWER_WORKER_INDEX];
      const level = magicien?.level ?? 0;
      const manaStats = getManaStatsFromPowerWorker(level);
      const effectiveMaxMana = DEFAULT_MAX_MANA + manaStats.manaMax + this.shopState.getManaMaxBonus();
      const baseRegen = 0.5;
      const effectiveRegen = baseRegen + manaStats.manaRegen + this.shopState.getManaRegenBonus();
      lines.push(
        { label: 'Mana max', value: `${effectiveMaxMana}` },
        { label: 'Régénération mana', value: `${effectiveRegen.toFixed(2)}/s` }
      );
    }

    if (workerIndex === VESSEL_WORKER_INDEX) {
      const vessel = getVesselUpgradeStats(workers, workersAvailable);
      const freqPercent = vessel.spawnIntervalFactor <= 0 ? 0 : (100 / vessel.spawnIntervalFactor - 100);
      const speedPercent = (
        1 + this.shopState.getUnlockBonus('vessel', 'speed')
      ) * 100;
      lines.push(
        { label: 'Vitesse de déplacement vaisseaux', value: `${speedPercent.toFixed(0)} %` },
        { label: 'Vitesse apparition vaisseaux', value: `+${freqPercent.toFixed(0)} %` },
        { label: 'Gain récompenses vaisseaux', value: `×${vessel.rewardMultiplier.toFixed(2)}` }
      );
    }

    if (workerIndex === 0) {
      const epee = workersAvailable[0];
      // Description gérée par workerDescription (WorkerAreaComponent)
    }

    if (workerIndex === 1) {
      const farmer = workersAvailable[1];
      const level = farmer?.level ?? 0;
      // Description gérée par workerDescription (WorkerAreaComponent)
    }

    return { lines };
  }

  canBuyShopItem(price: number): boolean {
    return this.shopState.canBuyShopItem(price);
  }

  buyShopItem(shopItemIndex: number): void {
    this.shopState.buyShopItem(shopItemIndex);
  }

  canBuyEssenceShopItem(itemIndex: number): boolean {
    return this.isEssenceShopItemUnlocked(itemIndex) && this.essenceShopState.canBuyItem(itemIndex);
  }

  isEssenceShopItemUnlocked(itemIndex: number): boolean {
    const item = this.essenceShopState.getItems()[itemIndex];
    if (!item) return false;
    return item.unlockMethod?.isUnlocked(this.getUnlockContext()) ?? true;
  }

  buyEssenceShopItem(itemIndex: number): boolean {
    if (!this.canBuyEssenceShopItem(itemIndex)) return false;
    return this.essenceShopState.buy(itemIndex);
  }

  buyHouse(houseIndex: number): boolean {
    const geometerLevel = this.workerState.getWorkerLevel(VESSEL_WORKER_INDEX) ?? 0;
    const astrologueLevel = this.workerState.getWorkerLevel(SUN_WORKER_INDEX) ?? 0;
    const explorerLevel = this.workerState.getWorkerLevel(KITCHEN_EXPLORER_INDEX) ?? 0;
    const architectLevel = this.workerState.getWorkerLevel(ARCHITECT_WORKER_INDEX) ?? 0;
    return this.houseState.buy(
      houseIndex,
      geometerLevel,
      astrologueLevel,
      explorerLevel,
      architectLevel,
      this.primeState.getRespect()
    );
  }

  startPrime(offerId: string): boolean {
    const offer = this.primeState.getOffer(offerId);
    if (!offer || !this.isPrimeBoardUnlocked()) return false;
    const monster = listMonster.find((entry) => entry.id === offer.monsterId);
    if (!monster) return false;
    const rolledSeconds = this.primeState.getFightDurationSeconds(offerId);
    if (rolledSeconds <= 0) return false;
    const shopStats = this.essenceShopState.getStats();
    const seconds = Math.max(1, Math.floor(rolledSeconds * shopStats.time));
    const production = this.workerState.calculateClicksPerSecond(this.getShopMult);
    const coefficient = this.monsterState.primeHpCoefficient(offer.hpPerSecond) * shopStats.hp;
    const hp = this.monsterState.encounterHp(
      production,
      rolledSeconds,
      coefficient,
      monster.lootMultiplier ?? 1,
      monster.difficulty ?? 1
    );
    const started = this.monsterState.startPrime(monster, seconds, hp)
      && this.primeState.beginFight(offerId);
    if (started) this.saveToLocalStorage();
    return started;
  }

  cancelPrime(): boolean {
    const workers = this.workerState.getWorkers();
    const workersAvailable = this.workerState.getWorkersAvailable();
    const cancelled = this.monsterState.cancelPrime(workers, workersAvailable, this.getShopMult);
    if (!cancelled) return false;
    this.primeState.endFight();
    this.saveToLocalStorage();
    return true;
  }

  applyDevCommand(raw: string): string {
    const text = raw.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const [kind, rawAmount] = text.split(/\s+/);
    if (kind === 'vendeur' || kind === 'marchand') {
      const spawned = this.primeState.forceSpawnTrader(
        this.primeNow(),
        this.houseState.getPrimeHouseBonuses()
      );
      if (spawned) this.saveToLocalStorage();
      return spawned ? 'Un marchand itinérant est arrivé.' : 'Aucun marchand libre.';
    }
    const amount = Number(rawAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return 'Montant invalide. Exemples : or 1000000, essence 100, appat 10, vendeur.';
    }
    if (kind === 'or' || kind === 'thune' || kind === 'thunes') {
      this.resources.addClicks(amount);
    } else if (kind === 'essence') {
      this.resources.addMonsterEssence(amount);
    } else if (kind === 'appat' || kind === 'bait') {
      this.resources.addResource('bait', amount);
    } else {
      return 'Commande inconnue. Utilise or, essence, appat ou vendeur.';
    }
    this.saveToLocalStorage();
    return `Ajouté : ${amount} ${kind}.`;
  }

  getMusicView() {
    return this.music.getView(Date.now(), this.getUnlockContext());
  }

  playMusic(songId: string): boolean {
    const played = this.music.play(songId, Date.now(), this.getUnlockContext());
    if (played) this.saveToLocalStorage();
    return played;
  }

  registerMusicClick(): boolean {
    return this.music.registerClick(Date.now());
  }

  buyPrimeTrade(tradeId: string, quantity = 1): boolean {
    const bought = this.primeState.buyTrade(tradeId, this.getUnlockContext(), quantity);
    if (bought) this.saveToLocalStorage();
    return bought;
  }

  getFeatureColors(): FeatureColorSettings {
    return this.featureColors;
  }

  setFeatureColor(id: string, color: string): void {
    if (!/^#[0-9a-fA-F]{6}$/.test(color) || !(id in this.featureColors.features)) return;
    this.featureColors = {
      ...this.featureColors,
      features: { ...this.featureColors.features, [id]: color },
    };
    this.saveToLocalStorage();
  }

  setHouseTagColor(tag: string, color: string): void {
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) return;
    this.featureColors = {
      ...this.featureColors,
    };
    this.saveToLocalStorage();
  }

  cookDish(dishId: string): boolean {
    const cooked = this.kitchen.cook(dishId, this.getUnlockContext());
    if (cooked) {
      this.questState.recordDish();
      this.saveToLocalStorage();
    }
    return cooked;
  }

  claimQuest(questId: string): boolean {
    const claimed = this.questState.claim(questId, this.getUnlockContext());
    if (claimed) this.saveToLocalStorage();
    return claimed;
  }

  useDish(dishId: string): boolean {
    const used = this.kitchen.use(dishId, this.getUnlockContext());
    if (used) this.saveToLocalStorage();
    return used;
  }

  getCanBuyPower(price: number): boolean {
    return this.powerState.getCanBuyPower(price);
  }

  buyPower(powerIndex: number): void {
    this.powerState.buyPower(powerIndex);
  }

  getCanCastPower(powerIndex: number): boolean {
    if (this.powerState.isPowerOnCooldown(powerIndex)) return false;
    const cost = this.getPowerManaCost(powerIndex);
    const baitCost = this.getPowerBaitCost(powerIndex);
    return cost != null
      && this.resources.canSpendMana(cost)
      && (baitCost <= 0 || this.resources.getResourceAmount('bait') >= baitCost)
      && this.powerState.hasPowerEffect(powerIndex);
  }

  getPowerManaCost(powerIndex: number): number | null {
    const base = this.powerState.getPowerManaCost(powerIndex);
    if (base == null) return null;
    const mult = this.shopState.getPowerManaMultiplier(
      this.powerState.getPowersAvailable()[powerIndex]?.id ?? ''
    );
    return Math.max(1, Math.floor(base * mult));
  }

  private getSunStats(astrologueLevel: number): ReturnType<typeof getSunUpgradeStats> {
    const stats = getSunUpgradeStats(astrologueLevel);
    return {
      ...stats,
      damageMultiplier: stats.damageMultiplier
        * (1 + this.shopState.getUnlockBonus('sun', 'damage')),
      speedFactor: stats.speedFactor
        / (1 + this.shopState.getUnlockBonus('sun', 'speed')),
      sizeFactor: stats.sizeFactor
        * (1 + this.shopState.getUnlockBonus('sun', 'size')),
    };
  }

  getPowerBaitCost(powerIndex: number): number {
    return this.powerState.getPowerBaitCost(powerIndex);
  }

  castPower(powerIndex: number): void {
    const cost = this.getPowerManaCost(powerIndex);
    const power = this.powerState.getPowersAvailable()[powerIndex];
    const cooldownSeconds = power == null
      ? undefined
      : Math.max(0, Math.floor(
        this.shopState.getPowerCooldownSeconds(power.id, power.cooldownSeconds)
      ));
    const upgrades = power == null
      ? { duration: 1, strength: 1 }
      : {
        duration: this.shopState.getPowerDurationMultiplier(power.id),
        strength: this.shopState.getPowerStrengthMultiplier(power.id),
      };
    const bonuses = this.houseState.getVesselRushBonuses();
    const vesselCountBonus = Math.floor(
      this.shopState.getUnlockBonus('vessel-rush', 'count')
    );
    this.powerState.castPower(
      this.getShopMult,
      powerIndex,
      cost ?? undefined,
      (count, durationSeconds) => this.vesselState.summonVesselRush(
        count + bonuses.vesselCount + vesselCountBonus,
        durationSeconds + bonuses.durationSeconds
      ),
      cooldownSeconds,
      upgrades
    );
  }

  clickVessel(instanceId: string): void {
    const workers = this.workerState.getWorkers();
    const workersAvailable = this.workerState.getWorkersAvailable();
    const collected = this.vesselState.clickVessel(instanceId, workers, workersAvailable, this.getShopMult);
    if (collected) this.questState.recordVesselClick();
  }

  startPlannedCombat(combatId: string): boolean {
    const workers = this.workerState.getWorkers();
    const workersAvailable = this.workerState.getWorkersAvailable();
    const started = this.monsterState.startPlannedCombat(combatId, workers, workersAvailable);
    if (started) this.saveToLocalStorage();
    return started;
  }

  cancelPlannedCombat(): boolean {
    const workers = this.workerState.getWorkers();
    const workersAvailable = this.workerState.getWorkersAvailable();
    const cancelled = this.monsterState.cancelPlannedCombat(workers, workersAvailable, this.getShopMult);
    if (cancelled) this.saveToLocalStorage();
    return cancelled;
  }

  usePlannedCombatBait(combatId: string): boolean {
    const workers = this.workerState.getWorkers();
    const workersAvailable = this.workerState.getWorkersAvailable();
    const used = this.monsterState.usePlannedCombatBait(combatId, workers, workersAvailable);
    if (used) {
      this.saveToLocalStorage();
    }
    return used;
  }

  unlockNextMissionSlot(): boolean {
    const unlocked = this.missionState.unlockNextSlot();
    if (unlocked) this.saveToLocalStorage();
    return unlocked;
  }

  rerollMission(slotId: number): boolean {
    const rerolled = this.missionState.reroll(slotId);
    if (rerolled) this.saveToLocalStorage();
    return rerolled;
  }

  markMissionsSeen(): void {
    this.missionState.markSeen();
    this.primeState.markSeen();
    this.saveToLocalStorage();
  }

  hasUnseenMissions(): boolean {
    return this.missionState.getUnseen();
  }

  hasUnseenPrimes(): boolean {
    return this.primeState.getUnseen();
  }

  getResourceTradesView(): ResourceTradeView[] {
    const context = this.getUnlockContext();
    return listResourceTrade.map((trade) => ({
      id: trade.id,
      name: trade.name,
      inputResourceId: trade.inputResourceId,
      inputAmount: trade.inputAmount,
      outputResourceId: trade.outputResourceId,
      outputAmount: trade.outputAmount,
      priceCoefficient: trade.priceCoefficient,
      tradedCount: this.resourceTradeCounts[trade.id] ?? 0,
      unlocked: trade.unlockMethod?.isUnlocked(context) ?? true,
    }));
  }

  getResourceTradeCost(tradeId: string, quantity: number): number {
    const trade = listResourceTrade.find((entry) => entry.id === tradeId);
    if (!trade) {
      return Infinity;
    }
    return getResourceTradeCost(trade, quantity, this.resourceTradeCounts[trade.id] ?? 0);
  }

  getMaxResourceTradeQuantity(tradeId: string): number {
    const trade = listResourceTrade.find((entry) => entry.id === tradeId);
    if (!trade) {
      return 0;
    }
    return getMaxResourceTradeQuantity(
      trade,
      this.resources.getResourceAmount(trade.inputResourceId),
      this.resourceTradeCounts[trade.id] ?? 0
    );
  }

  tradeResource(tradeId: string, quantity: number): boolean {
    const trade = listResourceTrade.find((entry) => entry.id === tradeId);
    if (
      !trade
      || typeof quantity !== 'number'
      || !Number.isSafeInteger(quantity)
      || quantity <= 0
      || !(trade.unlockMethod?.isUnlocked(this.getUnlockContext()) ?? true)
    ) {
      return false;
    }

    const cost = this.getResourceTradeCost(tradeId, quantity);
    if (!Number.isFinite(cost) || !this.resources.spendResources([
      { resourceId: trade.inputResourceId, amount: cost },
    ])) {
      return false;
    }

    this.resources.addResource(trade.outputResourceId, trade.outputAmount * quantity);
    this.resourceTradeCounts[trade.id] = (this.resourceTradeCounts[trade.id] ?? 0) + quantity;
    this.saveToLocalStorage();
    return true;
  }

  private setResourceTradeCounts(counts?: Record<string, number>): void {
    this.resourceTradeCounts = {};
    listResourceTrade.forEach((trade) => {
      const count = counts && counts[trade.id];
      this.resourceTradeCounts[trade.id] = typeof count === 'number'
        && Number.isSafeInteger(count) && count >= 0 ? count : 0;
    });
  }

  getNavigationNotificationState(): NavigationNotificationState {
    return {
      seenShopItemKeys: [...this.navigationNotificationState.seenShopItemKeys],
      seenHouseIds: [...this.navigationNotificationState.seenHouseIds],
      seenDishIds: [...this.navigationNotificationState.seenDishIds],
      essenceShopSeen: this.navigationNotificationState.essenceShopSeen,
      lotterySeen: this.navigationNotificationState.lotterySeen === true,
    };
  }

  setNavigationNotificationState(state: NavigationNotificationState): void {
    this.navigationNotificationState = {
      seenShopItemKeys: [...state.seenShopItemKeys],
      seenHouseIds: [...state.seenHouseIds],
      seenDishIds: [...(state.seenDishIds ?? [])],
      essenceShopSeen: state.essenceShopSeen,
      lotterySeen: state.lotterySeen === true,
    };
    this.saveToLocalStorage();
  }

  setSelectedBiome(biome: MonsterBiomeId): boolean {
    const workers = this.workerState.getWorkers();
    const workersAvailable = this.workerState.getWorkersAvailable();
    if (
      !isMonsterBiomeId(biome)
      || !isExplorerUnlocked(workers, workersAvailable)
      || !this.monsterState.isBiomeUnlocked(biome)
    ) return false;
    this.monsterState.setSelectedBiome(biome);
    this.saveToLocalStorage();
    return true;
  }

  setSelectedZone(zone: MonsterZoneId): boolean {
    const workers = this.workerState.getWorkers();
    const workersAvailable = this.workerState.getWorkersAvailable();
    if (
      !isMonsterZoneId(zone)
      || !isExplorerUnlocked(workers, workersAvailable)
      || !this.monsterState.isZoneUnlocked(zone)
    ) return false;
    this.monsterState.setSelectedZone(zone);
    this.saveToLocalStorage();
    return true;
  }

  placeEgg(slotId: number, monsterId: string): boolean {
    const placed = this.familiarState.placeEgg(slotId, monsterId, this.getUnlockContext());
    if (placed) this.saveToLocalStorage();
    return placed;
  }

  clickEgg(slotId: number): boolean {
    const before = this.familiarState.getSaveData().incubations.find((slot) => slot.slotId === slotId)?.clicks;
    const hatched = this.familiarState.clickEgg(slotId);
    const after = this.familiarState.getSaveData().incubations.find((slot) => slot.slotId === slotId)?.clicks;
    if (hatched || after !== before) this.saveToLocalStorage();
    return hatched;
  }

  unlockEggSlot(): boolean {
    const unlocked = this.familiarState.unlockNextSlot(this.getUnlockContext());
    if (unlocked) this.saveToLocalStorage();
    return unlocked;
  }

  useFamiliarAction(monsterId: string, actionId: string, choiceId?: string): boolean {
    const action = this.familiarState.beginAction(monsterId, actionId, choiceId, Date.now());
    if (!action) return false;
    const worked = this.runFamiliarEffects(action, choiceId);
    if (!worked) this.familiarState.clearCooldown(monsterId, actionId);
    if (worked) this.saveToLocalStorage();
    return worked;
  }

  toggleAutoEggs(): boolean {
    const toggled = this.familiarState.toggleAutoEgg(Date.now());
    if (toggled) this.saveToLocalStorage();
    return toggled;
  }

  private lotteryView() {
    return this.lotteryState.getView(this.getUnlockContext(), this.monsterState.getSelectedBiome());
  }

  private runFamiliarEffects(action: FamiliarAction, choiceId?: string): boolean {
    let worked = false;
    const rushCount = action.effects.find((effect) => effect.type === 'summon-vessels');
    const rushDuration = action.effects.find((effect) => effect.type === 'vessel-duration');
    if (rushCount) {
      const rush = this.tunedFamiliarVessels(rushCount.value, rushDuration?.value ?? 0);
      if (rush.count > 0) {
        this.vesselState.summonVesselRush(rush.count, rush.duration);
        worked = true;
      }
    }
    action.effects.forEach((effect) => {
      if (effect.type === 'force-spawn') {
        worked = this.monsterState.spawnChosenMonster(
          choiceId,
          this.workerState.getWorkers(),
          this.workerState.getWorkersAvailable(),
          this.getShopMult
        ) || worked;
      }
      if (effect.type === 'call-merchant') {
        worked = this.primeState.forceSpawnTrader(
          this.primeNow(),
          this.houseState.getPrimeHouseBonuses(),
          choiceId
        ) || worked;
      }
      if (effect.type === 'spawn-vessel') {
        const vessels = this.tunedFamiliarVessels(effect.value, 0);
        if (vessels.count > 0) {
          this.vesselState.spawnNow(vessels.count);
          worked = true;
        }
      }
    });
    return worked;
  }

  /** Mêmes bonus de nombre et de durée que le sort Rafale stellaire, sur une base propre au familier. */
  private tunedFamiliarVessels(baseCount: number, baseDuration: number): { count: number; duration: number } {
    const house = this.houseState.getVesselRushBonuses();
    const count = Math.floor(
      baseCount
      + this.shopState.getUnlockBonus('power:vessel-rush', 'effect')
      + house.vesselCount
      + this.shopState.getUnlockBonus('vessel-rush', 'count')
    );
    const duration = (baseDuration + this.shopState.getUnlockBonus('power:vessel-rush', 'buff-seconds'))
      * this.shopState.getPowerDurationMultiplier('vessel-rush')
      + house.durationSeconds;
    return { count: Math.max(0, count), duration: Math.max(0, duration) };
  }

  activateLottery(): GameReward | null {
    const reward = this.lotteryState.tryActivate(
      this.getUnlockContext(),
      this.monsterState.getSelectedBiome()
    );
    if (!reward) return null;
    if (hasRewardGain(reward)) {
      this.rewards.grant(reward, { notify: true, title: 'Loterie !' });
    }
    this.saveToLocalStorage();
    return reward;
  }

  openLotteryChest(chestId: string): boolean {
    const reward = this.lotteryState.openChest(
      this.getUnlockContext(),
      chestId,
      this.monsterState.getSelectedBiome()
    );
    if (!reward) return false;
    this.rewards.grant(reward, { notify: true, title: 'Coffre ouvert !' });
    this.saveToLocalStorage();
    return true;
  }

  claimLotteryUnlockNotification(): boolean {
    if (
      this.lotteryUnlockNotified
      || !LOTTERY_UNLOCK_METHOD.isUnlocked(this.getUnlockContext())
    ) return false;
    this.lotteryUnlockNotified = true;
    this.saveToLocalStorage();
    return true;
  }

  markLotterySeen(): void {
    if (this.navigationNotificationState.lotterySeen) return;
    this.navigationNotificationState.lotterySeen = true;
    this.saveToLocalStorage();
  }

  /**
   * Transition vers l'acte 2 (déclenchée par l'unlock de l'Explorateur).
   * Pour l'instant, laissée vide : la logique sera ajoutée plus tard.
   */
  goToAct2(): void {
  }

  addLore(lore: LorePayload): void {
    if (this.loreHistory.some(l => l.key === lore.key)) return;
    this.loreHistory.push(lore);
  }

  setShowDamageNumbers(value: boolean): void {
    this.showDamageNumbers = value;
    this.saveToLocalStorage();
  }

  setShowCriticalHitNumbers(value: boolean): void {
    this.showCriticalHitNumbers = value;
    this.saveToLocalStorage();
  }

  getMonsterDefinitions(): Monster[] {
    return listMonster;
  }

  private startAutoSave(): void {
    if (this.saveIntervalId != null) return;
    this.saveIntervalId = setInterval(() => {
      this.saveToLocalStorage();
    }, 10000); // Save every 10 seconds
  }

  saveToLocalStorage(): void {
    try {
      const saveData: SaveData = {
        version: 1,
        clicks: this.resources.getClicks(),
        mana: this.resources.getMana(),
        workersAvailable: this.workerState.getWorkersAvailable(),
        workerIndicesOwned: this.workerState.getWorkers().map(w => this.workerState.getWorkersAvailable().indexOf(w)),
        shopItemsBought: this.shopState.getShopItems().map(item => item.bought === true),
        essenceShopItemsBought: this.essenceShopState.getItems().map(item => item.bought),
        essenceShopLevels: this.essenceShopState.getLevels(),
        houseLevels: this.houseState.getLevels(),
        baitCooldownSeconds: this.houseState.getBaitCooldownSeconds(),
        powerCooldowns: this.powerState.getCooldowns(),
        streakState: this.streakState.getSaveState(),
        resourceAmounts: this.resources.getResourceAmounts(),
        monsterEssence: this.resources.getMonsterEssence(),
        totalManualClicks: this.resources.getTotalManualClicks(),
        loreHistory: this.loreHistory,
        monsterKillCounts: this.monsterState.getKillCounts(),
        plannedCombatWins: this.monsterState.getPlannedCombatWins(),
        plannedCombatCooldownEnds: this.monsterState.getPlannedCombatCooldownEnds(),
        selectedBiome: this.monsterState.getSelectedBiome(),
        selectedZone: this.monsterState.getSelectedZone(),
        familiars: this.familiarState.getSaveData(),
        lotteryLastActivation: this.lotteryState.getLastActivation(),
        lotteryUnlockNotified: this.lotteryUnlockNotified,
        bonusLuck: this.resources.getBonusLuck(),
        navigationNotificationState: this.getNavigationNotificationState(),
        missions: this.missionState.getSaveData(),
        resourceTradeCounts: this.resourceTradeCounts,
        showDamageNumbers: this.showDamageNumbers,
        showCriticalHitNumbers: this.showCriticalHitNumbers,
        kitchenStock: this.getKitchenSaveData().stock,
        kitchenBuffEndsAt: this.getKitchenSaveData().buffEndsAt,
        primes: this.primeState.getSaveData(),
        featureColors: this.featureColors,
        music: this.music.getSaveData(),
        quests: this.questState.getSaveData(),
      };
      const dataStr = JSON.stringify(saveData);
      localStorage.setItem('clickerGameSave', dataStr);
    } catch (e) {
      console.error('Failed to save to localStorage:', e);
    }
  }

  private loadFromLocalStorage(): void {
    try {
      const dataStr = localStorage.getItem('clickerGameSave');
      if (!dataStr) return;
      const saveData: SaveData = JSON.parse(dataStr);
      if (saveData.version !== 1) return;

      this.resources.setClicks(saveData.clicks);
      this.resources.setMana(saveData.mana);
      this.workerState.setWorkersAvailable(saveData.workersAvailable);
      this.workerState.setWorkers(saveData.workerIndicesOwned.map(index => saveData.workersAvailable[index]).filter(w => w != null));
      this.shopState.setShopItemsBought(saveData.shopItemsBought);
      if (saveData.essenceShopLevels) {
        this.essenceShopState.setLevels(saveData.essenceShopLevels);
      } else {
        this.essenceShopState.setBought(saveData.essenceShopItemsBought || []);
      }
      this.houseState.setLevels(saveData.houseLevels || [], saveData.baitCooldownSeconds);
      this.powerState.setCooldowns(saveData.powerCooldowns);
      this.streakState.setSaveState(saveData.streakState);
      this.resources.setResourceAmounts(saveData.resourceAmounts);
      this.resources.setMonsterEssence(saveData.monsterEssence);
      this.resources.setTotalManualClicks(saveData.totalManualClicks);
      this.loreHistory = saveData.loreHistory || [];
      this.monsterState.setKillCounts(saveData.monsterKillCounts);
      this.monsterState.setPlannedCombatWins(saveData.plannedCombatWins);
      this.monsterState.setPlannedCombatCooldownEnds(saveData.plannedCombatCooldownEnds);
      this.lotteryState.setLastActivation(saveData.lotteryLastActivation);
      this.lotteryUnlockNotified = saveData.lotteryUnlockNotified === true;
      this.resources.setBonusLuck(saveData.bonusLuck ?? 0);
      this.navigationNotificationState = this.normalizeNavigationNotificationState(
        saveData.navigationNotificationState
      );
      this.missionState.setSaveData(saveData.missions, this.getUnlockContext());
      this.setResourceTradeCounts(saveData.resourceTradeCounts);
      this.restoreZoneAndFamiliars(saveData);
      this.showDamageNumbers = saveData.showDamageNumbers ?? false;
      this.showCriticalHitNumbers = saveData.showCriticalHitNumbers ?? true;
      this.kitchen.setSaveData({
        stock: saveData.kitchenStock,
        buffEndsAt: saveData.kitchenBuffEndsAt,
      });
      this.primeState.setSaveData(saveData.primes);
      this.music.setSaveData(saveData.music);
      this.questState.setSaveData(saveData.quests);
      this.featureColors = mergeFeatureColors(saveData.featureColors);
    } catch (e) {
      console.error('Failed to load from localStorage:', e);
    }
  }

  downloadSave(): void {
    const saveData: SaveData = {
      version: 1,
      clicks: this.resources.getClicks(),
      mana: this.resources.getMana(),
      workersAvailable: this.workerState.getWorkersAvailable(),
      workerIndicesOwned: this.workerState.getWorkers().map(w => this.workerState.getWorkersAvailable().indexOf(w)),
      shopItemsBought: this.shopState.getShopItems().map(item => item.bought === true),
      essenceShopItemsBought: this.essenceShopState.getItems().map(item => item.bought),
      essenceShopLevels: this.essenceShopState.getLevels(),
      houseLevels: this.houseState.getLevels(),
      baitCooldownSeconds: this.houseState.getBaitCooldownSeconds(),
      powerCooldowns: this.powerState.getCooldowns(),
      streakState: this.streakState.getSaveState(),
      resourceAmounts: this.resources.getResourceAmounts(),
      monsterEssence: this.resources.getMonsterEssence(),
      totalManualClicks: this.resources.getTotalManualClicks(),
      loreHistory: this.loreHistory,
      monsterKillCounts: this.monsterState.getKillCounts(),
      plannedCombatWins: this.monsterState.getPlannedCombatWins(),
      plannedCombatCooldownEnds: this.monsterState.getPlannedCombatCooldownEnds(),
      selectedBiome: this.monsterState.getSelectedBiome(),
      selectedZone: this.monsterState.getSelectedZone(),
      familiars: this.familiarState.getSaveData(),
      lotteryLastActivation: this.lotteryState.getLastActivation(),
      lotteryUnlockNotified: this.lotteryUnlockNotified,
      bonusLuck: this.resources.getBonusLuck(),
      navigationNotificationState: this.getNavigationNotificationState(),
      missions: this.missionState.getSaveData(),
      resourceTradeCounts: this.resourceTradeCounts,
      showDamageNumbers: this.showDamageNumbers,
      showCriticalHitNumbers: this.showCriticalHitNumbers,
      kitchenStock: this.getKitchenSaveData().stock,
      kitchenBuffEndsAt: this.getKitchenSaveData().buffEndsAt,
      primes: this.primeState.getSaveData(),
      featureColors: this.featureColors,
      music: this.music.getSaveData(),
      quests: this.questState.getSaveData(),
    };

    const dataStr = JSON.stringify(saveData, null, 2);
    const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);

    const now = new Date();

    const pad = (n: number) => n.toString().padStart(2, '0');

    const timestamp = `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}_`
                    + `${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;

    const exportFileDefaultName = `clicker-save-${timestamp}.json`;

    const linkElement = document.createElement('a');
    linkElement.setAttribute('href', dataUri);
    linkElement.setAttribute('download', exportFileDefaultName);
    linkElement.click();
  }

  importSave(json: string): boolean {
    try {
      const saveData: SaveData = JSON.parse(json);
      if (saveData.version !== 1) {
        return false; // Version mismatch
      }

      // Load the data
      this.resources.setClicks(saveData.clicks);
      this.resources.setMana(saveData.mana);
      this.workerState.setWorkersAvailable(saveData.workersAvailable);
      this.workerState.setWorkers(saveData.workerIndicesOwned.map(index => saveData.workersAvailable[index]).filter(w => w != null));
      this.shopState.setShopItemsBought(saveData.shopItemsBought);
      if (saveData.essenceShopLevels) {
        this.essenceShopState.setLevels(saveData.essenceShopLevels);
      } else {
        this.essenceShopState.setBought(saveData.essenceShopItemsBought || []);
      }
      this.houseState.setLevels(saveData.houseLevels || [], saveData.baitCooldownSeconds);
      this.powerState.setCooldowns(saveData.powerCooldowns);
      this.streakState.setSaveState(saveData.streakState);
      this.resources.setResourceAmounts(saveData.resourceAmounts);
      this.resources.setMonsterEssence(saveData.monsterEssence);
      this.resources.setTotalManualClicks(saveData.totalManualClicks);
      this.loreHistory = saveData.loreHistory || [];
      this.monsterState.setKillCounts(saveData.monsterKillCounts);
      this.monsterState.setPlannedCombatWins(saveData.plannedCombatWins);
      this.monsterState.setPlannedCombatCooldownEnds(saveData.plannedCombatCooldownEnds);
      this.lotteryState.setLastActivation(saveData.lotteryLastActivation);
      this.lotteryUnlockNotified = saveData.lotteryUnlockNotified === true;
      this.resources.setBonusLuck(saveData.bonusLuck ?? 0);
      this.navigationNotificationState = this.normalizeNavigationNotificationState(
        saveData.navigationNotificationState
      );
      this.missionState.setSaveData(saveData.missions, this.getUnlockContext());
      this.setResourceTradeCounts(saveData.resourceTradeCounts);
      this.restoreZoneAndFamiliars(saveData);
      this.showDamageNumbers = saveData.showDamageNumbers ?? false;
      this.showCriticalHitNumbers = saveData.showCriticalHitNumbers ?? true;
      this.kitchen.setSaveData({
        stock: saveData.kitchenStock,
        buffEndsAt: saveData.kitchenBuffEndsAt,
      });
      this.primeState.setSaveData(saveData.primes);
      this.music.setSaveData(saveData.music);
      this.questState.setSaveData(saveData.quests);
      this.featureColors = mergeFeatureColors(saveData.featureColors);

      return true;
    } catch (e) {
      return false;
    }
  }

  private restoreZoneAndFamiliars(saveData: SaveData): void {
    this.familiarState.setSaveData(saveData.familiars);
    if (isMonsterZoneId(saveData.selectedZone) && this.monsterState.isZoneUnlocked(saveData.selectedZone)) {
      this.monsterState.setSelectedZone(saveData.selectedZone);
      return;
    }
    if (isMonsterBiomeId(saveData.selectedBiome) && this.monsterState.isBiomeUnlocked(saveData.selectedBiome)) {
      this.monsterState.setSelectedBiome(saveData.selectedBiome);
      return;
    }
    this.monsterState.setSelectedZone('forest');
  }

  private normalizeNavigationNotificationState(
    state?: Partial<NavigationNotificationState>
  ): NavigationNotificationState {
    return {
      seenShopItemKeys: state && Array.isArray(state.seenShopItemKeys) ? [...state.seenShopItemKeys] : [],
      seenHouseIds: state && Array.isArray(state.seenHouseIds) ? [...state.seenHouseIds] : [],
      seenDishIds: state && Array.isArray(state.seenDishIds) ? [...state.seenDishIds] : [],
      essenceShopSeen: state?.essenceShopSeen === true,
      lotterySeen: state?.lotterySeen === true,
    };
  }
}
