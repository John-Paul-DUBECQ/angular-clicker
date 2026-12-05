import { PowerEffect } from '../power-effect.types';
import { listPower } from '../list-power';

/** Id du pouvoir qui ajoute du temps au combat en cours. */
export const MONSTER_TIME_POWER_ID = 'monster-time';

function bonusSeconds(): number {
  const power = listPower.find((entry) => entry.id === MONSTER_TIME_POWER_ID);
  return power?.unlockUpgrades?.find((upgrade) => upgrade.type === 'bonus-seconds')?.value ?? 30;
}

/** Effet : ajoute les secondes déclarées au temps imparti du combat actuel. */
export const monsterTimeEffect: PowerEffect = (context) => {
  context.addMonsterTime(bonusSeconds());
};
