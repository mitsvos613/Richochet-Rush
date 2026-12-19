import { arenas } from './arenas';
import { AudioEngine } from './audio';
import { Career } from './career';
import { normalize, stepCourier } from './physics';
import { Renderer } from './render';
import { GameSdk } from './sdk';
import { WORLD, type Courier, type GameState, type Particle, type Point, type Popup } from './model';

const BEST_KEY = 'ricochet-rush-best';
const ALLOWED_TRANSITIONS: Record<GameState, readonly GameState[]> = {
  boot: ['title'],
  title: ['playing'],
  playing: ['playing', 'paused', 'gameover', 'victory'],
  paused: ['playing'],
  gameover: ['playing'],
  victory: ['playing'],
};

export class Game {
  state: GameState = 'boot';
  arenaIndex = 0;
  dropIndex = 0;
  score = 0;
  best = GameSdk.readNumber(BEST_KEY);
  fuse = 0;
  bankCount = 0;
  combo = 0;
  comboTimer = 0;
  boostSpeed = 1;
  boostTimer = 0;
  aiming = false;
  aim: Point = { x: 1, y: 0 };
  courier: Courier = { position: { x: 135, y: 350 }, velocity: { x: 0, y: 0 }, radius: 11, launched: false };
  particles: Particle[] = [];
  popups: Popup[] = [];
  shake: Point = { x: 0, y: 0 };
  blastRadius = 0;
  blastPosition: Point = { x: 0, y: 0 };
  private hitstop = 0;
  private blastTimer = 0;
  private shakePower = 0;
  private warningAt = 0;
  private frame = 0;

  private routeFuseQuality = 0;
  private routeBankTotal = 0;
  private routeDeliveries = 0;

  constructor(private renderer: Renderer, private audio: AudioEngine, private sdk: GameSdk, readonly career: Career, private onChange: () => void) {}

  get arena() { return arenas[this.arenaIndex]; }
  get activeDrop() { return this.arena.drops[this.dropIndex]; }
  get fuseMax() { return this.arena.fuseSeconds * (1 + this.career.level('stabilizer') * 0.08) * (this.career.overclock ? 0.82 : 1); }

  showTitle() { this.setState('title'); }

  handleAction(action: 'primary' | 'escape' | 'launch' | 'restart') {
    if (action === 'launch') { this.launch(); return; }
    if (action === 'restart') {
      if (this.state === 'boot') this.showTitle();
      this.startRun();
      return;
    }
    if (this.state === 'paused') { this.resume(); return; }
    if (this.state === 'title' || this.state === 'gameover' || this.state === 'victory') {
      this.startRun();
      return;
    }
    if (action === 'escape' && this.state === 'playing') this.pause();
  }

  startRun() {
    this.arenaIndex = 0;
    this.score = 0;
    this.particles = [];
    this.popups = [];
    this.blastRadius = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.boostSpeed = 1;
    this.boostTimer = 0;
    this.hitstop = 0;
    this.shakePower = 0;
    this.shake = { x: 0, y: 0 };
    this.startArena();
    this.audio.resume().catch(() => undefined);
    this.sdk.gameplayStart();
    this.setState('playing');
  }

  restart() { this.startRun(); }

  pause() {
    if (this.state === 'playing') this.setState('paused');
  }

  resume() {
    if (this.state === 'paused') {
      this.audio.resume().catch(() => undefined);
      this.sdk.gameplayStart();
      this.setState('playing');
    }
  }

  addBonusFuse(seconds: number) {
    if (this.state === 'paused') this.fuse = Math.min(this.arena.fuseSeconds, this.fuse + seconds);
  }

  togglePause() {
    if (this.state === 'playing') this.pause();
    else if (this.state === 'paused') this.resume();
  }

  setAim(direction: Point, active: boolean) {
    if (!this.courier.launched && Math.hypot(direction.x, direction.y) > 4) {
      this.aim = normalize(direction);
      this.aiming = active;
    }
  }

  launch() {
    if (this.state !== 'playing' || this.courier.launched) return;
    const direction = normalize(this.aim);
    const speed = 520 * (1 + this.career.level('thrusters') * 0.08) * this.boostSpeed;
    this.courier.velocity = { x: direction.x * speed, y: direction.y * speed };
    this.courier.launched = true;
    this.aiming = false;
    this.audio.resume().catch(() => undefined);
  }

  update(dt: number) {
    this.frame += 1;
    this.updateEffects(dt);
    if (this.state !== 'playing') return;
    if (this.hitstop > 0) { this.hitstop = Math.max(0, this.hitstop - dt); return; }
    this.comboTimer = Math.max(0, this.comboTimer - dt);
    this.boostTimer = Math.max(0, this.boostTimer - dt);
    if (this.boostTimer === 0) this.boostSpeed = 1;
    this.fuse = Math.max(0, this.fuse - dt);
    if (this.warningAt > 0 && this.fuse <= this.warningAt) {
      this.warningAt -= 1;
      this.audio.warn();
    }
    if (this.fuse === 0) { this.explode(); return; }

    if (this.courier.launched) {
      const collisions = stepCourier(this.courier, this.arena.walls, dt);
      for (const collision of collisions) {
        if (collision.surface === 'standard' || collision.surface === 'boost') {
          this.bankCount += 1;
          this.audio.bank();
          this.addPopup(this.courier.position, `BANK  x${this.bankCount + 1}`);
          this.addSparks(this.courier.position, collision.surface === 'boost' ? '#b7e779' : '#e5e5ce', collision.normal);
        }
        if (collision.surface === 'boost') {
          this.boostSpeed = Math.min(1.72, this.boostSpeed + 0.12);
          this.boostTimer = 2.4;
        }
        if (collision.surface === 'hazard') {
          const velocity = normalize(this.courier.velocity);
          const incidence = Math.abs(velocity.x * collision.normal.x + velocity.y * collision.normal.y);
          if (incidence < 0.36 - this.career.level('dampener') * 0.035) { this.explode(); return; }
          this.fuse = Math.max(1, this.fuse - (1.8 - this.career.level('dampener') * 0.25));
          this.addSparks(this.courier.position, '#ff765f', collision.normal);
        }
      }
      const distance = Math.hypot(this.courier.position.x - this.activeDrop.x, this.courier.position.y - this.activeDrop.y);
      if (distance < this.activeDrop.radius + this.courier.radius + this.career.level('magnet') * 4) this.deliver();
    } else if (this.frame % 2 === 0) {
      this.particles.push({ x: this.courier.position.x - this.aim.x * 17, y: this.courier.position.y - this.aim.y * 17, velocity: { x: -this.aim.x * 10, y: -this.aim.y * 10 }, life: 0.22, maxLife: 0.22, color: '#b7e779', size: 2.5 });
    }
  }

  draw() {
    if (!this.arena) return;
    this.renderer.draw({
      arena: this.arena, arenaIndex: this.dropIndex, courier: this.courier, aiming: this.aiming || !this.courier.launched,
      aim: this.aim, fuse: this.fuse, fuseMax: this.fuseMax, combo: this.combo, bankCount: this.bankCount,
      particles: this.particles, popups: this.popups, state: this.state,
      shake: this.shake, blastRadius: this.blastRadius, blastPosition: this.blastPosition,
    });
  }

  private startArena() {
    this.dropIndex = 0;
    this.bankCount = 0;
    this.fuse = this.fuseMax;
    this.warningAt = Math.min(5, this.fuseMax * 0.4);
    this.routeFuseQuality = 0;
    this.routeBankTotal = 0;
    this.routeDeliveries = 0;
    this.boostSpeed = this.boostTimer > 0 ? this.boostSpeed : 1;
    this.courier = { position: { ...this.arena.start }, velocity: { x: 0, y: 0 }, radius: 11, launched: false };
    this.aim = normalize({ x: this.activeDrop.x - this.courier.position.x, y: this.activeDrop.y - this.courier.position.y });
    this.aiming = false;
    this.onChange();
  }

  private deliver() {
    const multiplier = Math.max(1, 1 + this.bankCount + Math.min(this.combo, 4));
    const points = (100 + this.bankCount * 75 + this.combo * 25) * multiplier;
    this.score += points;
    this.best = Math.max(this.best, this.score);
    GameSdk.write(BEST_KEY, this.best);
    if (this.comboTimer > 0) this.combo += 1;
    else this.combo = 1;
    this.comboTimer = 2.4;
    if (this.combo > 1) {
      this.boostSpeed = Math.min(1.72, this.boostSpeed + 0.1);
      this.boostTimer = 2.4;
    }
    this.audio.delivery(this.combo);
    if (this.bankCount >= 4) this.sdk.happytime();
    const cash = Math.floor((8 + this.bankCount * 4) * (this.career.overclock ? 1.5 : 1));
    this.career.earn(cash);
    this.routeFuseQuality += this.fuse / this.fuseMax;
    this.routeBankTotal += this.bankCount;
    this.routeDeliveries += 1;
    this.addPopup(this.courier.position, `+${points}  x${multiplier}`);
    if (multiplier >= 4) this.hitstop = 0.11;
    this.courier.launched = false;
    this.courier.velocity = { x: 0, y: 0 };
    this.dropIndex += 1;
    if (this.dropIndex >= this.arena.drops.length) {
      const averageFuse = this.routeFuseQuality / Math.max(1, this.routeDeliveries);
      const averageBanks = this.routeBankTotal / Math.max(1, this.routeDeliveries);
      const medal = averageFuse >= 0.4 && averageBanks >= 1.5 ? 3 : averageFuse >= 0.15 ? 2 : 1;
      this.career.recordRoute(this.arenaIndex, medal);
      if (this.arenaIndex === arenas.length - 1) { this.finish('victory'); return; }
      this.arenaIndex += 1;
      this.startArena();
      if (this.arenaIndex === 4) {
        this.pause();
        void this.sdk.requestAd('midgame').finally(() => {
          if (this.state === 'paused') this.resume();
        });
      }
      return;
    }
    this.fuse = this.fuseMax;
    this.warningAt = Math.min(5, this.fuseMax * 0.4);
    this.onChange();
  }

  private explode() {
    if (this.state !== 'playing') return;
    this.blastPosition = { ...this.courier.position };
    this.blastRadius = 0;
    this.blastTimer = 0.42;
    const bankScale = Math.min(70, this.bankCount * 10);
    this.shakePower = 5 + bankScale;
    this.shake = { x: this.courier.position.x < WORLD.width / 2 ? 1 : -1, y: this.courier.position.y < WORLD.height / 2 ? 0.55 : -0.55 };
    this.audio.blast();
    this.finish('gameover');
  }

  private finish(state: 'gameover' | 'victory') {
    this.best = Math.max(this.best, this.score);
    GameSdk.write(BEST_KEY, this.best);
    this.sdk.gameplayStop();
    this.setState(state);
  }

  private setState(state: GameState) {
    const previous = this.state;
    if (!ALLOWED_TRANSITIONS[previous].includes(state)) {
      console.warn(`[Ricochet Rush] rejected state transition: ${previous} -> ${state}`);
      return;
    }
    if (previous === state) return;
    this.state = state;
    console.info(`[Ricochet Rush] ${previous} -> ${state}`);
    if (state === 'paused' || state === 'title') this.sdk.gameplayStop();
    this.onChange();
  }

  private updateEffects(dt: number) {
    for (const particle of this.particles) {
      particle.x += particle.velocity.x * dt;
      particle.y += particle.velocity.y * dt;
      particle.life -= dt;
    }
    this.particles = this.particles.filter((particle) => particle.life > 0);
    for (const popup of this.popups) { popup.y -= 25 * dt; popup.life -= dt; }
    this.popups = this.popups.filter((popup) => popup.life > 0);
    if (this.blastTimer > 0) {
      this.blastTimer -= dt;
      this.blastRadius = Math.min(145, this.blastRadius + 600 * dt);
    }
    if (this.shakePower > 0) {
      this.shakePower = Math.max(0, this.shakePower - 38 * dt);
      const direction = normalize(this.shake);
      const pulse = (Math.sin(this.frame * 1.7) + Math.cos(this.frame * 0.73)) * 0.42;
      this.shake = { x: direction.x * this.shakePower * pulse, y: direction.y * this.shakePower * pulse };
    } else this.shake = { x: 0, y: 0 };
  }

  private addPopup(position: Point, text: string) {
    this.popups.push({ x: position.x, y: position.y - 28, text, life: 1.1 });
  }

  private addSparks(position: Point, color: string, normal: Point) {
    for (let index = 0; index < 8; index += 1) {
      const spread = (Math.random() - 0.5) * 2.4;
      const angle = Math.atan2(normal.y, normal.x) + spread;
      const speed = 70 + Math.random() * 180;
      this.particles.push({ x: position.x, y: position.y, velocity: { x: Math.cos(angle) * speed, y: Math.sin(angle) * speed }, life: 0.25 + Math.random() * 0.25, maxLife: 0.5, color, size: 2 + Math.random() * 2 });
    }
  }
}