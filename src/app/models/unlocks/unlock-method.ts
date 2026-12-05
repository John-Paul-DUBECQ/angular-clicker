/** Etat minimal nécessaire pour évaluer une règle de déblocage. */
export interface UnlockContext {
  clicks: number;
  totalManualClicks?: number;
  getWorkerLevel: (workerIndex: number) => number | null;
  getShopItemBought?: (ref: string | number) => boolean;
  getEssenceShopItemLevel?: (itemId: string) => number;
  getHouseLevel?: (houseId: string) => number;
  getPowerBought?: (powerId: string) => boolean;
  getPlannedCombatWins?: (combatId: string) => number;
  getRespect?: () => number;
  getFamiliarLevel?: (monsterId: string) => number;
  /** Compteurs de profil (toutes les parties). */
  getCounter?: (counterId: string) => number;
  /**
   * Valeurs des compteurs au moment où une condition `since-start` a commencé.
   * Sans entrée pour un compteur, la progression de ce mode reste à 0.
   */
  counterBaselines?: Record<string, number>;
  getQuestCompleted?: (questId: string) => boolean;
}

export type UnlockPredicate = (context: UnlockContext) => boolean;

/** `total` : cumul du profil. `since-start` : depuis l'activation, comme une mission. */
export type CounterMode = 'total' | 'since-start';

export const MONSTER_KILLS_COUNTER = 'monster-kills';
export const CAMPAIGN_TIERS_COUNTER = 'campaign-tiers';
export const DISHES_COOKED_COUNTER = 'dishes-cooked';
export const VESSELS_CLICKED_COUNTER = 'vessels-clicked';
export const MUSIC_SECONDS_COUNTER = 'music-seconds';

export function monsterKillCounter(monsterId?: string): string {
  return monsterId ? `${MONSTER_KILLS_COUNTER}:${monsterId}` : MONSTER_KILLS_COUNTER;
}

export function musicSecondsCounter(songId?: string): string {
  return songId ? `${MUSIC_SECONDS_COUNTER}:${songId}` : MUSIC_SECONDS_COUNTER;
}

export interface WorkerLevelRequirement {
  workerIndex: number;
  level: number;
}

export interface UnlockProgress {
  description: string;
  current: number;
  target: number;
  counterId?: string;
}

interface ProgressReader {
  description: string;
  target: number;
  counterId?: string;
  read: (context: UnlockContext) => number;
}

export function counterValue(context: UnlockContext, counterId: string, mode: CounterMode): number {
  const total = context.getCounter?.(counterId) ?? 0;
  if (mode === 'total') return total;
  const baselines = context.counterBaselines;
  if (!baselines || !Object.prototype.hasOwnProperty.call(baselines, counterId)) return 0;
  return Math.max(0, total - baselines[counterId]);
}

/**
 * Règle de déblocage composable.
 * Les fabriques statiques couvrent les règles connues et `all`/`any` permettent
 * de construire des conditions plus complexes sans les coder dans les modèles.
 * Les compteurs servent aux quêtes de profil (`total`) et aux quêtes ou missions
 * qui repartent de zéro (`since-start`).
 */
export class UnlockMethod {
  private constructor(
    private readonly predicate: UnlockPredicate,
    readonly description?: string,
    private readonly workerLevelRequirements: WorkerLevelRequirement[] = [],
    private readonly progressReaders: ProgressReader[] = [],
    private readonly sinceStartCounterIds: string[] = []
  ) {}

  isUnlocked(context: UnlockContext): boolean {
    return this.predicate(context);
  }

  and(...methods: UnlockMethod[]): UnlockMethod {
    return UnlockMethod.all(this, ...methods);
  }

  or(...methods: UnlockMethod[]): UnlockMethod {
    return UnlockMethod.any(this, ...methods);
  }

  getWorkerLevelRequirement(workerIndex: number): number | undefined {
    const levels = this.workerLevelRequirements
      .filter((requirement) => requirement.workerIndex === workerIndex)
      .map((requirement) => requirement.level);
    return levels.length > 0 ? Math.max(...levels) : undefined;
  }

  /** Compteurs à photographier quand la condition `since-start` devient active. */
  getSinceStartCounterIds(): string[] {
    return this.sinceStartCounterIds.slice();
  }

  getProgress(context: UnlockContext): UnlockProgress[] {
    return this.progressReaders.map((reader) => ({
      description: reader.description,
      current: Math.max(0, reader.read(context)),
      target: reader.target,
      counterId: reader.counterId,
    }));
  }

  static custom(
    predicate: UnlockPredicate,
    description?: string,
    workerLevelRequirements: WorkerLevelRequirement[] = [],
    progressReaders: ProgressReader[] = [],
    sinceStartCounterIds: string[] = []
  ): UnlockMethod {
    return new UnlockMethod(
      predicate,
      description,
      workerLevelRequirements,
      progressReaders,
      sinceStartCounterIds
    );
  }

  static workerLevel(workerIndex: number, level: number, description?: string): UnlockMethod {
    const text = description ?? `Niveau ${level} du worker ${workerIndex}`;
    return UnlockMethod.custom(
      (context) => (context.getWorkerLevel(workerIndex) ?? 0) >= level,
      text,
      [{ workerIndex, level }],
      [{
        description: text,
        target: level,
        read: (context) => context.getWorkerLevel(workerIndex) ?? 0,
      }]
    );
  }

  static workerOwned(workerIndex: number): UnlockMethod {
    return UnlockMethod.workerLevel(workerIndex, 1);
  }

  static minClicks(clicks: number): UnlockMethod {
    return UnlockMethod.custom((context) => context.clicks >= clicks, `${clicks} clics`);
  }

  static minManualClicks(clicks: number): UnlockMethod {
    return UnlockMethod.custom(
      (context) => (context.totalManualClicks ?? 0) >= clicks,
      `${clicks} clics manuels`
    );
  }

  static shopItemBought(ref: string | number): UnlockMethod {
    return UnlockMethod.custom(
      (context) => context.getShopItemBought ? context.getShopItemBought(ref) : false,
      `Achat de l'item ${String(ref)}`
    );
  }

  static essenceShopLevel(itemId: string, level: number): UnlockMethod {
    return UnlockMethod.custom(
      (context) => (context.getEssenceShopItemLevel ? context.getEssenceShopItemLevel(itemId) : 0) >= level,
      `Niveau ${level} de l'item d'essence ${itemId}`
    );
  }

  static houseLevel(houseId: string, level: number): UnlockMethod {
    return UnlockMethod.custom(
      (context) => (context.getHouseLevel ? context.getHouseLevel(houseId) : 0) >= level,
      `Niveau ${level} de la maison ${houseId}`
    );
  }

  static powerBought(powerId: string): UnlockMethod {
    return UnlockMethod.custom(
      (context) => context.getPowerBought ? context.getPowerBought(powerId) : false,
      `Pouvoir ${powerId}`
    );
  }

  static minRespect(respect: number): UnlockMethod {
    return UnlockMethod.custom(
      (context) => (context.getRespect ? context.getRespect() : 0) >= respect,
      `${respect} de respect`
    );
  }

  static familiarLevel(monsterId: string, level: number): UnlockMethod {
    return UnlockMethod.custom(
      (context) => (context.getFamiliarLevel ? context.getFamiliarLevel(monsterId) : 0) >= level,
      `Familier ${monsterId} niveau ${level}`
    );
  }

  static plannedCombatCompleted(combatId: string, wins = 1): UnlockMethod {
    return UnlockMethod.custom(
      (context) => (context.getPlannedCombatWins ? context.getPlannedCombatWins(combatId) : 0) >= wins,
      `Victoire du combat ${combatId}`
    );
  }

  static questCompleted(questId: string): UnlockMethod {
    return UnlockMethod.custom(
      (context) => context.getQuestCompleted?.(questId) ?? false,
      `Quête ${questId} terminée`
    );
  }

  /**
   * Compteur de profil, ou compteur remis à zéro au début de la quête / mission.
   * `since-start` ne compte que ce qui arrive après la photographie du total.
   */
  static counter(counterId: string, target: number, description: string, mode: CounterMode = 'total'): UnlockMethod {
    return UnlockMethod.custom(
      (context) => counterValue(context, counterId, mode) >= target,
      description,
      [],
      [{
        description,
        target,
        counterId,
        read: (context) => counterValue(context, counterId, mode),
      }],
      mode === 'since-start' ? [counterId] : []
    );
  }

  static monsterKills(count: number, mode: CounterMode = 'total', monsterId?: string): UnlockMethod {
    const who = monsterId ? `ce monstre` : 'monstres';
    const description = mode === 'since-start'
      ? `Vaincre ${count} ${who} à partir de maintenant`
      : `Vaincre ${count} ${who}`;
    return UnlockMethod.counter(monsterKillCounter(monsterId), count, description, mode);
  }

  static campaignTiers(count: number, mode: CounterMode = 'total'): UnlockMethod {
    const description = mode === 'since-start'
      ? `Atteindre ${count} nouveau${count > 1 ? 'x' : ''} palier${count > 1 ? 's' : ''} de la campagne`
      : `Atteindre ${count} palier${count > 1 ? 's' : ''} de la campagne`;
    return UnlockMethod.counter(CAMPAIGN_TIERS_COUNTER, count, description, mode);
  }

  static dishesCooked(count: number, mode: CounterMode = 'total'): UnlockMethod {
    const description = mode === 'since-start'
      ? `Cuisiner ${count} plat${count > 1 ? 's' : ''} à partir de maintenant`
      : `Cuisiner ${count} plat${count > 1 ? 's' : ''}`;
    return UnlockMethod.counter(DISHES_COOKED_COUNTER, count, description, mode);
  }

  static vesselsClicked(count: number, mode: CounterMode = 'total'): UnlockMethod {
    const description = mode === 'since-start'
      ? `Cliquer ${count} vaisseau${count > 1 ? 'x' : ''} à partir de maintenant`
      : `Cliquer ${count} vaisseau${count > 1 ? 'x' : ''}`;
    return UnlockMethod.counter(VESSELS_CLICKED_COUNTER, count, description, mode);
  }

  static musicMinutes(minutes: number, mode: CounterMode = 'total', songId?: string): UnlockMethod {
    const what = songId ? 'ce morceau' : 'de la musique';
    const description = mode === 'since-start'
      ? `Jouer ${what} pendant ${minutes} minute${minutes > 1 ? 's' : ''} à partir de maintenant`
      : `Avoir joué ${what} pendant ${minutes} minute${minutes > 1 ? 's' : ''}`;
    return UnlockMethod.counter(musicSecondsCounter(songId), minutes * 60, description, mode);
  }

  static all(...methods: UnlockMethod[]): UnlockMethod {
    return UnlockMethod.custom(
      (context) => methods.every((method) => method.isUnlocked(context)),
      methods.map((method) => method.description).filter(Boolean).join(' et '),
      methods.reduce(
        (requirements, method) => requirements.concat(method.workerLevelRequirements),
        [] as WorkerLevelRequirement[]
      ),
      methods.reduce(
        (readers, method) => readers.concat(method.progressReaders),
        [] as ProgressReader[]
      ),
      methods.reduce(
        (ids, method) => ids.concat(method.sinceStartCounterIds),
        [] as string[]
      )
    );
  }

  static any(...methods: UnlockMethod[]): UnlockMethod {
    return UnlockMethod.custom(
      (context) => methods.some((method) => method.isUnlocked(context)),
      methods.map((method) => method.description).filter(Boolean).join(' ou '),
      methods.reduce(
        (requirements, method) => requirements.concat(method.workerLevelRequirements),
        [] as WorkerLevelRequirement[]
      ),
      methods.reduce(
        (readers, method) => readers.concat(method.progressReaders),
        [] as ProgressReader[]
      ),
      methods.reduce(
        (ids, method) => ids.concat(method.sinceStartCounterIds),
        [] as string[]
      )
    );
  }
}

/*
Récap des UnlockMethod.

Une règle se lit avec isUnlocked(context). all exige toutes les règles, any une seule.
and et or font la même chose à partir d'une règle déjà construite.
getProgress donne la barre des compteurs et des niveaux de worker.

État du joueur :
- workerLevel(workerIndex, level, description?) : niveau du worker. workerOwned(workerIndex) = niveau 1.
- minClicks(clicks) : or (clics) en poche.
- minManualClicks(clicks) : clics manuels cumulés sur la zone.
- shopItemBought(ref) : item du shop acheté.
- essenceShopLevel(itemId, level) : niveau d'un item du shop d'essence.
- houseLevel(houseId, level) : niveau d'une maison.
- powerBought(powerId) : sort acheté.
- minRespect(respect) : respect des primes.
- familiarLevel(monsterId, level) : niveau d'un familier.
- plannedCombatCompleted(combatId, wins = 1) : victoires d'une aventure.
- questCompleted(questId) : cette quête-là, une fois sa récompense récupérée.
  Exemple : UnlockMethod.questCompleted('main-critical-hit').

Compteurs. mode 'total' lit le profil. mode 'since-start' part de 0 au moment où la quête apparaît.
- counter(counterId, target, description, mode = 'total') : compteur libre.
- monsterKills(count, mode = 'total', monsterId?) : tous les monstres, ou un id (monster1 = Mosh).
- campaignTiers(count, mode = 'total') : aventures gagnées au moins une fois.
- dishesCooked(count, mode = 'total') : plats cuisinés.
- vesselsClicked(count, mode = 'total') : vaisseaux cliqués.
- musicMinutes(minutes, mode = 'total', songId?) : minutes de musique, ou d'un morceau (cristal, pulsation).

custom(predicate, description?) reste disponible quand aucune fabrique ne couvre le cas.
*/
