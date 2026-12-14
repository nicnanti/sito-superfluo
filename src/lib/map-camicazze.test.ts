import { describe, expect, it } from "vitest";
import { CAMICAZZE_FLEE_SPEED, dodgeDirection, fleeDirection } from "./map-camicazze";
import { CAR_SPEED } from "./map-vehicle";
import { WORLD } from "./map-world";

const bounds = { left: 74, top: 84, right: 1206, bottom: 892 };

describe("camicazze", () => {
  it("is much faster than walking and slightly faster than the car", () => {
    expect(CAMICAZZE_FLEE_SPEED).toBeGreaterThan(WORLD.walkSpeed);
    expect(CAMICAZZE_FLEE_SPEED).toBeGreaterThan(CAR_SPEED);
  });
  it("runs away from a nearby car", () => {
    const d = fleeDirection({ x: 600, y: 500 }, { x: 500, y: 500 }, bounds)!;
    expect(d.x).toBeCloseTo(1);
  });
  it("ignores a far away car", () => {
    expect(fleeDirection({ x: 600, y: 500 }, { x: 100, y: 500 }, bounds)).toBeNull();
  });
  it("slides along the wall instead of running into it", () => {
    const d = fleeDirection({ x: 90, y: 500 }, { x: 150, y: 480 }, bounds)!;
    expect(d.x).toBe(0);
    expect(Math.abs(d.y)).toBe(1);
  });
  it("sidesteps perpendicular when the car is very close", () => {
    const d = dodgeDirection({ x: 600, y: 500 }, { x: 540, y: 500 }, bounds)!;
    expect(d.x).toBeCloseTo(0);
    expect(Math.abs(d.y)).toBeCloseTo(1);
  });
  it("does not sidestep when the car is still far", () => {
    expect(dodgeDirection({ x: 600, y: 500 }, { x: 400, y: 500 }, bounds)).toBeNull();
  });
});
