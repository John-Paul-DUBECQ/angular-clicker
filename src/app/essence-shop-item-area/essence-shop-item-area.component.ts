import { Component, ElementRef, EventEmitter, Input, Output, ViewChild } from '@angular/core';
import { EssenceShopItem, scaledUpgradeTotal } from '../models/essence-shop-item';
import { GameStateService } from '../models/game/game-state.service';
import { UnlockUpgrade } from '../models/unlocks/unlock-upgrade';

const POPUP_OFFSET = 12;
const POPUP_VIEWPORT_MARGIN = 12;
const POPUP_SELECTOR = '.essence-shop-item-popup--fixed';

@Component({
    selector: 'app-essence-shop-item-area',
    templateUrl: './essence-shop-item-area.component.html',
    styleUrls: ['./essence-shop-item-area.component.css'],
    standalone: false
})
export class EssenceShopItemAreaComponent {
	@Input() item!: EssenceShopItem;
	@Input() itemIndex!: number;
	@Output() bought = new EventEmitter<number>();

	@ViewChild('itemRef') itemRef!: ElementRef<HTMLElement>;

	popupVisible = false;
	popupStyle: { left: string; top: string } | null = null;

	constructor(private gameState: GameStateService) {}

	get canBuy(): boolean {
		return this.gameState.canBuyEssenceShopItem(this.itemIndex);
	}

	buyItem(): void {
		if (!this.canBuy) return;
		if (this.gameState.buyEssenceShopItem(this.itemIndex)) {
			this.bought.emit(this.itemIndex);
		}
	}

	get effectLabel(): string {
		return this.effects[0]?.label ?? 'Effet';
	}

	get effectPercent(): string {
		return this.effects[0]?.percent ?? '';
	}

	get effects(): Array<{ label: string; percent: string; value: number }> {
		const shownLevel = Math.max(1, this.item.level);
		return this.item.unlockUpgrades.map((entry) => {
			const total = scaledUpgradeTotal(entry, shownLevel);
			const flat = entry.upgrade.type === 'essence-flat';
			return {
				label: essenceUpgradeLabel(entry.upgrade),
				percent: flat
					? `${total >= 0 ? '+' : ''}${total} essence`
					: this.formatPoints(Math.round(total * 100)),
				value: flat ? total : Math.round(total * 100),
			};
		}).sort((first, second) => second.value - first.value);
	}

	private formatPoints(percent: number): string {
		return `${percent >= 0 ? '+' : ''}${percent} %`;
	}

	onMouseEnter(): void {
		const element = this.itemRef?.nativeElement;
		if (!element) return;
		const rect = element.getBoundingClientRect();
		this.popupStyle = {
			left: `${rect.right + POPUP_OFFSET}px`,
			top: `${rect.top + rect.height / 2}px`,
		};
		this.popupVisible = true;
		setTimeout(() => this.clampPopupToViewport(), 0);
	}

	onMouseLeave(): void {
		this.popupVisible = false;
	}

	private clampPopupToViewport(): void {
		const popup = document.querySelector(POPUP_SELECTOR) as HTMLElement | null;
		if (!popup || !this.popupStyle) return;
		const rect = popup.getBoundingClientRect();
		const margin = POPUP_VIEWPORT_MARGIN;
		let left = parseFloat(this.popupStyle.left);
		let top = parseFloat(this.popupStyle.top);
		if (rect.right > window.innerWidth - margin) left -= rect.right - (window.innerWidth - margin);
		if (rect.left < margin) left += margin - rect.left;
		if (rect.top < margin) top += margin - rect.top;
		if (rect.bottom > window.innerHeight - margin) top -= rect.bottom - (window.innerHeight - margin);
		this.popupStyle = { left: `${left}px`, top: `${top}px` };
	}
}

function essenceUpgradeLabel(upgrade: UnlockUpgrade): string {
	if (upgrade.type === 'spawn-rate') return 'Apparition';
	if (upgrade.type === 'essence' || upgrade.type === 'essence-flat') return 'Essence';
	if (upgrade.type === 'hp') return 'PV des monstres';
	if (upgrade.type === 'time') return 'Temps de combat';
	if (upgrade.unlockId.startsWith('familiar:')) return 'Passif';
	return upgrade.type;
}
