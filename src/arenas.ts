import type { Arena, Point, Wall } from './model';

const rail = (x1: number, y1: number, x2: number, y2: number, surface: Wall['surface'] = 'standard', thickness = 14): Wall => ({
  a: { x: x1, y: y1 }, b: { x: x2, y: y2 }, thickness, surface,
});
const drop = (x: number, y: number, label: string) => ({ x, y, radius: 34, label });
const start: Point = { x: 135, y: 350 };

export const arenas: Arena[] = [
  {
    name: 'The First Bank', subtitle: 'One clean reflection. A delivery with room to breathe.', start,
    fuseSeconds: 16,
    walls: [rail(635, 225, 635, 475)],
    drops: [drop(835, 350, 'NORTH DOCK'), drop(160, 155, 'SIDE STREET')],
  },
  {
    name: 'Split Decision', subtitle: 'Read the opening. The upper lane is the longer bank.', start,
    fuseSeconds: 15,
    walls: [rail(410, 0, 410, 255), rail(410, 425, 410, 700), rail(690, 250, 690, 700)],
    drops: [drop(835, 145, 'UPPER BAY'), drop(830, 565, 'LOWER BAY')],
  },
  {
    name: 'Green Line', subtitle: 'The green rail carries speed. Keep that chain alive.', start,
    fuseSeconds: 15,
    walls: [rail(365, 180, 635, 180), rail(635, 180, 635, 460, 'boost', 18), rail(365, 460, 635, 460)],
    drops: [drop(830, 350, 'EXPRESS BAY'), drop(170, 560, 'RETURN SLOT')],
  },
  {
    name: 'Hot Corner', subtitle: 'A shallow hit on red cargo rails can end the run.', start,
    fuseSeconds: 14,
    walls: [rail(460, 0, 460, 275, 'hazard', 18), rail(460, 425, 460, 700), rail(640, 275, 840, 420, 'boost', 16)],
    drops: [drop(835, 530, 'SOUTH DOCK'), drop(190, 160, 'NORTH DOCK')],
  },
  {
    name: 'Switchback', subtitle: 'Two angled rails. Let the first bounce set the second.', start,
    fuseSeconds: 14,
    walls: [rail(345, 160, 540, 325), rail(540, 325, 345, 500, 'boost', 16), rail(700, 155, 830, 285)],
    drops: [drop(830, 525, 'SWITCH BAY'), drop(180, 130, 'RETURN SLOT'), drop(840, 140, 'NORTH DOCK')],
  },
  {
    name: 'Shutter Run', subtitle: 'The route tightens. Use the clear center to reset your angle.', start,
    fuseSeconds: 13,
    walls: [rail(360, 0, 360, 270), rail(360, 430, 360, 700), rail(590, 130, 760, 285, 'hazard', 18), rail(590, 570, 760, 415, 'boost', 16)],
    drops: [drop(840, 350, 'CENTER BAY'), drop(150, 560, 'LOWER SLOT'), drop(835, 150, 'UPPER BAY')],
  },
  {
    name: 'Cross Traffic', subtitle: 'Three drops. Bank clean, then spend the speed on the last leg.', start,
    fuseSeconds: 13,
    walls: [rail(300, 225, 510, 225), rail(510, 225, 510, 470, 'boost', 16), rail(700, 160, 700, 340, 'hazard', 18), rail(700, 510, 875, 510)],
    drops: [drop(820, 120, 'EAST SLOT'), drop(825, 575, 'SOUTH SLOT'), drop(180, 145, 'WEST RETURN')],
  },
  {
    name: 'Rush Hour', subtitle: 'Every rail is in play. Make the line or lose the parcel.', start,
    fuseSeconds: 12,
    walls: [rail(300, 130, 470, 300, 'boost', 16), rail(470, 300, 300, 510), rail(590, 90, 590, 260, 'hazard', 18), rail(590, 440, 590, 610, 'hazard', 18), rail(760, 185, 890, 315), rail(760, 515, 890, 385, 'boost', 16)],
    drops: [drop(835, 350, 'FINAL DOCK'), drop(175, 570, 'SOUTH RETURN'), drop(175, 130, 'NORTH RETURN')],
  },
];