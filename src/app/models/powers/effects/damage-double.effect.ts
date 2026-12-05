import { PowerEffect } from '../power-effect.types';
import { listPower } from '../list-power';

/** Id du pouvoir "마법" (double dégâts 1 min). */
export const DAMAGE_DOUBLE_POWER_ID = 'power';

function spellValue(type: string, fallback: number): number {
  const power = listPower.find((entry) => entry.id === DAMAGE_DOUBLE_POWER_ID);
  return power?.unlockUpgrades?.find((upgrade) => upgrade.type === type)?.value ?? fallback;
}

function spellSeconds(type: string, fallback: number): number {
  const power = listPower.find((entry) => entry.id === DAMAGE_DOUBLE_POWER_ID);
  return power?.unlockUpgrades?.find((upgrade) => upgrade.type === type)?.seconds ?? fallback;
}

/** Effet : augmente les dégâts pendant la durée déclarée sur le sort. */
export const damageDoubleEffect: PowerEffect = (context) => {
  context.setDamageBuff(spellValue('multiplier', 2), spellSeconds('multiplier', 60));
};
