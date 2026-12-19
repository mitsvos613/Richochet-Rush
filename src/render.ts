import { WORLD, type Arena, type Courier, type Particle, type Point, type Popup, type Surface } from './model';
import { normalize, predictPath } from './physics';

const colors: Record<Surface, string> = { standard: '#fff0c2', boost: '#39d6b1', hazard: '#f45b35' };

export class Renderer {
  private context: CanvasRenderingContext2D;
  private texture: CanvasPattern | null = null;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private time = 0;

  constructor(private canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Canvas 2D context is unavailable');
    this.context = context;
    this.texture = this.createTexture(context);
    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas);
  }

  private createTexture(context: CanvasRenderingContext2D) {
    const tile = document.createElement('canvas');
    tile.width = 192;
    tile.height = 192;
    const texture = tile.getContext('2d');
    if (!texture) return null;
    let seed = 92417;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let index = 0; index < 460; index += 1) {
      const x = random() * tile.width;
      const y = random() * tile.height;
      const length = 1 + random() * 5;
      texture.strokeStyle = random() > 0.5 ? 'rgba(24,30,26,.22)' : 'rgba(244,232,199,.19)';
      texture.lineWidth = random() > 0.85 ? 1.4 : 0.7;
      texture.beginPath();
      texture.moveTo(x, y);
      texture.lineTo(x + length, y + (random() - 0.5) * 1.5);
      texture.stroke();
    }
    return context.createPattern(tile, 'repeat');
  }

  private resize() {
    const bounds = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.width = Math.max(1, Math.round(bounds.width * this.dpr));
    this.height = Math.max(1, Math.round(bounds.height * this.dpr));
    if (this.canvas.width !== this.width) this.canvas.width = this.width;
    if (this.canvas.height !== this.height) this.canvas.height = this.height;
  }

  screenToWorld(clientX: number, clientY: number): Point {
    const bounds = this.canvas.getBoundingClientRect();
    const scale = Math.min(bounds.width / WORLD.width, bounds.height / WORLD.height);
    const offsetX = (bounds.width - WORLD.width * scale) / 2;
    const offsetY = (bounds.height - WORLD.height * scale) / 2;
    return {
      x: (clientX - bounds.left - offsetX) / scale,
      y: (clientY - bounds.top - offsetY) / scale,
    };
  }

  draw(options: {
    arena: Arena; arenaIndex: number; courier: Courier; aiming: boolean; aim: Point; fuse: number; fuseMax: number;
    combo: number; bankCount: number; particles: Particle[]; popups: Popup[]; state: string;
    shake: Point; blastRadius: number; blastPosition: Point;
  }) {
    const { context: ctx } = this;
    const scale = Math.min(this.width / WORLD.width, this.height / WORLD.height);
    const offsetX = (this.width - WORLD.width * scale) / 2;
    const offsetY = (this.height - WORLD.height * scale) / 2;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#625b4b';
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
    this.time += 1 / 60;
    ctx.save();
    ctx.translate(options.shake.x, options.shake.y);
    this.drawFloor(ctx);
    this.drawArena(ctx, options.arena);
    this.drawDrop(ctx, options.arena.drops[Math.min(options.arenaIndex, options.arena.drops.length - 1)], options.state === 'victory', options.fuse / options.fuseMax);
    if (options.aiming && !options.courier.launched) this.drawAim(ctx, options);
    this.drawTrail(ctx, options.particles);
    if (options.blastRadius > 0) this.drawBlast(ctx, options.blastPosition, options.blastRadius);
    this.drawCourier(ctx, options.courier, options.fuse, options.fuseMax);
    this.drawPopups(ctx, options.popups);
    ctx.restore();
  }

  private drawFloor(ctx: CanvasRenderingContext2D) {
    const floor = ctx.createLinearGradient(0, 0, WORLD.width, WORLD.height);
    floor.addColorStop(0, '#726b58');
    floor.addColorStop(0.52, '#625e50');
    floor.addColorStop(1, '#514f45');
    ctx.fillStyle = floor;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
    if (this.texture) {
      ctx.save();
      ctx.globalAlpha = 0.72;
      ctx.fillStyle = this.texture;
      ctx.fillRect(0, 0, WORLD.width, WORLD.height);
      ctx.restore();
    }
    ctx.strokeStyle = 'rgba(244, 232, 199, .16)';
    ctx.lineWidth = 1;
    ctx.setLineDash([12, 14]);
    ctx.beginPath(); ctx.moveTo(500, 70); ctx.lineTo(500, WORLD.height - 45); ctx.stroke();
    ctx.setLineDash([]);

    ctx.save();
    ctx.strokeStyle = 'rgba(239, 218, 164, .44)';
    ctx.lineWidth = 3;
    this.drawChevron(ctx, 75, 120, 1);
    this.drawChevron(ctx, 75, 580, 1);
    this.drawChevron(ctx, 925, 120, -1);
    this.drawChevron(ctx, 925, 580, -1);
    ctx.restore();

    ctx.strokeStyle = 'rgba(24, 30, 26, .72)';
    ctx.lineWidth = 9;
    ctx.strokeRect(15, 15, WORLD.width - 30, WORLD.height - 30);
    ctx.strokeStyle = 'rgba(244, 232, 199, .66)';
    ctx.lineWidth = 2;
    ctx.strokeRect(19, 19, WORLD.width - 38, WORLD.height - 38);
    this.drawCornerBrackets(ctx);
  }

  private drawChevron(ctx: CanvasRenderingContext2D, x: number, y: number, direction: number) {
    for (let index = 0; index < 3; index += 1) {
      const offset = index * 13;
      ctx.beginPath();
      ctx.moveTo(x + offset * direction - 7 * direction, y - 7);
      ctx.lineTo(x + offset * direction, y);
      ctx.lineTo(x + offset * direction - 7 * direction, y + 7);
      ctx.stroke();
    }
  }

  private drawCornerBrackets(ctx: CanvasRenderingContext2D) {
    const corners = [
      { x: 25, y: 25, sx: 1, sy: 1 },
      { x: WORLD.width - 25, y: 25, sx: -1, sy: 1 },
      { x: 25, y: WORLD.height - 25, sx: 1, sy: -1 },
      { x: WORLD.width - 25, y: WORLD.height - 25, sx: -1, sy: -1 },
    ];
    for (const corner of corners) {
      ctx.strokeStyle = 'rgba(25, 30, 26, .9)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(corner.x, corner.y + corner.sy * 45);
      ctx.lineTo(corner.x, corner.y);
      ctx.lineTo(corner.x + corner.sx * 45, corner.y);
      ctx.stroke();
      ctx.strokeStyle = '#e4cf9e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(corner.x + corner.sx * 5, corner.y + corner.sy * 36);
      ctx.lineTo(corner.x + corner.sx * 5, corner.y + corner.sy * 5);
      ctx.lineTo(corner.x + corner.sx * 36, corner.y + corner.sy * 5);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(31, 34, 29, .55)';
      ctx.lineWidth = 1;
      for (let mark = 0; mark < 4; mark += 1) {
        ctx.beginPath();
        ctx.moveTo(corner.x + corner.sx * (11 + mark * 7), corner.y + corner.sy * 13);
        ctx.lineTo(corner.x + corner.sx * (14 + mark * 7), corner.y + corner.sy * 20);
        ctx.stroke();
      }
    }
  }

  private drawArena(ctx: CanvasRenderingContext2D, arena: Arena) {
    for (const wall of arena.walls) {
      const color = colors[wall.surface];
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(0, 0, 0, .35)';
      ctx.lineWidth = wall.thickness + 9;
      ctx.beginPath(); ctx.moveTo(wall.a.x, wall.a.y + 5); ctx.lineTo(wall.b.x, wall.b.y + 5); ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = wall.thickness;
      ctx.beginPath(); ctx.moveTo(wall.a.x, wall.a.y); ctx.lineTo(wall.b.x, wall.b.y); ctx.stroke();
      ctx.globalAlpha = 0.34;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(wall.a.x, wall.a.y - wall.thickness * 0.25); ctx.lineTo(wall.b.x, wall.b.y - wall.thickness * 0.25); ctx.stroke();
      ctx.globalAlpha = 1;
      const dx = wall.b.x - wall.a.x;
      const dy = wall.b.y - wall.a.y;
      const length = Math.hypot(dx, dy) || 1;
      const normal = { x: -dy / length, y: dx / length };
      ctx.fillStyle = '#202722';
      for (const endpoint of [wall.a, wall.b]) {
        ctx.beginPath(); ctx.arc(endpoint.x, endpoint.y, wall.thickness * 0.38, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#e5d7b4';
        ctx.beginPath(); ctx.arc(endpoint.x, endpoint.y, 1.8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#202722';
      }
      {
        const stripeColor = wall.surface === 'boost' ? '#145d4b' : wall.surface === 'hazard' ? '#6b261c' : '#625a43';
        const stripeGap = wall.surface === 'standard' ? 30 : 18;
        ctx.strokeStyle = stripeColor;
        ctx.lineWidth = wall.surface === 'standard' ? 2 : 3;
        for (let distance = 10; distance < length - 8; distance += stripeGap) {
          const x = wall.a.x + dx / length * distance;
          const y = wall.a.y + dy / length * distance;
          ctx.beginPath();
          ctx.moveTo(x - normal.x * wall.thickness * 0.38, y - normal.y * wall.thickness * 0.38);
          ctx.lineTo(x + normal.x * wall.thickness * 0.38, y + normal.y * wall.thickness * 0.38);
          ctx.stroke();
        }
        if (length > 72) {
          ctx.save();
          ctx.translate((wall.a.x + wall.b.x) / 2, (wall.a.y + wall.b.y) / 2);
          ctx.rotate(Math.atan2(dy, dx));
          ctx.fillStyle = stripeColor;
          ctx.font = 'bold 8px monospace';
          ctx.textAlign = 'center';
          const label = wall.surface === 'boost' ? 'BOOST' : wall.surface === 'hazard' ? 'HAZARD' : 'STANDARD';
          ctx.fillText(label, 0, -wall.thickness * 0.78);
          ctx.restore();
        }
      }
    }
  }

  private drawDrop(ctx: CanvasRenderingContext2D, drop: Arena['drops'][number], delivered: boolean, fuseRatio: number) {
    const pulse = 1 + Math.sin(this.time * 4) * 0.035;
    ctx.save(); ctx.translate(drop.x, drop.y); ctx.scale(pulse, pulse);
    ctx.fillStyle = 'rgba(20, 32, 27, .42)';
    ctx.beginPath(); ctx.arc(0, 0, drop.radius + 9, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(57, 214, 177, .32)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, drop.radius + 14 + Math.sin(this.time * 2.3) * 3, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = delivered ? 'rgba(57, 214, 177, .12)' : 'rgba(57, 214, 177, .2)';
    ctx.beginPath(); ctx.arc(0, 0, drop.radius, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = delivered ? '#28836f' : '#39d6b1'; ctx.lineWidth = 3;
    ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.arc(0, 0, drop.radius, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    const ticks = 32;
    for (let index = 0; index < ticks; index += 1) {
      const angle = -Math.PI / 2 + index / ticks * Math.PI * 2;
      const inner = drop.radius + 7;
      const outer = inner + (index % 4 === 0 ? 8 : 4);
      ctx.strokeStyle = index / ticks <= fuseRatio ? '#f3e2bd' : 'rgba(243,226,189,.22)';
      ctx.lineWidth = index % 4 === 0 ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
      ctx.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
      ctx.stroke();
    }
    ctx.fillStyle = '#fff1d2'; ctx.font = 'bold 12px monospace'; ctx.textAlign = 'center';
    ctx.fillText(delivered ? 'CLEARED' : 'DROP', 0, 4);
    ctx.fillStyle = '#39d6b1'; ctx.font = 'bold 10px monospace'; ctx.fillText(drop.label, 0, drop.radius + 27);
    ctx.restore();
  }

  private drawAim(ctx: CanvasRenderingContext2D, options: { arena: Arena; courier: Courier; aim: Point; bankCount: number }) {
    const direction = normalize(options.aim);
    const path = predictPath(options.courier.position, direction, 520, options.arena.walls, 2.6);
    ctx.save();
    ctx.strokeStyle = 'rgba(18, 27, 24, .72)'; ctx.lineWidth = 6; ctx.setLineDash([]);
    ctx.beginPath(); path.points.forEach((point, index) => index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y)); ctx.stroke();
    ctx.strokeStyle = '#f7e9c7'; ctx.lineWidth = 2.5; ctx.setLineDash([8, 7]);
    ctx.beginPath(); path.points.forEach((point, index) => index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y)); ctx.stroke(); ctx.setLineDash([]);
    for (const bounce of path.bounces) {
      ctx.fillStyle = '#f2a94c'; ctx.beginPath(); ctx.arc(bounce.x, bounce.y, 5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#202821'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    const endpoint = path.points[path.points.length - 1];
    ctx.strokeStyle = '#fff1d2'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(endpoint.x, endpoint.y, 6, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#36e2bb'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(options.courier.position.x, options.courier.position.y); ctx.lineTo(options.courier.position.x + direction.x * 36, options.courier.position.y + direction.y * 36); ctx.stroke();
    ctx.fillStyle = '#fff1d2'; ctx.font = 'bold 12px monospace'; ctx.textAlign = 'left';
    ctx.fillText(`PREDICTED BANKS ${Math.max(options.bankCount, path.banks)}`, options.courier.position.x + 24, options.courier.position.y - 24);
    ctx.restore();
  }

  private drawCourier(ctx: CanvasRenderingContext2D, courier: Courier, fuse: number, fuseMax: number) {
    const position = courier.position;
    const speed = Math.hypot(courier.velocity.x, courier.velocity.y);
    const squash = courier.launched ? Math.min(speed / 900, 0.16) : 0;
    const angle = courier.launched ? Math.atan2(courier.velocity.y, courier.velocity.x) : 0;
    const pulse = fuse < 4 ? 1 + Math.sin(this.time * 12) * 0.07 : 1;
    const fuseRatio = Math.max(0, Math.min(1, fuse / fuseMax));
    ctx.strokeStyle = 'rgba(20, 27, 23, .86)';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(position.x, position.y, 23, -Math.PI / 2, Math.PI * 1.5); ctx.stroke();
    ctx.strokeStyle = fuse < 5 ? '#ff5938' : '#36e2bb';
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(position.x, position.y, 23, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * fuseRatio); ctx.stroke();
    ctx.fillStyle = '#18221d';
    ctx.beginPath(); ctx.roundRect(position.x - 19, position.y + 24, 38, 12, 3); ctx.fill();
    ctx.fillStyle = fuse < 5 ? '#ff8060' : '#fff0cc';
    ctx.font = 'bold 8px monospace'; ctx.textAlign = 'center';
    ctx.fillText(`${Math.max(0, fuse).toFixed(1)}s`, position.x, position.y + 33);
    ctx.save(); ctx.translate(position.x, position.y); ctx.rotate(angle); ctx.scale((1 + squash) * pulse, (1 - squash * 0.6) * pulse);
    ctx.fillStyle = 'rgba(0,0,0,.48)'; ctx.beginPath(); ctx.ellipse(-1, 8, 19, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#202821';
    for (const x of [-10, 8]) {
      ctx.beginPath(); ctx.roundRect(x, -13, 7, 26, 3); ctx.fill();
      ctx.fillStyle = '#d8c9a7';
      ctx.beginPath(); ctx.arc(x + 3.5, -8, 1.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x + 3.5, 8, 1.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#202821';
    }
    if (courier.launched) {
      ctx.fillStyle = `rgba(255, 172, 78, ${0.55 + Math.sin(this.time * 24) * 0.2})`;
      ctx.beginPath(); ctx.moveTo(-14, -5); ctx.lineTo(-23 - Math.random() * 3, 0); ctx.lineTo(-14, 5); ctx.fill();
    }
    ctx.fillStyle = '#fff1d2';
    ctx.strokeStyle = '#17221d'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(-14, -10, 28, 20, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#39d6b1'; ctx.beginPath(); ctx.roundRect(-4, -7, 13, 14, 3); ctx.fill();
    ctx.fillStyle = '#f1a94d'; ctx.beginPath(); ctx.roundRect(-12, -6, 8, 12, 2); ctx.fill();
    ctx.fillStyle = '#17221d'; ctx.beginPath(); ctx.moveTo(14, -6); ctx.lineTo(21, 0); ctx.lineTo(14, 6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(7, -2, 1.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  private drawTrail(ctx: CanvasRenderingContext2D, particles: Particle[]) {
    for (const particle of particles) {
      const alpha = Math.max(0, particle.life / particle.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = particle.color;
      ctx.beginPath(); ctx.arc(particle.x, particle.y, particle.size * (0.45 + alpha * 0.55), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private drawBlast(ctx: CanvasRenderingContext2D, position: Point, radius: number) {
    ctx.fillStyle = `rgba(244, 91, 53, ${Math.min(0.26, radius / 520)})`;
    ctx.beginPath(); ctx.arc(position.x, position.y, radius, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255, 214, 151, .92)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(position.x, position.y, radius, 0, Math.PI * 2); ctx.stroke();
  }

  private drawPopups(ctx: CanvasRenderingContext2D, popups: Popup[]) {
    ctx.textAlign = 'center'; ctx.font = 'bold 18px monospace';
    for (const popup of popups) {
      ctx.globalAlpha = Math.min(1, popup.life * 1.5); ctx.fillStyle = '#77f0c4'; ctx.fillText(popup.text, popup.x, popup.y);
    }
    ctx.globalAlpha = 1;
  }
}