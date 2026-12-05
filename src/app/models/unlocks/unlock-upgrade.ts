/**
 * Bonus chiffré. L'origine n'a pas d'importance : seul le couple `unlockId` + `type` compte.
 * Les bonus actifs du même couple s'additionnent, qu'ils viennent du shop, d'un sort ou d'un plat.
 * - `permanent` : défaut. Le bonus reste tant que sa source le garde (achat, niveau).
 * - `temporary` : même stat, mais pour `seconds` secondes une fois activé.
 *   Exemple : `temporary('mana', 'max', 300, 60)` ajoute 300 de mana max pendant une minute.
 * - `while-combo` : réservé à la musique, tant que le combo tient.
 * - `on-click` : un bouton. `seconds` est le cooldown de base. Le bonus n'est pas ajouté au total.
 */
export type UnlockUpgradeDuration = 'permanent' | 'temporary' | 'while-combo' | 'on-click';

export class UnlockUpgrade {
  private constructor(
    readonly unlockId: string,
    readonly type: string,
    readonly value: number,
    readonly duration: UnlockUpgradeDuration,
    /** Durée en secondes. Présente seulement pour un bonus temporaire. */
    readonly seconds?: number,
  ) {}

  static permanent(unlockId: string, type: string, value: number): UnlockUpgrade {
    return new UnlockUpgrade(unlockId, type, value, 'permanent');
  }

  static temporary(unlockId: string, type: string, value: number, seconds: number): UnlockUpgrade {
    return new UnlockUpgrade(unlockId, type, value, 'temporary', seconds);
  }

  static whileCombo(unlockId: string, type: string, value: number): UnlockUpgrade {
    return new UnlockUpgrade(unlockId, type, value, 'while-combo');
  }

  /** Bouton. `seconds` est le délai avant de pouvoir recliquer. */
  static onClick(unlockId: string, type: string, value: number, cooldownSeconds: number): UnlockUpgrade {
    return new UnlockUpgrade(unlockId, type, value, 'on-click', cooldownSeconds);
  }

  /** Même bonus, avec la valeur déjà mise à l'échelle (niveau, combo, etc.). */
  withValue(value: number): UnlockUpgrade {
    return new UnlockUpgrade(this.unlockId, this.type, value, this.duration, this.seconds);
  }

  withSeconds(seconds: number): UnlockUpgrade {
    return new UnlockUpgrade(this.unlockId, this.type, this.value, this.duration, seconds);
  }

  matches(unlockId: string, type: string): boolean {
    return this.unlockId === unlockId && this.type === type;
  }
}

export interface UnlockUpgradeQuery {
  /** Ignore une source en train de calculer sa propre valeur, pour éviter une boucle. */
  exceptSourceId?: string;
  duration?: UnlockUpgradeDuration;
  /** Instant utilisé pour savoir quels bonus temporaires sont encore actifs. */
  now?: number;
}

/*
Récap des UnlockUpgrade.

La valeur indiquée est celle passée au constructeur, avant mise à l'échelle.
Les sources n'ajoutent le bonus au total que pendant qu'il est actif.

Shop, mana, primes, maisons, soleil, critiques (permanent, dès l'achat) :
- mana / max : mana maximum ajouté (300 avec 300).
- mana / regen : mana/s ajouté (0.05 avec 0.05).
- house:bait / interval-seconds : réduction du délai entre deux appâts (secondes).
- house:bait / amount : nombre d'appâts produits à chaque cycle (1 avec 1).
- house:vessel-rush / count : vaisseaux supplémentaires pour la Rafale stellaire.
- house:vessel-rush / duration : secondes supplémentaires pour la Rafale stellaire.
- house:vessel-reward / reward : multiplicateur des récompenses des vaisseaux (0.1 = +10 %).
- house:vessel-reward / spawn-interval : réduction additive du facteur d'intervalle des vaisseaux (0.1 = −10 %).
- house:solar-balance / afk-to-click : bonus des dégâts AFK transférés au clic.
- house:solar-balance / click-to-afk : bonus des dégâts de clic transférés en AFK.
- house:solar-blue / click-reward : bonus des récompenses en phase bleue.
- house:solar-blue / auto-damage : bonus des dégâts AFK en phase bleue.
- house:solar-blue / mana-per-click : mana gagné par clic en phase bleue.
- house:solar-blue / critical-chance : chance critique ajoutée en phase bleue.
- house:solar-blue / critical-damage : multiplicateur des dégâts critiques en phase bleue.
- house:solar-yellow / spawn-rate : bonus du taux d'apparition des monstres en phase jaune.
- house:solar-yellow / streak-click : bonus de progression du streak en phase jaune.
- house:critical / chance : bonus de chance critique ajouté par la maison du Mineur.
- house:delay-kitchen / duration : secondes ajoutées à tous les plats.
- monster / spawn-rate : bonus du taux d'apparition des monstres (0.01 = +1 %).
- monster / essence : bonus des gains d'essence des monstres.
- monster / essence-flat : essence ajoutée au butin, hors pourcentage.
- monster / hp : bonus des PV des monstres.
- monster / time : bonus du temps disponible contre les monstres.
- monster / drops : bonus multiplicatif des drops de monstres.
- monster / gold : bonus multiplicatif des récompenses en clics des monstres.
- prime / respect-flat : respect entier ajouté au gain d'une prime (4 avec 4).
- prime / respect-percent : pourcentage ajouté au gain d'une prime (0.25 = +25 %).
- prime / time : secondes ajoutées au temps pour tuer la cible d'une prime (10 avec 10).
- prime / discount : réduction du prix en or des marchands itinérants (0.1 = −10 %).
- sun / chance : chance critique ajoutée (0.01 = +1 point de pourcentage).
- sun / damage : multiplicateur de dégâts du clic Soleil (+10 % avec 0.1).
- sun / size : taille du Soleil (+10 % avec 0.1).
- sun / speed : vitesse de rotation du Soleil (+10 % avec 0.1, une valeur négative ralentit).
- critical-hit / chance : chance critique ajoutée (0.01 = +1 point de pourcentage).
- critical-hit / damage : dégâts critiques (+10 % avec 0.1).
- vessel / speed : vitesse de déplacement des vaisseaux (+10 % avec 0.1).
- vessel-rush / count : vaisseaux ajoutés à Rafale stellaire (+2 avec 2).
- streak / damage : multiplicateur de dégâts du streak (+10 % avec 0.1).
- streak / clicks : réduction du nombre de clics requis pour remplir le streak (10 % avec 0.1).
- streak / decay : ralentissement de la baisse de la barre streak (10 % avec 0.1).
- power:<id> / mana-cost : réduction du coût de mana du sort (10 % avec 0.1).
- power:<id> / cooldown : réduction du cooldown du sort en secondes (10 avec 10).
- power:<id> / duration : augmentation de la durée des effets temporisés (10 % avec 0.1).
- power:<id> / strength : augmentation de la puissance (10 % avec 0.1 ; dégâts et faiblesse).
- power:<id> / effect : ajouté à l'effet de base du sort (0.5 sur 힘 passe le multiplicateur de 2 à 2.5, avant strength).
- power:<id> / buff-seconds : secondes ajoutées à la durée du buff (15 sur 힘 passe de 60 s à 75 s, avant le bonus en %).
  Ces deux bonus acceptent permanent ou temporary(secondes). Un temporary actif au moment du lancement est pris en compte.
  IDs de sorts : power, weakness, spawn-mob, monster-time, vessel-rush.
- dish:<id> / duration : secondes ajoutées à la durée du plat (+10 s avec 10).
- dish:<id> / <propriété> : bonus d'une propriété du plat, ajouté seulement pendant qu'il est actif.
  Propriétés : monsterSpawnRateMultiplier, vesselSpawnRateMultiplier, damageMultiplier,
  criticalChanceBonus, criticalDamageBonus, luck, essenceDropMultiplier,
  resourceDropMultiplier, ticketRewardMultiplier, adventureCooldownFactor.
  0.3 sur un taux = +30 %. damageMultiplier s'ajoute au multiplicateur du plat.
  adventureCooldownFactor se retranche (0.25 = −25 %). luck s'ajoute à la chance de la loterie.

Passifs de familiers (permanent, valeur courante = par niveau × niveau × bonus) :
- player-damage:<biome> / bonus : dégâts de clic et AFK dans le biome (0.02 = +2 % par niveau).
- familiar-damage:<biome> / bonus : dégâts des familiers dans le biome.
- luck / flat : chance ajoutée (1 = +1 par niveau).
- familiar:<id> / per-level : ajouté à la valeur par niveau du passif.
- familiar:<id> / multiplier : multiplicateur du passif (0.1 = +10 %).
- familiar:<id> / choice-level : niveaux retirés au seuil de choix de la cible.
- familiar:<id> / cooldown : secondes retirées au cooldown des boutons de ce familier (minimum 1 s).

Boutons de familier (on-click, posés dans `actions` du monstre, seconds = cooldown) :
Plusieurs effets du même bouton partent ensemble. Le cooldown est le plus grand `seconds`.
- force-spawn : fait apparaître un monstre. `choice: 'monster'` ajoute le menu de cible.
- call-merchant : appelle un marchand. `choice: 'merchant'` ajoute le menu de cible.
- summon-vessels : `value` vaisseaux. Un second effet `vessel-duration` donne les secondes de base.
  Le nombre et la durée prennent les mêmes bonus que Rafale stellaire
  (vessel-rush/count, house:vessel-rush, power:vessel-rush/effect, buff-seconds et duration).
- spawn-vessel : `value` vaisseaux tout de suite, avec les mêmes bonus de nombre.
- auto-place, `page: 'eggs'` : tant que le bouton est actif, pose un œuf en stock
  dans le premier emplacement vide, toutes les `seconds` secondes.
  Exemple : onClick('familiar:farlulin', 'auto-place', 1, 30).

Cuisine (temporary, publié seulement pendant que le plat est actif) :
- dish:<id> / <propriété> : effet de base du plat, même couple que le bonus de shop ci-dessus.
- familiar:<id> / per-level | multiplier | choice-level : passif renforcé le temps du plat.

Sorts (temporary, la durée en secondes est celle du buff) :
- damage / multiplier : multiplicateur de dégâts pendant le buff du sort 힘 (2 = ×2, 60 s).
- power:power / effect et power:power / buff-seconds : améliorations de cet effet et de cette durée.
- streak / combo-multiplier : multiplicateur des clics requis pour le streak pendant 약점 (0.5 = moitié).
- streak / speed-multiplier : multiplicateur de la vitesse de descente du streak pendant 약점.
- power:weakness / buff-seconds : durée de base de 약점, en secondes.
- monster / force-spawn : Invocation fait apparaître le prochain monstre (effet immédiat).
- monster / bonus-seconds : secondes ajoutées au combat en cours par +30s combat.
- vessel-rush / base-count : vaisseaux de base de Rafale stellaire.
- vessel-rush / base-duration : secondes de base de Rafale stellaire.
  count et duration, sans le préfixe base, restent les bonus permanents du shop et des maisons.
  mana-cost, cooldown, duration et strength restent les bonus permanents power:<id>.

Shop d'essences (permanent, valeur × niveau, ou × n(n+1)/2 si l'échelle est triangulaire) :
- monster / spawn-rate, hp, time, essence : même couple que les bonus de monstres du shop.
- monster / essence-flat : essence fixe ajoutée par niveau.

Musique (while-combo, seulement tant que le combo tient) :
- music / damage : multiplicateur de dégâts (1.25 = ×1.25).
- music / critical-damage : multiplicateur des dégâts critiques.
- music / force-critical : tous les coups sont critiques (1 = oui).
- music / constant-monsters : les monstres apparaissent en continu (1 = oui).
*/
