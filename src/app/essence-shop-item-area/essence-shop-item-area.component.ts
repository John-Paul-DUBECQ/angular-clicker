import { Component, ElementRef, EventEmitter, Input, Output, ViewChild } from '@angular/core';
import { EssenceShopItem, linearPercentAdded, scaledLevelWeight, totalPercentAdded } from '../models/essence-shop-item';
import { GameStateService } from '../models/game/game-state.service';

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
		return this.effectLabels[this.item.effectType] || 'Effet';
	}

	get effectPercent(): string {
		return this.formatPoints(linearPercentAdded(this.item.effectValue, this.item.level));
	}

	get effects(): Array<{ label: string; percent: string; value: number }> {
		const effects: Array<{ label: string; percent: string; value: number }> = [];
		if (this.item.effectType !== 'passive') {
			const added = linearPercentAdded(this.item.effectValue, this.item.level);
			effects.push({
				label: this.effectLabels[this.item.effectType] || 'Effet',
				percent: this.formatPoints(added),
				value: added,
			});
		}

		if (this.item.secondaryEssenceMode === 'flat') {
			const perLevel = this.item.secondaryEssenceFlat ?? 0;
			const total = perLevel * Math.max(1, this.item.level);
			effects.push({
				label: this.effectLabels.essence,
				percent: `${total >= 0 ? '+' : ''}${total} essence`,
				value: total,
			});
		} else if (this.item.secondaryEssenceMultiplier != null) {
			const added = totalPercentAdded(this.item.secondaryEssenceMultiplier, this.item.level);
			effects.push({
				label: this.effectLabels.essence,
				percent: this.formatPoints(added),
				value: added,
			});
		}

		if (this.item.passiveUpgrade) {
			const weight = this.item.level <= 0 ? 1 : scaledLevelWeight(this.item.level);
			const added = Math.round(this.item.passiveUpgrade.perLevel * weight * 100);
			effects.push({
				label: 'Passif',
				percent: this.formatPoints(added),
				value: added,
			});
		}

		return effects.sort((first, second) => second.value - first.value);
	}

	private readonly effectLabels: Record<string, string> = {
		spawnRate: 'Apparition',
		essence: 'Essence',
		hp: 'PV des monstres',
		time: 'Temps de combat',
		passive: 'Passif',
	};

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
