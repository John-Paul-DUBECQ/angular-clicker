import { PowerEffect } from '../power-effect.types';
import { listPower } from '../list-power';

export const VESSEL_RUSH_POWER_ID = 'vessel-rush';

function spellValue(type: string, fallback: number): number {
  const power = listPower.find((entry) => entry.id === VESSEL_RUSH_POWER_ID);
  return power?.unlockUpgrades?.find((upgrade) => upgrade.type === type)?.value ?? fallback;
}

export const VESSEL_RUSH_BASE_COUNT = spellValue('base-count', 10);
export const VESSEL_RUSH_BASE_DURATION_SECONDS = spellValue('base-duration', 3);

export const vesselRushEffect: PowerEffect = (context) => {
  context.summonVessels(VESSEL_RUSH_BASE_COUNT, VESSEL_RUSH_BASE_DURATION_SECONDS);
};
