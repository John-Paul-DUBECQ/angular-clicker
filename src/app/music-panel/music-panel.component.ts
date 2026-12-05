import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, NgZone, OnDestroy, OnInit, Output } from '@angular/core';
import { GameStateService } from '../models/game/game-state.service';
import { MusicView } from '../models/music/music.model';

@Component({
  selector: 'app-music-panel',
  templateUrl: './music-panel.component.html',
  styleUrls: ['./music-panel.component.css'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MusicPanelComponent implements OnInit, OnDestroy {
  view: MusicView | null = null;
  @Output() started = new EventEmitter<void>();
  private frame = 0;

  constructor(
    private gameState: GameStateService,
    private changeDetector: ChangeDetectorRef,
    private zone: NgZone
  ) {}

  ngOnInit(): void {
    this.zone.runOutsideAngular(() => {
      const loop = () => {
        this.view = this.gameState.getMusicView();
        this.changeDetector.detectChanges();
        this.frame = requestAnimationFrame(loop);
      };
      this.frame = requestAnimationFrame(loop);
    });
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.frame);
  }

  play(songId: string): void {
    if (this.gameState.playMusic(songId)) {
      this.started.emit();
    }
  }

  formatRemaining(seconds: number): string {
    const minutes = Math.floor(seconds / 60);
    const rest = seconds % 60;
    return `${minutes}:${rest.toString().padStart(2, '0')}`;
  }
}
