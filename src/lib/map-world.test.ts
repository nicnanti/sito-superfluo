import { describe, expect, it } from "vitest";
import { BUILDINGS, doorPosition, entranceAt, readMapPosition, MAP_POSITION_KEY, START_POSITION, oldHomeExitAt, POND_STRIPS } from "./map-world";
describe("map navigation", () => {
  it("opens old home only in the accessible upper-left corner", () => {
    expect(oldHomeExitAt({x:100,y:110})).toBe(true);
    expect(oldHomeExitAt(START_POSITION)).toBe(false);
    expect(oldHomeExitAt({x:131,y:110})).toBe(false);
    expect(oldHomeExitAt({x:100,y:146})).toBe(false);
  });
  it("shares a tapered pond shoreline for artwork and collisions", () => {
    expect(POND_STRIPS).toHaveLength(10);
    expect(POND_STRIPS[0].width).toBeLessThan(POND_STRIPS[5].width);
    expect(POND_STRIPS.every(strip=>strip.height===16 && strip.width>0)).toBe(true);
  });
  it("connects all five houses to the requested pages", () => {
    expect(BUILDINGS.map(b => b.route)).toEqual(["/shop", "/sizing", "/manifesto", "/faqyou", "/privacy"]);
  });
  it("enters a house only when approaching its door", () => {
    const b = BUILDINGS[0];
    const d = doorPosition(b);
    expect(entranceAt({ x: d.x, y: d.y - 5 })?.route).toBe("/shop");
    expect(entranceAt({ x: d.x + 30, y: d.y - 5 })).toBeUndefined();
    expect(entranceAt(d)).toBeUndefined();
  });
  it("restores the character position across page navigation", () => {
    sessionStorage.setItem(MAP_POSITION_KEY, JSON.stringify({ x: 640, y: 423 }));
    expect(readMapPosition()).toEqual({ x: 640, y: 423 });
    sessionStorage.setItem(MAP_POSITION_KEY, "broken");
    expect(readMapPosition()).toEqual(START_POSITION);
  });
});