import { Injectable, Optional } from '@angular/core';
import { WorkerAutoData } from '../worker-auto-model';
import { Vessel } from './vessels/vessel.model';
import { listVessel } from './vessels/list-vessel';
import { isVesselUnlocked, getVesselUpgradeStats } from '../unlocks/vessel';
import { GetShopMultiplierForWorker, WorkerStateService } from './worker-state.service';
import { PowerStateService } from './power-state.service';
import { MonsterStateService } from './monster-state.service';
import { GameReward, RewardService } from '../reward';
import { HouseStateService } from './house-state.service';
import { ShopStateService } from './shop-state.service';
import { MissionStateService } from './mission-state.service';
import { KitchenStateService } from '../kitchen/kitchen-state.service';
import { UnlockContext } from '../unlocks/unlock-method';

const VESSEL_SPAWN_INTERVAL_MS_MIN = 50000;
const VESSEL_SPAWN_INTERVAL_MS_MAX = 140000;
const VESSEL_DEFAULT_SPEED = 25; // % largeur / seconde
const TICKS_PER_SECOND = 10;

export interface ActiveVesselView {
  instanceId: string;
  vesselId: string;
  name: string;
  imageUrl?: string;
  leftPercent: number;
  /** Timestamp de spawn (pour position fluide dérivée du temps). */
  spawnTime: number;
  /** % largeur / seconde (pour position fluide). */
  speed: number;
  /** Position verticale aléatoire (0–100). */
  topPercent: number;
}

interface ActiveVessel {
  instanceId: string;
  vessel: Vessel;
  leftPercent: number;
  spawnTime: number;
  topPercent: number;
}

interface ScheduledVesselRush {
  count: number;
  durationMs: number;
  startedAt: number;
  spawned: number;
}

@Injectable({ providedIn: 'root' })
export class VesselService {
  private activeVessels: ActiveVessel[] = [];
  private nextSpawnAt = Date.now() + 5000;
  private nextInstanceId = 0;
  private scheduledVesselRushes: ScheduledVesselRush[] = [];
  private lastWorkers: WorkerAutoData[] = [];
  private lastWorkersAvailable: WorkerAutoData[] = [];

  constructor(
    private rewards: RewardService,
    private workerState: WorkerStateService,
    private powerState: PowerStateService,
    private monsterState: MonsterStateService,
    private houseState: HouseStateService,
    private shopState: ShopStateService,
    private missionState: MissionStateService,
    @Optional() private kitchen?: KitchenStateService
  ) {}

  /** Tick : retirer les vaisseaux sortis (position = temps), en faire spawn si débloqué. */
  tick(workers: WorkerAutoData[], workersAvailable: WorkerAutoData[]): void {
    this.lastWorkers = workers;
    this.lastWorkersAvailable = workersAvailable;
    const now = Date.now();

    this.processVesselRushes(now);
    this.activeVessels = this.activeVessels.filter((a) => {
      const speed = this.getVesselSpeed(a.vessel);
      const leftPercent = ((now - a.spawnTime) / 1000) * speed;
      a.leftPercent = leftPercent;
      return leftPercent < 100;
    });

    if (!isVesselUnlocked(workers, workersAvailable)) return;
    if (now < this.nextSpawnAt) return;
    const { spawnIntervalFactor } = getVesselUpgradeStats(workers, workersAvailable);
    const houseBonuses = this.houseState.getVesselUpgradeBonuses();
    const kitchenSpawnRate = Math.max(1, this.kitchen?.getModifiers().vesselSpawnRateMultiplier ?? 1);
    const intervalMs =
      (VESSEL_SPAWN_INTERVAL_MS_MIN + Math.random() * (VESSEL_SPAWN_INTERVAL_MS_MAX - VESSEL_SPAWN_INTERVAL_MS_MIN)) *
      spawnIntervalFactor *
      houseBonuses.spawnIntervalFactor /
      kitchenSpawnRate;
    this.nextSpawnAt = now + intervalMs;
    this.spawnVessel();
  }

  private spawnVessel(): void {
    const eligible = this.eligibleVessels();
    const totalWeight = eligible.reduce((s, v) => s + (v.probabilityToSpawn ?? 1), 0);
    if (totalWeight <= 0) return;
    let r = Math.random() * totalWeight;
    for (const v of eligible) {
      const w = v.probabilityToSpawn ?? 1;
      if (r < w) {
        const now = Date.now();
        const inUpperHalf = Math.random() < 0.5;
        const topPercent = inUpperHalf
          ? 5 + Math.random() * 35
          : 60 + Math.random() * 35;
        this.activeVessels.push({
          instanceId: `${v.id}-${now}-${this.nextInstanceId++}`,
          vessel: v,
          leftPercent: 0,
          spawnTime: now,
          topPercent,
        });
        return;
      }
      r -= w;
    }
  }

  /** Fait apparaître des vaisseaux tout de suite. */
  spawnNow(count: number): void {
    const vesselCount = Math.max(0, Math.floor(count));
    for (let index = 0; index < vesselCount; index += 1) this.spawnVessel();
  }

  /** Fait apparaître une vague de vaisseaux répartie sur la durée indiquée. */
  summonVesselRush(count: number, durationSeconds: number): void {
    const vesselCount = Math.max(0, Math.floor(count));
    if (vesselCount === 0) return;
    this.scheduledVesselRushes.push({
      count: vesselCount,
      durationMs: Math.max(1, durationSeconds * 1000),
      startedAt: Date.now(),
      spawned: 0,
    });
  }

  private processVesselRushes(now: number): void {
    this.scheduledVesselRushes = this.scheduledVesselRushes.filter((rush) => {
      const progress = Math.min(1, (now - rush.startedAt) / rush.durationMs);
      const due = progress >= 1 ? rush.count : Math.floor(progress * rush.count);
      while (rush.spawned < due) {
        this.spawnVessel();
        rush.spawned += 1;
      }
      return rush.spawned < rush.count;
    });
  }

  /** Clic sur un vaisseau : applique la récompense et le retire. Retourne true si un vaisseau a été touché. */
  clickVessel(
    instanceId: string,
    workers: WorkerAutoData[],
    workersAvailable: WorkerAutoData[],
    getShopMult: GetShopMultiplierForWorker
  ): boolean {
    const index = this.activeVessels.findIndex((a) => a.instanceId === instanceId);
    if (index === -1) return false;
    const active = this.activeVessels[index];
    this.activeVessels.splice(index, 1);
    this.missionState.recordVesselCollection();

    const v = active.vessel;
    const { rewardMultiplier: geometerRewardMultiplier } = getVesselUpgradeStats(workers, workersAvailable);
    const houseBonuses = this.houseState.getVesselUpgradeBonuses();
    const rewardMultiplier = geometerRewardMultiplier * houseBonuses.rewardMultiplier;
    let gold: number | undefined;
    let message: string | undefined;
    switch (v.rewardType) {
      case null:
        break;
      case 'clicks': {
        const base = this.workerState.getBaseProductionPerSecond();
        const mult = 0.65 + Math.random() * 0.7;
        gold = Math.max(1, Math.floor(base * (v.rewardValue ?? 10) * mult * rewardMultiplier));
        break;
      }
      case 'tempBonus': {
        const durationBase = v.rewardValue ?? 30;
        const duration = Math.max(1, Math.floor(durationBase * rewardMultiplier));
        this.powerState.applyDamageBuff(2, duration);
        message = `Dégâts x2 pendant ${duration} s`;
        break;
      }
      case 'spawnMonster': {
        if (this.monsterState.isMonsterUnlocked(workers, workersAvailable)) {
          const chance = v.probabilityToSpawnMonster ?? 1;
          if (Math.random() < chance) {
            this.monsterState.forceSpawnNext(workers, workersAvailable, getShopMult);
            message = 'Un monstre apparaît !';
          }
        }
        break;
      }
    }
    const reward = this.scaleReward(v.reward ?? {}, rewardMultiplier);
    const fromProduction = reward.goldMode === 'production';
    const fixedGold = (gold ?? 0) + (fromProduction ? 0 : (reward.gold ?? 0));
    this.rewards.grant({
      ...reward,
      gold: fromProduction ? reward.gold : (fixedGold > 0 ? fixedGold : undefined),
      clicks: (reward.clicks ?? 0) + (fromProduction ? (gold ?? 0) : 0) || undefined,
      message: [message, reward.message].filter((line) => !!line).join(' ') || undefined,
    }, { notify: true, title: 'Récompense !' });
    return true;
  }

  getActiveVesselsView(): ActiveVesselView[] {
    const now = Date.now();
    return this.activeVessels.map((a) => {
      const upgradedSpeed = this.getVesselSpeed(a.vessel);
      const leftPercent = ((now - a.spawnTime) / 1000) * upgradedSpeed;
      return {
        instanceId: a.instanceId,
        vesselId: a.vessel.id,
        name: a.vessel.name,
        imageUrl: a.vessel.imageUrl,
        leftPercent,
        spawnTime: a.spawnTime,
        speed: upgradedSpeed,
        topPercent: a.topPercent,
      };
    });
  }

  private scaleReward(reward: GameReward, multiplier: number): GameReward {
    const scale = (value: number | undefined): number | undefined =>
      value == null ? undefined : Math.max(1, Math.floor(value * multiplier));
    return {
      gold: scale(reward.gold),
      goldMode: reward.goldMode,
      clicks: scale(reward.clicks),
      essence: scale(reward.essence),
      luck: scale(reward.luck),
      respect: scale(reward.respect),
      resources: (reward.resources ?? []).map((entry) => ({
        resourceId: entry.resourceId,
        amount: Math.max(1, Math.floor(entry.amount * multiplier)),
      })),
      message: reward.message,
    };
  }

  private eligibleVessels(): Vessel[] {
    const context: UnlockContext = {
      clicks: 0,
      getWorkerLevel: (workerIndex) => {
        const worker = this.lastWorkersAvailable[workerIndex];
        return worker && this.lastWorkers.includes(worker) ? worker.level : null;
      },
    };
    return listVessel.filter((vessel) =>
      vessel.doesAppearInGame && (vessel.unlockMethod?.isUnlocked(context) ?? true)
    );
  }

  private getVesselSpeed(vessel: Vessel): number {
    return (vessel.speed ?? VESSEL_DEFAULT_SPEED)
      * (1 + this.shopState.getUnlockBonus('vessel', 'speed'));
  }
}
