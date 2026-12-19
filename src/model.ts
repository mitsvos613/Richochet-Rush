export type GameState = 'boot' | 'title' | 'playing' | 'paused' | 'gameover' | 'victory';
export type Surface = 'standard' | 'boost' | 'hazard';

export interface Point {
  x: number;
  y: number;
}

export interface Wall {
  a: Point;
  b: Point;
  thickness: number;
  surface: Surface;
}

export interface Drop {
  x: number;
  y: number;
  radius: number;
  label: string;
}

export interface Arena {
  name: string;
  subtitle: string;
  start: Point;
  walls: Wall[];
  drops: Drop[];
  fuseSeconds: number;
}

export interface Courier {
  position: Point;
  velocity: Point;
  radius: number;
  launched: boolean;
}

export interface Particle extends Point {
  velocity: Point;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export interface Popup extends Point {
  text: string;
  life: number;
}

export const WORLD = { width: 1000, height: 700 } as const;