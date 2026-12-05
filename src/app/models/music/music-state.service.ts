import { Injectable, Optional } from '@angular/core';
import { UnlockContext } from '../unlocks/unlock-method';
import {
  EMPTY_MUSIC_MODIFIERS,
  MUSIC_SONGS,
  MUSIC_UNLOCK,
  MusicModifiers,
  MusicSaveData,
  MusicSongDefinition,
  MusicView,
  musicBeatColor,
  musicSecondaryLabel,
  musicUpgradeValue,
} from './music.model';
import { StrudelPlayerService } from './strudel-player.service';
import { UnlockUpgradeService } from '../game/unlock-upgrade.service';
import { UnlockUpgrade } from '../unlocks/unlock-upgrade';

interface ActivePerformance {
  songId: string;
  startedAt: number;
  endsAt: number;
  beatMs: number;
  beats: number;
  combo: number;
  lastBeat: number;
  hitThisBeat: boolean;
}

@Injectable({ providedIn: 'root' })
export class MusicStateService {
  private cooldownEndsAt: Record<string, number> = {};
  private active: ActivePerformance | null = null;

  constructor(
    private player: StrudelPlayerService,
    @Optional() unlockUpgrades?: UnlockUpgradeService
  ) {
    unlockUpgrades?.register({
      id: 'music',
      activeUpgrades: () => this.comboUpgrades(),
    });
  }

  getSaveData(): MusicSaveData {
    return { cooldownEndsAt: { ...this.cooldownEndsAt } };
  }

  setSaveData(data?: MusicSaveData): void {
    this.cooldownEndsAt = {};
    this.active = null;
    Object.entries(data?.cooldownEndsAt ?? {}).forEach(([id, endsAt]) => {
      if (MUSIC_SONGS.some((song) => song.id === id) && Number.isFinite(endsAt)) {
        this.cooldownEndsAt[id] = endsAt;
      }
    });
  }

  isUnlocked(context: UnlockContext): boolean {
    return MUSIC_UNLOCK.isUnlocked(context);
  }

  getPlayingSongId(): string | null {
    return this.active?.songId ?? null;
  }

  play(songId: string, now: number, context: UnlockContext): boolean {
    this.tick(now);
    if (!this.isUnlocked(context) || this.active) return false;
    const song = MUSIC_SONGS.find((entry) => entry.id === songId);
    if (!song || now < (this.cooldownEndsAt[song.id] ?? 0)) return false;
    const beatMs = 60000 / song.cpm / song.beats;
    this.active = {
      songId: song.id,
      startedAt: now,
      endsAt: now + song.durationMinutes * 60 * 1000,
      beatMs,
      beats: song.beats,
      combo: 0,
      lastBeat: 0,
      hitThisBeat: false,
    };
    this.player.play(song.code);
    return true;
  }

  
  /** Un clic valide est attendu sur chaque temps de la mesure. */
  registerClick(now: number): boolean {
    this.tick(now);

    const active = this.active;
    if (!active) return false;

    // Plusieurs clics sur le même temps : faute.
    if (active.hitThisBeat) {
      active.combo = 0;
      return false;
    }

    active.hitThisBeat = true;
    active.combo += 1;
    return true;
  }


  tick(now: number): void {
    const active = this.active;
    if (!active) return;
    if (now >= active.endsAt) {
      this.finish(now);
      return;
    }
    const beat = Math.floor((now - active.startedAt) / active.beatMs);
    if (beat === active.lastBeat) return;
    if (this.missedDownbeat(active.lastBeat, beat, active.hitThisBeat)) {
      active.combo = 0;
    }
    active.lastBeat = beat;
    active.hitThisBeat = false;
  }

  getModifiers(): MusicModifiers {
    const upgrades = this.comboUpgrades();
    if (upgrades.length === 0) return EMPTY_MUSIC_MODIFIERS;
    return {
      damageMultiplier: musicUpgradeValue(upgrades, 'damage', 1) || 1,
      criticalDamageMultiplier: musicUpgradeValue(upgrades, 'critical-damage', 1) || 1,
      forceCritical: musicUpgradeValue(upgrades, 'force-critical') > 0,
      constantMonsters: musicUpgradeValue(upgrades, 'constant-monsters') > 0,
    };
  }

  getView(now: number, context: UnlockContext): MusicView {
    this.tick(now);
    const unlocked = this.isUnlocked(context);
    const modifiers = this.getModifiers();
    const activeSong = this.active
      ? MUSIC_SONGS.find((song) => song.id === this.active?.songId)
      : undefined;
    return {
      unlocked,
      unlockLabel: MUSIC_UNLOCK.description ?? '',
      playing: this.active != null,
      combo: this.active?.combo ?? 0,
      beats: activeSong ? this.beatViews(activeSong, now) : [],
      damageMultiplier: modifiers.damageMultiplier,
      criticalDamageMultiplier: modifiers.criticalDamageMultiplier,
      passiveActive: modifiers.damageMultiplier > 1,
      audioError: this.player.getError(),
      songs: MUSIC_SONGS.map((song) => this.toSongView(song, now, unlocked)),
    };
  }

  
  /** Chaque temps quitté sans clic casse le combo. */
  private missedDownbeat(
    fromBeat: number,
    toBeat: number,
    hitBeatLeft: boolean
  ): boolean {
    if (!hitBeatLeft) return true;

    // Vérifie également les temps éventuellement sautés.
    for (let beat = fromBeat + 1; beat < toBeat; beat += 1) {
      return true;
    }

    return false;
  }


  private comboUpgrades(): readonly UnlockUpgrade[] {
    if (!this.active || this.active.combo < 1) return [];
    return MUSIC_SONGS.find((song) => song.id === this.active?.songId)?.unlockUpgrades ?? [];
  }

  private finish(now: number): void {
    const active = this.active;
    if (!active) return;
    const song = MUSIC_SONGS.find((entry) => entry.id === active.songId);
    this.cooldownEndsAt[active.songId] = now + (song?.cooldownSeconds ?? 60) * 1000;
    this.active = null;
    this.player.hush();
  }

  private beatPosition(active: ActivePerformance, now: number): number {
    const beat = Math.floor((now - active.startedAt) / active.beatMs);
    return ((beat % active.beats) + active.beats) % active.beats;
  }

  private toSongView(song: MusicSongDefinition, now: number, unlocked: boolean) {
    const active = this.active?.songId === song.id ? this.active : null;
    const cooldownLeft = Math.max(0, Math.ceil(((this.cooldownEndsAt[song.id] ?? 0) - now) / 1000));
    const playing = active != null;
    return {
      id: song.id,
      name: song.name,
      description: song.description,
      durationMinutes: song.durationMinutes,
      cooldownSeconds: song.cooldownSeconds,
      remainingSeconds: playing
        ? Math.max(0, Math.ceil((active.endsAt - now) / 1000))
        : cooldownLeft,
      damageMultiplier: musicUpgradeValue(song.unlockUpgrades, 'damage', 1) || 1,
      criticalDamageMultiplier: musicUpgradeValue(song.unlockUpgrades, 'critical-damage', 1) || 1,
      secondaryLabel: musicSecondaryLabel(song.unlockUpgrades),
      canPlay: unlocked && !this.active && cooldownLeft <= 0,
      playing,
      combo: active?.combo ?? 0,
      passiveActive: (active?.combo ?? 0) > 0,
      beats: this.beatViews(song, now),
    };
  }

  private beatViews(song: MusicSongDefinition, now: number) {
    const active = this.active?.songId === song.id ? this.active : null;
    const playing = active != null;

    const position = active ? this.beatPosition(active, now) : 0;
    const cycle = active
      ? Math.floor((now - active.startedAt) / active.beatMs / active.beats)
      : 0;

    return Array.from({ length: song.beats }, (_, index) => {
      const current = playing && index === position;
      const hit = current && active?.hitThisBeat === true;

      return {
        index,
        current,
        hit,
        color: current
          ? musicBeatColor(cycle, index, true)
          : '#2c2c34',
      };
    });
  }
}
