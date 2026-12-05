import { UnlockUpgrade } from './unlock-upgrade';
import { UnlockUpgradeService } from '../game/unlock-upgrade.service';
import { ShopItem } from '../shop-item';

describe('UnlockUpgrade', () => {
  it('keeps the duration on the bonus', () => {
    const permanent = UnlockUpgrade.permanent('critical-hit', 'chance', 0.01);
    const temporary = UnlockUpgrade.temporary('damage', 'multiplier', 2, 60);
    const combo = UnlockUpgrade.whileCombo('music', 'force-critical', 1);

    expect(permanent.duration).toBe('permanent');
    expect(temporary.duration).toBe('temporary');
    expect(combo.duration).toBe('while-combo');
    expect(permanent.withValue(0.04).value).toBe(0.04);
    expect(permanent.withValue(0.04).duration).toBe('permanent');
    expect(temporary.seconds).toBe(60);
  });

  it('adds a temporary bonus on top of a permanent one, then drops it', () => {
    const service = new UnlockUpgradeService();
    service.setShopItems([{
      name: 'Cristal',
      description: '',
      price: 1,
      bought: true,
      unlockUpgrade: UnlockUpgrade.permanent('mana', 'max', 300),
    }]);
    service.activate(UnlockUpgrade.temporary('mana', 'max', 300, 60), 1_000);
    expect(service.getBonus('mana', 'max', { now: 1_000 })).toBe(600);
    expect(service.getBonus('mana', 'max', { now: 61_000 })).toBe(300);
  });

  it('sums bought shop bonuses with the active sources', () => {
    const service = new UnlockUpgradeService();
    const item: ShopItem = {
      name: 'Pierre',
      description: '',
      price: 1,
      bought: true,
      unlockUpgrade: UnlockUpgrade.permanent('critical-hit', 'chance', 0.01),
    };
    service.setShopItems([item]);
    service.register({
      id: 'music',
      activeUpgrades: () => [UnlockUpgrade.whileCombo('music', 'damage', 1.25)],
    });

    expect(service.getBonus('critical-hit', 'chance')).toBe(0.01);
    expect(service.getBonus('music', 'damage')).toBe(1.25);
    expect(service.getBonus('music', 'damage', { duration: 'permanent' })).toBe(0);
    expect(service.getBonus('critical-hit', 'chance', { exceptSourceId: 'music' })).toBe(0.01);
  });

  it('keeps an on-click bonus out of the total', () => {
    const service = new UnlockUpgradeService();
    const click = UnlockUpgrade.onClick('familiar:super-mosh', 'force-spawn', 1, 60);
    service.register({ id: 'familiar', activeUpgrades: () => [click] });
    expect(click.duration).toBe('on-click');
    expect(click.seconds).toBe(60);
    expect(service.getBonus('familiar:super-mosh', 'force-spawn')).toBe(0);
  });

  it('does not ask a source for the bonus it is already computing', () => {
    const service = new UnlockUpgradeService();
    service.register({
      id: 'familiar',
      activeUpgrades: () => [
        UnlockUpgrade.permanent('player-damage:forest', 'bonus', 0.04 + service.getBonus('familiar:mosh', 'per-level')),
      ],
    });
    service.register({
      id: 'shop-like',
      activeUpgrades: () => [UnlockUpgrade.permanent('familiar:mosh', 'per-level', 0.01)],
    });

    expect(service.getBonus('player-damage:forest', 'bonus')).toBeCloseTo(0.05);
  });
});
