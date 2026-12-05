import { Injectable, Optional } from '@angular/core';
import { Power, getPowerDoesAppearInGame } from '../powers/power.model';
import { PowerEffect } from '../powers/power-effect.types';
import { ResourcesService } from './resources.service';
import { listPower } from '../powers/list-power';
import { DAMAGE_DOUBLE_POWER_ID, damageDoubleEffect } from '../powers/effects/damage-double.effect';
import { WEAKNESS_POWER_ID, weaknessPowerEffect } from '../powers/effects/weakness-power-effect';
import { SPAWN_MOB_POWER_ID, spawnMobEffect } from '../powers/effects/spawn-mob-effect';
import { MONSTER_TIME_POWER_ID, monsterTimeEffect } from '../powers/effects/monster-time-effect';
import { MonsterStateService } from './monster-state.service';
import { GetShopMultiplierForWorker, WorkerStateService } from './worker-state.service';
import { VESSEL_RUSH_POWER_ID, vesselRushEffect } from '../powers/effects/vessel-rush-effect';
import { UnlockUpgradeService } from './unlock-upgrade.service';
import { UnlockUpgrade } from '../unlocks/unlock-upgrade';

/** Registre des effets par id de pouvoir. Un fichier par power, enregistré ici. */
const POWER_EFFECTS: Map<string, PowerEffect> = new Map([
  [DAMAGE_DOUBLE_POWER_ID, damageDoubleEffect],
  [WEAKNESS_POWER_ID, weaknessPowerEffect],
  [SPAWN_MOB_POWER_ID, spawnMobEffect],
  [MONSTER_TIME_POWER_ID, monsterTimeEffect],
  [VESSEL_RUSH_POWER_ID, vesselRushEffect],
]);

interface PowerUpgradeMultipliers {
  duration: number;
  strength: number;
}

@Injectable({ providedIn: 'root' })
export class PowerStateService {
  private powersAvailable: Power[] = listPower;
  private powers: Power[] = [];
  private damageBuffUntil = 0;
  private damageBuffMultiplier = 1;
  /** Buff "weakness" : moins de clics pour activer le streak, barre descend moins vite. */
  private weaknessBuffUntil = 0;
  private weaknessComboMultiplier = 1;
  private weaknessSpeedMultiplier = 1;
  /** Fin du cooldown par power.id (timestamp ms). */
  private cooldownUntilByPowerId = new Map<string, number>();

  constructor(
    private resources: ResourcesService,
    private monsterState: MonsterStateService,
    private workerState: WorkerStateService,
    @Optional() private unlockUpgrades?: UnlockUpgradeService
  ) {
    unlockUpgrades?.register({
      id: 'power',
      activeUpgrades: () => this.activeUpgrades(),
    });
  }

  getPowersAvailable(): Power[] {
    return this.powersAvailable;
  }

  /** Liste des pouvoirs considérés comme possédés (pour le shop, etc.). Sans achat en clics, tous les pouvoirs affichés sont considérés possédés. */
  getPowers(): Power[] {
    return this.powers.length > 0 ? this.powers : this.powersAvailable;
  }

  setPowersAvailable(powers: Power[]): void {
    this.powersAvailable = powers;
  }

  getCanBuyPower(price: number): boolean {
    return this.resources.canSpend(price);
  }

  getPowersAvailableView(): Power[] {
    const clicks = this.resources.getClicks();
    const now = Date.now();
    const workers = this.workerState.getWorkers();
    const workersAvailable = this.workerState.getWorkersAvailable();
    const unlockContext = {
      clicks,
      getWorkerLevel: (workerIndex: number) => {
        const worker = workersAvailable[workerIndex];
        return worker && workers.includes(worker) ? worker.level : null;
      },
    };
    return this.powersAvailable.map((p) => {
      const until = this.cooldownUntilByPowerId.get(p.id) ?? 0;
      const onCooldown = now < until;
      const remaining = onCooldown ? Math.max(0, Math.ceil((until - now) / 1000)) : 0;
      return {
        ...p,
        doesAppearInGame: getPowerDoesAppearInGame(p, unlockContext),
        bought: true,
        isOnCooldown: onCooldown,
        cooldownRemainingSeconds: remaining,
        baitCost: p.baitCost,
      };
    });
  }

  buyPower(_powerIndex: number): boolean {
    return false;
  }

  /** Multiplicateur de dégâts actif (buff temporaire). 1 si aucun buff. */
  getDamageMultiplier(): number {
    if (Date.now() < this.damageBuffUntil) return this.damageBuffMultiplier;
    this.damageBuffUntil = 0;
    this.damageBuffMultiplier = 1;
    return 1;
  }

  /** Applique un buff de dégâts (ex. depuis un vaisseau cliqué). Si un buff est déjà actif, on ajoute la durée au timer. */
  applyDamageBuff(mult: number, durationSeconds: number): void {
    const now = Date.now();
    const alreadyActive = this.damageBuffUntil > now;
    const currentEnd = alreadyActive ? this.damageBuffUntil : now;
    this.damageBuffUntil = currentEnd + durationSeconds * 1000;
    if (!alreadyActive) this.damageBuffMultiplier = mult;
  }

  /** Coût en mana effectif du pouvoir (peut être réduit par des items du shop plus tard). */
  getEffectiveManaCost(power: Power): number {
    return power.manaCost;
  }

  /** Lance le sort à l'index donné. effectiveManaCost si fourni (ex. après réduction shop), sinon base. */
  castPower(
    getShopMult: GetShopMultiplierForWorker,
    powerIndex: number,
    effectiveManaCost: number | undefined,
    summonVessels: (count: number, durationSeconds: number) => void,
    effectiveCooldownSeconds?: number,
    upgrades: PowerUpgradeMultipliers = { duration: 1, strength: 1 },
  ): boolean {
    if (powerIndex < 0 || powerIndex >= this.powersAvailable.length) return false;
    const power = this.powersAvailable[powerIndex];
    if (this.isPowerOnCooldown(powerIndex)) return false;
    const effect = POWER_EFFECTS.get(power.id);
    if (!effect) return false;
    const cost = effectiveManaCost ?? this.getEffectiveManaCost(power);
    const baitCost = power.baitCost ?? 0;
    if (!this.resources.canSpendMana(cost) || !this.resources.spendMana(cost)) return false;
    if (baitCost > 0 && !this.resources.spendResources([{ resourceId: 'bait', amount: baitCost }])) {
      this.resources.addMana(cost);
      return false;
    }

    const context = {
      setDamageBuff: (mult: number, durationSeconds: number) => {
        const tuned = this.tune(power.id, mult, durationSeconds, upgrades, 'grow');
        this.damageBuffUntil = Date.now() + tuned.seconds * 1000;
        this.damageBuffMultiplier = tuned.value;
      },
      setComboMultiplier: (mult: number, durationSeconds: number) => {
        const tuned = this.tune(power.id, mult, durationSeconds, upgrades, 'shrink');
        this.weaknessBuffUntil = Date.now() + tuned.seconds * 1000;
        this.weaknessComboMultiplier = tuned.value;
      },
      setSpeedDecrease: (mult: number, durationSeconds: number) => {
        const tuned = this.tune(power.id, mult, durationSeconds, upgrades, 'shrink');
        this.weaknessBuffUntil = Math.max(
          this.weaknessBuffUntil,
          Date.now() + tuned.seconds * 1000
        );
        this.weaknessSpeedMultiplier = tuned.value;
      },
      spawnMonster: () => {
        const workers = this.workerState.getWorkers();
        const workersAvailable = this.workerState.getWorkersAvailable();
        this.monsterState.forceSpawnNext(workers, workersAvailable, getShopMult);
      },
      addMonsterTime: (seconds: number) => {
        const extra = this.spellBonus(power.id);
        this.monsterState.addTimeToCurrentMonster(
          (seconds + extra.effect + extra.seconds) * upgrades.duration
        );
      },
      summonVessels: (count: number, durationSeconds: number) => {
        const extra = this.spellBonus(power.id);
        summonVessels(
          count + extra.effect,
          (durationSeconds + extra.seconds) * upgrades.duration
        );
      },
    };
    effect(context);
    const cooldownSeconds = effectiveCooldownSeconds ?? power.cooldownSeconds;
    if (cooldownSeconds > 0) {
      this.cooldownUntilByPowerId.set(
        power.id,
        Date.now() + cooldownSeconds * 1000
      );
    }
    return true;
  }

  /** Pour l’UI : indique si un buff de dégâts est actif. */
  isDamageBuffActive(): boolean {
    return Date.now() < this.damageBuffUntil;
  }

  /** Pour l’UI : timestamp de fin du buff (pour afficher le temps restant). */
  getDamageBuffEndTime(): number {
    return this.damageBuffUntil;
  }

  /** Multiplicateur combo streak actif (1 si pas de buff weakness). Moins de clics pour remplir la barre. */
  getWeaknessComboMultiplier(): number {
    if (Date.now() >= this.weaknessBuffUntil) {
      this.weaknessBuffUntil = 0;
      this.weaknessComboMultiplier = 1;
      this.weaknessSpeedMultiplier = 1;
      return 1;
    }
    return this.weaknessComboMultiplier;
  }

  /** Multiplicateur vitesse de descente du streak actif (1 si pas de buff). Plus petit = barre descend moins vite. */
  getWeaknessSpeedMultiplier(): number {
    if (Date.now() >= this.weaknessBuffUntil) {
      this.weaknessBuffUntil = 0;
      this.weaknessComboMultiplier = 1;
      this.weaknessSpeedMultiplier = 1;
      return 1;
    }
    return this.weaknessSpeedMultiplier;
  }

  /** Pour l’UI : le buff weakness est-il actif (barre streak jaune, etc.). */
  isWeaknessBuffActive(): boolean {
    return Date.now() < this.weaknessBuffUntil;
  }

  /** Pour l’UI / horloge : timestamp de fin du buff weakness. */
  getWeaknessBuffEndTime(): number {
    return this.weaknessBuffUntil;
  }

  getCanCastPower(powerIndex: number): boolean {
    if (powerIndex < 0 || powerIndex >= this.powersAvailable.length) return false;
    const power = this.powersAvailable[powerIndex];
    if (!POWER_EFFECTS.has(power.id)) return false;
    if (Date.now() < (this.cooldownUntilByPowerId.get(power.id) ?? 0)) return false;
    if (!this.resources.canSpendMana(this.getEffectiveManaCost(power))) return false;
    return this.resources.getResourceAmount('bait') >= (power.baitCost ?? 0);
  }

  hasPowerEffect(powerIndex: number): boolean {
    if (powerIndex < 0 || powerIndex >= this.powersAvailable.length) return false;
    return POWER_EFFECTS.has(this.powersAvailable[powerIndex].id);
  }

  isPowerOnCooldown(powerIndex: number): boolean {
    if (powerIndex < 0 || powerIndex >= this.powersAvailable.length) return false;
    const power = this.powersAvailable[powerIndex];
    return Date.now() < (this.cooldownUntilByPowerId.get(power.id) ?? 0);
  }

  getPowerManaCost(powerIndex: number): number | null {
    if (powerIndex < 0 || powerIndex >= this.powersAvailable.length) return null;
    const power = this.powersAvailable[powerIndex];
    return this.getEffectiveManaCost(power);
  }

  getPowerBaitCost(powerIndex: number): number {
    if (powerIndex < 0 || powerIndex >= this.powersAvailable.length) return 0;
    return this.powersAvailable[powerIndex].baitCost ?? 0;
  }

  getCooldowns(): Record<string, number> {
    const now = Date.now();
    return Array.from(this.cooldownUntilByPowerId.entries()).reduce((cooldowns, [powerId, until]) => {
      const remaining = Math.max(0, (until - now) / 1000);
      if (remaining > 0) cooldowns[powerId] = remaining;
      return cooldowns;
    }, {} as Record<string, number>);
  }

  setCooldowns(cooldowns: Record<string, number> | undefined): void {
    this.cooldownUntilByPowerId.clear();
    if (!cooldowns) return;
    const now = Date.now();
    Object.entries(cooldowns).forEach(([powerId, remaining]) => {
      if (remaining > 0) this.cooldownUntilByPowerId.set(powerId, now + remaining * 1000);
    });
  }

  /** Buffs en cours. Les actions instantanées (invocation, temps, vaisseaux) ne restent pas actives. */
  private activeUpgrades(): UnlockUpgrade[] {
    const now = Date.now();
    const upgrades: UnlockUpgrade[] = [];
    if (now < this.damageBuffUntil) {
      const seconds = Math.max(0, (this.damageBuffUntil - now) / 1000);
      upgrades.push(UnlockUpgrade.temporary('damage', 'multiplier', this.damageBuffMultiplier, seconds));
    }
    if (now < this.weaknessBuffUntil) {
      const seconds = Math.max(0, (this.weaknessBuffUntil - now) / 1000);
      upgrades.push(UnlockUpgrade.temporary('streak', 'combo-multiplier', this.weaknessComboMultiplier, seconds));
      upgrades.push(UnlockUpgrade.temporary('streak', 'speed-multiplier', this.weaknessSpeedMultiplier, seconds));
    }
    return upgrades;
  }

  /**
   * `effect` s'ajoute à la valeur du sort, `buff-seconds` à sa durée.
   * `strength` et `duration` restent des pourcentages.
   * grow : 힘, le bonus rend l'effet plus grand. shrink : 약점, il rend le multiplicateur plus petit.
   */
  private tune(
    powerId: string,
    baseValue: number,
    baseSeconds: number,
    upgrades: PowerUpgradeMultipliers,
    mode: 'grow' | 'shrink'
  ): { value: number; seconds: number } {
    const extra = this.spellBonus(powerId);
    const strengthened = mode === 'grow'
      ? (baseValue + extra.effect) * upgrades.strength
      : Math.max(0.05, (baseValue - extra.effect) / upgrades.strength);
    return {
      value: strengthened,
      seconds: Math.max(0, (baseSeconds + extra.seconds) * upgrades.duration),
    };
  }

  private spellBonus(powerId: string): { effect: number; seconds: number } {
    return {
      effect: this.unlockUpgrades?.getBonus(`power:${powerId}`, 'effect') ?? 0,
      seconds: this.unlockUpgrades?.getBonus(`power:${powerId}`, 'buff-seconds') ?? 0,
    };
  }
}
