import { AudioEngine } from './audio';
import { Career, UPGRADE_DEFS, type UpgradeId } from './career';
import { arenas } from './arenas';
import { Game } from './game';
import { Renderer } from './render';
import { GameSdk } from './sdk';
import './style.css';

const byId = <T extends HTMLElement>(id: string) => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing game element: ${id}`);
  return element as T;
};

const canvas = byId<HTMLCanvasElement>('game-canvas');
const gameFrame = byId<HTMLDivElement>('game-frame');
const overlay = byId<HTMLDivElement>('game-overlay');
const overlayTitle = byId<HTMLHeadingElement>('overlay-title');
const overlayKicker = byId<HTMLSpanElement>('overlay-kicker');
const overlayCopy = byId<HTMLParagraphElement>('overlay-copy');
const overlayButton = byId<HTMLButtonElement>('overlay-button');
const rewardedButton = byId<HTMLButtonElement>('rewarded-button');
const overlayHint = byId<HTMLDivElement>('overlay-hint');
const muteButton = byId<HTMLButtonElement>('mute-button');
const garageButton = byId<HTMLButtonElement>('garage-button');
const garageOverlay = byId<HTMLDivElement>('garage-overlay');
const garageUpgrades = byId<HTMLDivElement>('garage-upgrades');
const routeMedals = byId<HTMLDivElement>('route-medals');
const overclockToggle = byId<HTMLButtonElement>('overclock-toggle');
let garageOpen = false;
let resumeAfterGarage = false;
const audio = new AudioEngine();
const sdk = new GameSdk(audio);
const renderer = new Renderer(canvas);
const career = new Career();
let game: Game;

function padded(value: number) { return String(value).padStart(5, '0'); }

function syncUi() {
  const arena = game.arena;
  byId('arena-name').textContent = `${String(game.arenaIndex + 1).padStart(2, '0')} / ${arena.name.toUpperCase()}`;
  byId('fuse-value').innerHTML = `${Math.max(0, game.fuse).toFixed(1)}<span>s</span>`;
  byId('multiplier-value').textContent = `x${1 + game.bankCount}`;
  byId('deliveries-value').textContent = `${game.dropIndex} / ${arena.drops.length}`;
  byId('score-value').textContent = padded(game.score);
  byId('best-value').textContent = padded(game.best);
  byId('cash-value').textContent = String(game.career.cash);
  const fuse = byId('fuse-value');
  fuse.classList.toggle('is-urgent', game.fuse < 5);
  const stateCopy = {
    boot: { kicker: 'RICOCHET RUSH', title: 'STAND BY', copy: 'Loading the route.', button: 'READY', hint: '' },
    title: { kicker: 'COURIER / ROUTE 01', title: 'BANK IT.<br /><em>BEAT THE FUSE.</em>', copy: 'One shot. One drop. No brakes.', button: 'RUN IT', hint: 'DRAG + RELEASE  /  WASD + SPACE' },
    playing: { kicker: '', title: '', copy: '', button: '', hint: '' },
    paused: { kicker: 'ROUTE HELD', title: 'HOLD<br /><em>UP.</em>', copy: 'Fuse paused. Your parcel is safe.', button: 'BACK IN', hint: 'ESC TO RESUME' },
    gameover: { kicker: 'PARCEL LOST', title: 'FUSE<br /><em>BUSTED.</em>', copy: `Run it back. ${arena.name} is still open.`, button: 'RUN IT BACK', hint: `SCORE ${padded(game.score)}  /  BEST ${padded(game.best)}` },
    victory: { kicker: 'ALL 8 ROUTES CLEARED', title: 'JOB<br /><em>DONE.</em>', copy: 'Clock back in. Beat your best.', button: 'RUN AGAIN', hint: `SCORE ${padded(game.score)}  /  BEST ${padded(game.best)}` },
  };
  const copy = stateCopy[game.state];
  overlayKicker.textContent = copy.kicker;
  overlayTitle.innerHTML = copy.title;
  overlayCopy.textContent = copy.copy;
  overlayButton.innerHTML = `<span>${copy.button}</span><span aria-hidden="true">↗</span>`;
  overlayHint.innerHTML = copy.hint;
  overlay.classList.toggle('is-hidden', game.state === 'playing' || garageOpen);
  overlay.classList.toggle('is-paused', game.state === 'paused');
  overlayButton.disabled = game.state === 'boot';
  rewardedButton.hidden = game.state !== 'paused';
  garageOverlay.classList.toggle('is-hidden', !garageOpen);
  garageButton.setAttribute('aria-expanded', String(garageOpen));
  overclockToggle.setAttribute('aria-pressed', String(game.career.overclock));
  overclockToggle.textContent = game.career.overclock ? 'ON' : 'OFF';
  muteButton.classList.toggle('is-muted', audio.isMuted());
  muteButton.setAttribute('aria-label', audio.isMuted() ? 'Turn audio on' : 'Mute audio');
  muteButton.title = audio.isMuted() ? 'Turn audio on (M)' : 'Mute audio (M)';
}

game = new Game(renderer, audio, sdk, career, syncUi);
game.showTitle();

overlayButton.addEventListener('click', () => game.handleAction('primary'));
function renderGarage() {
  garageUpgrades.replaceChildren();
  for (const [id, upgrade] of Object.entries(UPGRADE_DEFS) as [UpgradeId, (typeof UPGRADE_DEFS)[UpgradeId]][]) {
    const level = game.career.level(id);
    const cost = upgrade.costs[level];
    const card = document.createElement('article');
    card.className = 'upgrade-card';
    const title = document.createElement('h3');
    title.textContent = upgrade.name;
    const description = document.createElement('p');
    description.textContent = upgrade.description;
    const meter = document.createElement('div');
    meter.className = 'upgrade-level';
    meter.setAttribute('aria-label', `Level ${level} of 3`);
    meter.textContent = `${'■'.repeat(level)}${'□'.repeat(3 - level)}`;
    const buy = document.createElement('button');
    buy.type = 'button';
    buy.className = 'upgrade-buy';
    buy.textContent = cost === undefined ? 'MAXED' : `FIT  ·  $${cost}`;
    buy.disabled = cost === undefined || game.career.cash < cost;
    buy.addEventListener('click', () => {
      if (game.career.purchase(id)) {
        renderGarage();
        syncUi();
      }
    });
    card.append(title, description, meter, buy);
    garageUpgrades.append(card);
  }
  routeMedals.replaceChildren();
  const medalValues = game.career.medals;
  arenas.forEach((arena, index) => {
    const route = document.createElement('div');
    route.className = 'route-medal';
    const label = document.createElement('span');
    label.textContent = `${String(index + 1).padStart(2, '0')}  ${arena.name}`;
    const icons = document.createElement('strong');
    icons.textContent = `${'★'.repeat(medalValues[index])}${'☆'.repeat(3 - medalValues[index])}`;
    icons.setAttribute('aria-label', `${medalValues[index]} of 3 par medals`);
    route.append(label, icons);
    routeMedals.append(route);
  });
  overclockToggle.setAttribute('aria-pressed', String(game.career.overclock));
  overclockToggle.textContent = game.career.overclock ? 'ON' : 'OFF';
}

function openGarage() {
  if (garageOpen) return;
  resumeAfterGarage = game.state === 'playing';
  if (resumeAfterGarage) game.pause();
  garageOpen = true;
  renderGarage();
  syncUi();
  byId<HTMLButtonElement>('garage-close').focus();
}

function closeGarage() {
  if (!garageOpen) return;
  garageOpen = false;
  if (resumeAfterGarage && game.state === 'paused') game.resume();
  resumeAfterGarage = false;
  syncUi();
  garageButton.focus();
}

garageButton.addEventListener('click', openGarage);
byId<HTMLButtonElement>('garage-close').addEventListener('click', closeGarage);
garageOverlay.addEventListener('click', (event) => {
  if (event.target === garageOverlay) closeGarage();
});
overclockToggle.addEventListener('click', () => {
  game.career.setOverclock(!game.career.overclock);
  renderGarage();
  syncUi();
});
rewardedButton.addEventListener('click', async () => {
  rewardedButton.disabled = true;
  rewardedButton.textContent = 'WAITING FOR VIDEO...';
  const watched = await sdk.requestAd('rewarded');
  if (watched) game.addBonusFuse(5);
  rewardedButton.disabled = false;
  rewardedButton.textContent = 'WATCH FOR +5s FUSE';
  if (game.state === 'paused') game.handleAction('primary');
});
byId('restart-button').addEventListener('click', () => {
  if (garageOpen) { garageOpen = false; resumeAfterGarage = false; }
  game.handleAction('restart');
});
muteButton.addEventListener('click', () => {
  audio.setMuted(!audio.isMuted());
  GameSdk.write('ricochet-rush-muted', audio.isMuted() ? '1' : '0');
  syncUi();
});

const savedMute = (() => { try { return localStorage.getItem('ricochet-rush-muted') === '1'; } catch { return false; } })();
audio.setMuted(savedMute);
syncUi();

let pointerDown = false;
function pointerAim(event: PointerEvent, active: boolean) {
  const point = renderer.screenToWorld(event.clientX, event.clientY);
  game.setAim({ x: point.x - game.courier.position.x, y: point.y - game.courier.position.y }, active);
}
gameFrame.addEventListener('pointerdown', (event) => {
  if (game.state !== 'playing' || game.courier.launched) return;
  pointerDown = true;
  gameFrame.setPointerCapture(event.pointerId);
  pointerAim(event, true);
});
gameFrame.addEventListener('pointermove', (event) => { if (pointerDown) pointerAim(event, true); });
gameFrame.addEventListener('pointerup', (event) => {
  if (!pointerDown) return;
  pointerAim(event, false);
  pointerDown = false;
  game.launch();
});
gameFrame.addEventListener('pointercancel', () => { pointerDown = false; game.aiming = false; });

const heldKeys = new Set<string>();
const keyDirections: Record<string, { x: number; y: number }> = {
  w: { x: 0, y: -1 }, ArrowUp: { x: 0, y: -1 }, s: { x: 0, y: 1 }, ArrowDown: { x: 0, y: 1 },
  a: { x: -1, y: 0 }, ArrowLeft: { x: -1, y: 0 }, d: { x: 1, y: 0 }, ArrowRight: { x: 1, y: 0 },
};
function updateKeyAim() {
  const direction = { x: 0, y: 0 };
  for (const key of heldKeys) {
    const vector = keyDirections[key];
    if (vector) { direction.x += vector.x; direction.y += vector.y; }
  }
  if (Math.hypot(direction.x, direction.y) > 0) game.setAim(direction, true);
  else game.aiming = false;
}
window.addEventListener('keydown', (event) => {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if ([' ', 'Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key)) event.preventDefault();
  if (event.repeat && [' ', 'Enter', 'Escape', 'r'].includes(key)) return;
  if (key === 'Escape') {
    if (garageOpen) closeGarage();
    else game.handleAction('escape');
    return;
  }
  if (key === 'r') {
    if (garageOpen) {
      garageOpen = false;
      resumeAfterGarage = false;
      syncUi();
    }
    game.handleAction('restart');
    return;
  }
  if (key === 'm') {
    audio.setMuted(!audio.isMuted());
    GameSdk.write('ricochet-rush-muted', audio.isMuted() ? '1' : '0');
    syncUi();
    return;
  }
  if (key === 'Enter' || key === ' ') {
    game.handleAction(game.state === 'playing' ? 'launch' : 'primary');
    return;
  }
  heldKeys.add(key);
  updateKeyAim();
});
window.addEventListener('keyup', (event) => {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  heldKeys.delete(key);
  updateKeyAim();
});
window.addEventListener('blur', () => { heldKeys.clear(); pointerDown = false; if (game.state === 'playing') game.pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && game.state === 'playing') game.pause(); });

let last = performance.now();
let accumulator = 0;
const fixedStep = 1 / 120;
function frame(now: number) {
  const elapsed = Math.min((now - last) / 1000, 0.05);
  last = now;
  accumulator += elapsed;
  while (accumulator >= fixedStep) {
    game.update(fixedStep);
    accumulator -= fixedStep;
  }
  game.draw();
  if (Math.floor(now / 100) !== Math.floor((now - elapsed * 1000) / 100)) syncUi();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

sdk.load().finally(() => {
  sdk.loadingStart();
  sdk.loadingStop();
  if (game.state === 'boot') game.showTitle();
});