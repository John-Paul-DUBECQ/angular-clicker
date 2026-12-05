import { Injectable, InjectionToken, Injector, Optional } from '@angular/core';
import { Subject } from 'rxjs';
import { ResourceReward } from './resource';
import { ResourcesService } from './game/resources.service';
import { WorkerStateService } from './game/worker-state.service';

/** `fixed` : `gold` est un montant. `production` : `gold` est un nombre de secondes de production de base, lue au moment du gain. */
export type GoldRewardMode = 'fixed' | 'production';

/** Crédite le respect du panneau de primes. Fourni par `PrimeStateService`. */
export interface RespectCredit {
  addRespect(amount: number): void;
}

export const RESPECT_CREDIT = new InjectionToken<RespectCredit>('RespectCredit');

/**
 * Récompense commune.
 * `gold` et `clicks` sont la même monnaie : le compteur de clics. S'ils sont tous les deux
 * renseignés, ils s'additionnent. `clicks` reste un montant fixe.
 * `goldMode: 'production'` lit `gold` comme des secondes de production de base au moment du gain.
 * `luck` est de la chance permanente, distincte de l'or.
 * `respect` s'ajoute au respect des primes. `message` est affiché, pas crédité.
 */
export interface GameReward {
  gold?: number;
  /** Défaut : montant fixe. `production` : `gold` secondes de production au moment du gain. */
  goldMode?: GoldRewardMode;
  clicks?: number;
  essence?: number;
  luck?: number;
  respect?: number;
  resources?: ResourceReward[];
  message?: string;
}

export interface RewardNotice {
  gold: number;
  essence: number;
  luck: number;
  respect: number;
  resources: ResourceReward[];
  message?: string;
  title?: string;
}

export interface RewardGrantOptions {
  /** Affiche le toast. Les quêtes et missions restent silencieuses. */
  notify?: boolean;
  title?: string;
}

export function resolveGold(reward: GameReward, productionPerSecond: number): number {
  const listed = Math.max(0, reward.gold ?? 0);
  const fromGold = reward.goldMode === 'production'
    ? Math.floor(listed * Math.max(0, productionPerSecond))
    : listed;
  return fromGold + Math.max(0, reward.clicks ?? 0);
}

export function normalizeReward(reward: GameReward, productionPerSecond = 0): RewardNotice {
  return {
    gold: resolveGold(reward, productionPerSecond),
    essence: Math.max(0, reward.essence ?? 0),
    luck: Math.max(0, reward.luck ?? 0),
    respect: Math.max(0, reward.respect ?? 0),
    resources: (reward.resources ?? [])
      .filter((entry) => entry && typeof entry.resourceId === 'string' && Number.isFinite(entry.amount))
      .map((entry) => ({ resourceId: entry.resourceId, amount: entry.amount })),
    message: reward.message,
  };
}

export function hasRewardGain(reward: GameReward, productionPerSecond = 0): boolean {
  if (reward.goldMode === 'production' && (reward.gold ?? 0) > 0) return true;
  const granted = normalizeReward(reward, productionPerSecond);
  return granted.gold > 0
    || granted.essence > 0
    || granted.luck > 0
    || granted.respect > 0
    || granted.resources.some((entry) => entry.amount !== 0)
    || !!granted.message;
}

@Injectable({ providedIn: 'root' })
export class RewardService {
  private readonly rewardSubject = new Subject<RewardNotice>();
  readonly reward$ = this.rewardSubject.asObservable();
  private batching = false;
  private buffer: RewardNotice | null = null;

  constructor(
    private resources: ResourcesService,
    @Optional() private injector?: Injector,
    @Optional() private workers?: WorkerStateService,
  ) {}

  /** Crédite la récompense. Le toast est regroupé pendant un rattrapage de temps. */
  grant(reward: GameReward, options?: RewardGrantOptions): RewardNotice {
    const granted = normalizeReward(reward, this.productionPerSecond());
    if (granted.gold > 0) this.resources.addClicks(granted.gold);
    if (granted.essence > 0) this.resources.addMonsterEssence(granted.essence);
    if (granted.luck > 0) this.resources.addBonusLuck(granted.luck);
    if (granted.respect > 0) this.creditRespect(granted.respect);
    granted.resources.forEach((entry) => {
      if (entry.amount !== 0) this.resources.addResource(entry.resourceId, entry.amount);
    });
    if (options?.notify) this.notify(granted, options.title);
    return granted;
  }

  beginBatch(): void {
    this.batching = true;
  }

  endBatch(): void {
    this.batching = false;
    const buffered = this.buffer;
    this.buffer = null;
    if (!buffered || this.isEmpty(buffered)) return;
    this.rewardSubject.next(buffered);
  }

  private productionPerSecond(): number {
    return this.workers?.getBaseProductionPerSecond() ?? 0;
  }

  private creditRespect(amount: number): void {
    this.injector?.get(RESPECT_CREDIT, null)?.addRespect(amount);
  }

  private notify(reward: RewardNotice, title?: string): void {
    const notice = { ...reward, title };
    if (this.batching) {
      this.addToBuffer(notice);
      return;
    }
    if (this.isEmpty(notice)) return;
    this.rewardSubject.next(notice);
  }

  private addToBuffer(reward: RewardNotice): void {
    if (!this.buffer) {
      this.buffer = { gold: 0, essence: 0, luck: 0, respect: 0, resources: [], title: 'Gains en arrière-plan' };
    }
    this.buffer.gold += reward.gold;
    this.buffer.essence += reward.essence;
    this.buffer.luck += reward.luck;
    this.buffer.respect += reward.respect;
    if (reward.message) {
      this.buffer.message = this.buffer.message
        ? `${this.buffer.message} ${reward.message}`
        : reward.message;
    }
    for (const resource of reward.resources) {
      const existing = this.buffer.resources.find((entry) => entry.resourceId === resource.resourceId);
      if (existing) existing.amount += resource.amount;
      else this.buffer.resources.push({ ...resource });
    }
  }

  private isEmpty(reward: RewardNotice): boolean {
    return reward.gold <= 0
      && reward.essence <= 0
      && reward.luck <= 0
      && reward.respect <= 0
      && reward.resources.every((entry) => entry.amount === 0)
      && !reward.message;
  }
}

/*
Récompenses possibles :

- gold : montant fixe, ou secondes de production de base si goldMode vaut 'production'. Lu au moment du gain.
- clicks : même monnaie que gold, toujours un montant fixe. Les deux s'additionnent.
- essence : essence de monstre.
- luck : chance permanente, ajoutée à celle des plats et des familiers.
- respect : respect des primes.
- resources : ressources du catalogue (nourriture, tickets, coffres, œufs déjà tirés…).
- message : texte du toast. Rien n'est crédité.
*/
