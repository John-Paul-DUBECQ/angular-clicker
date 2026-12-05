import { PowerEffect } from '../power-effect.types';
import { listPower } from '../list-power';

/** Id du pouvoir "약점" (baisse le montant total de combo nécessaire pour activer le buff et baisse la vitesse de redescente). */
export const WEAKNESS_POWER_ID = 'weakness';

function spellValue(type: string, fallback: number): number {
  const power = listPower.find((entry) => entry.id === WEAKNESS_POWER_ID);
  return power?.unlockUpgrades?.find((upgrade) => upgrade.type === type)?.value ?? fallback;
}

function spellSeconds(type: string, fallback: number): number {
  const power = listPower.find((entry) => entry.id === WEAKNESS_POWER_ID);
  return power?.unlockUpgrades?.find((upgrade) => upgrade.type === type)?.seconds ?? fallback;
}

/**
 * Quand le pouvoir est activé :
 * - la streak nécessite moins de clics pour s’activer,
 * - une fois active, la barre descend moins vite.
 * Les deux multiplicateurs et la durée sont les UnlockUpgrade du sort.
 */
export const weaknessPowerEffect: PowerEffect = (context) => {
  const seconds = spellSeconds('combo-multiplier', 60);
  context.setComboMultiplier(spellValue('combo-multiplier', 0.5), seconds);
  context.setSpeedDecrease(spellValue('speed-multiplier', 0.5), seconds);
};
