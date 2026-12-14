import { describe, expect, it } from 'vitest';
import { joystickVector } from './map-input';

describe('floating map joystick', () => {
  it('supports arbitrary angles rather than four fixed directions', () => {
    const vector = joystickVector(30, 17);
    expect(vector.x / vector.y).toBeCloseTo(30 / 17);
    expect(vector.x).toBeGreaterThan(0);
    expect(vector.y).toBeGreaterThan(0);
    expect(vector.x).not.toEqual(vector.y);
  });
  it('caps diagonal movement at the same speed as axial movement', () => {
    const vector = joystickVector(100, 100);
    expect(Math.hypot(vector.x, vector.y)).toBeCloseTo(1);
    expect(Math.hypot(vector.knobX, vector.knobY)).toBeCloseTo(40);
  });
  it('ignores small finger jitter at the origin', () => {
    expect(joystickVector(2, 2)).toMatchObject({ x: 0, y: 0 });
  });
});