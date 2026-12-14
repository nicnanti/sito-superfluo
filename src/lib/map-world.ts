export const WORLD = { width: 1280, height: 960, scale: 2, mobileScale: 1.5, walkSpeed: 120 };
export const MAP_POSITION_KEY = "superfluo-map-position";
export type MapPosition = { x: number; y: number };
export type MapBuilding = { name: string; route: string; x: number; y: number; width: number; height: number };
export const BUILDINGS: MapBuilding[] = [
  { name: "SHOP", route: "/shop", x: 576, y: 294, width: 128, height: 112 },
  { name: "SIZING", route: "/sizing", x: 320, y: 465, width: 88, height: 88 },
  { name: "MANIFESTO", route: "/manifesto", x: 890, y: 378, width: 104, height: 96 },
  { name: "FAQYOU", route: "/faqyou", x: 690, y: 710, width: 100, height: 88 },
  { name: "PRIVACY & COOKIE POLICY", route: "/privacy", x: 1010, y: 160, width: 72, height: 72 },
];
export const START_POSITION: MapPosition = { x: 640, y: 480 };
export const doorPosition = (b: MapBuilding): MapPosition => ({ x: b.x + b.width / 2, y: b.y + b.height + 17 });
export const TREES: MapPosition[] = [];
for (let x = 20; x < WORLD.width; x += 34) {
  TREES.push({ x, y: 24 }, { x, y: 62 }, { x, y: 912 }, { x, y: 946 });
}
for (let y = 90; y < 910; y += 36) {
  TREES.push({ x: 22, y }, { x: 58, y }, { x: 1220, y }, { x: 1254, y });
}
for (const [x, y] of [[470,340],[492,370],[760,330],[794,360],[310,610],[350,635],[1020,630],[1055,655],[490,800],[760,790],[200,180],[235,195],[270,180],[800,155],[835,180],[920,730],[960,755],[180,720],[210,755],[1100,350],[1135,375],[430,190],[465,215]]) TREES.push({ x, y });
// Keep canopies and trunks clear of relocated houses and their entrances.
for (let i = TREES.length - 1; i >= 0; i--) {
  const tree = TREES[i];
  if (BUILDINGS.some(b => tree.x > b.x - 20 && tree.x < b.x + b.width + 20 && tree.y > b.y - 10 && tree.y < b.y + b.height + 55)) TREES.splice(i, 1);
}
export const POND = { x: 155, y: 300, width: 140, height: 160 };
// A simple, gently irregular shoreline shared by artwork and physics.
export const POND_STRIPS = Array.from({ length: 10 }, (_, i) => {
  const t = (i + .5) / 10;
  const halfWidth = Math.sqrt(1 - Math.pow(t * 2 - 1, 2)) * POND.width / 2;
  const bend = Math.sin(t * 6) * 6;
  return { x: Math.round(POND.x + POND.width / 2 - halfWidth + bend), y: POND.y + i * 16, width: Math.round(halfWidth * 2), height: 16 };
});
export const OLD_HOME_EXIT = { x: 130, y: 145 };
export const oldHomeExitAt = (p: MapPosition) => p.x >= 74 && p.y >= 84 && p.x <= OLD_HOME_EXIT.x && p.y <= OLD_HOME_EXIT.y;
/** Hidden admin entrance: walk into the top-right corner of the map. */
export const ADMIN_EXIT = { x: WORLD.width - 130, y: 145 };
export const adminExitAt = (p: MapPosition) => p.x >= ADMIN_EXIT.x && p.y <= ADMIN_EXIT.y;
export const MAP_BOUNDS = { left: 74, top: 84, right: WORLD.width - 74, bottom: WORLD.height - 68 };
export const DIRT_TRAILS: { points: number[][]; width: number }[] = [
  { points: [[100,110],[185,125],[330,245],[460,265],[530,425],[640,480],[735,535],[900,520],[942,491]], width: 36 },
  { points: [[640,421],[640,460],[610,525],[495,580],[364,570]], width: 34 },
  { points: [[640,480],[625,595],[670,660],[755,720],[740,815]], width: 38 },
  { points: [[942,491],[1070,445],[1110,350],[1075,280],[1046,249]], width: 28 },
  { points: [[364,570],[315,635],[300,730],[425,800],[565,830],[740,815]], width: 23 },
];
export const FENCES = [
  { x: 300, y: 607, width: 104, height: 8 },
  { x: 909, y: 560, width: 128, height: 8 },
  { x: 570, y: 248, width: 140, height: 8 },
  { x: 1000, y: 267, width: 96, height: 8 },
];
export function readMapPosition(): MapPosition {
  try {
    const p = JSON.parse(sessionStorage.getItem(MAP_POSITION_KEY) || "null");
    if (p && Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 75 && p.y >= 85 && p.x <= WORLD.width - 75 && p.y <= WORLD.height - 70) return p;
  } catch { /* A missing or corrupt saved position starts in the square. */ }
  return { ...START_POSITION };
}
export function entranceAt(p: MapPosition): MapBuilding | undefined {
  return BUILDINGS.find(b => {
    const door = doorPosition(b);
    return Math.abs(p.x - door.x) < 13 && p.y >= door.y - 12 && p.y <= door.y - 1;
  });
}