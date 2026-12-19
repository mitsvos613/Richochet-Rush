import { WORLD, type Courier, type Point, type Surface, type Wall } from './model';

export interface Collision {
  surface: Surface;
  normal: Point;
  wall: Wall | null;
}

const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y;

function hitWall(position: Point, radius: number, wall: Wall): Point | null {
  const segment = { x: wall.b.x - wall.a.x, y: wall.b.y - wall.a.y };
  const lengthSquared = dot(segment, segment);
  const projection = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, dot({ x: position.x - wall.a.x, y: position.y - wall.a.y }, segment) / lengthSquared));
  const closest = { x: wall.a.x + segment.x * projection, y: wall.a.y + segment.y * projection };
  const difference = { x: position.x - closest.x, y: position.y - closest.y };
  const distance = Math.hypot(difference.x, difference.y);
  const minimum = radius + wall.thickness / 2;
  if (distance >= minimum) return null;
  if (distance > 0.0001) return { x: difference.x / distance, y: difference.y / distance };
  const length = Math.hypot(segment.x, segment.y) || 1;
  return { x: -segment.y / length, y: segment.x / length };
}

export function stepCourier(courier: Courier, walls: Wall[], dt: number): Collision[] {
  const collisions: Collision[] = [];
  courier.position.x += courier.velocity.x * dt;
  courier.position.y += courier.velocity.y * dt;

  if (courier.position.x < courier.radius) {
    courier.position.x = courier.radius;
    courier.velocity.x = Math.abs(courier.velocity.x);
    collisions.push({ surface: 'standard', normal: { x: 1, y: 0 }, wall: null });
  } else if (courier.position.x > WORLD.width - courier.radius) {
    courier.position.x = WORLD.width - courier.radius;
    courier.velocity.x = -Math.abs(courier.velocity.x);
    collisions.push({ surface: 'standard', normal: { x: -1, y: 0 }, wall: null });
  }
  if (courier.position.y < courier.radius) {
    courier.position.y = courier.radius;
    courier.velocity.y = Math.abs(courier.velocity.y);
    collisions.push({ surface: 'standard', normal: { x: 0, y: 1 }, wall: null });
  } else if (courier.position.y > WORLD.height - courier.radius) {
    courier.position.y = WORLD.height - courier.radius;
    courier.velocity.y = -Math.abs(courier.velocity.y);
    collisions.push({ surface: 'standard', normal: { x: 0, y: -1 }, wall: null });
  }

  for (const wall of walls) {
    const normal = hitWall(courier.position, courier.radius, wall);
    if (!normal || dot(courier.velocity, normal) >= 0) continue;
    const speedAlongNormal = dot(courier.velocity, normal);
    courier.velocity.x -= 2 * speedAlongNormal * normal.x;
    courier.velocity.y -= 2 * speedAlongNormal * normal.y;
    const clearance = courier.radius + wall.thickness / 2 + 0.75;
    courier.position.x += normal.x * clearance;
    courier.position.y += normal.y * clearance;
    collisions.push({ surface: wall.surface, normal, wall });
    if (wall.surface === 'boost') {
      courier.velocity.x *= 1.16;
      courier.velocity.y *= 1.16;
      const speed = Math.hypot(courier.velocity.x, courier.velocity.y);
      if (speed > 820) {
        courier.velocity.x = courier.velocity.x / speed * 820;
        courier.velocity.y = courier.velocity.y / speed * 820;
      }
    }
  }
  return collisions;
}

export function predictPath(start: Point, direction: Point, speed: number, walls: Wall[], seconds = 3.2) {
  const courier: Courier = {
    position: { ...start },
    velocity: { x: direction.x * speed, y: direction.y * speed },
    radius: 11,
    launched: true,
  };
  const points: Point[] = [{ ...start }];
  const bounces: Point[] = [];
  let banks = 0;
  const step = 1 / 120;
  const count = Math.floor(seconds / step);
  for (let index = 0; index < count; index += 1) {
    const collisions = stepCourier(courier, walls, step);
    for (const collision of collisions) {
      if (collision.surface === 'standard' || collision.surface === 'boost') {
        banks += 1;
        bounces.push({ ...courier.position });
      }
    }
    if (index % 3 === 0) points.push({ ...courier.position });
  }
  return { points, banks, bounces };
}

export function normalize(vector: Point): Point {
  const length = Math.hypot(vector.x, vector.y) || 1;
  return { x: vector.x / length, y: vector.y / length };
}