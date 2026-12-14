import { describe,expect,it } from 'vitest';
import { canBoard, lethalImpact, safeDismount, CAR_START, CAR_SPEED } from './map-vehicle';
describe('map vehicle',()=>{
  it('boards only when near the car',()=>{expect(canBoard({x:640,y:480},CAR_START)).toBe(false);expect(canBoard({x:680,y:500},CAR_START)).toBe(true);});
  it('drives faster than walking',()=>{expect(CAR_SPEED).toBe(180);expect(CAR_SPEED).toBeGreaterThan(120);});
  it('kills cows only from a moving occupied car',()=>{expect(lethalImpact(true,300)).toBe(true);expect(lethalImpact(false,300)).toBe(false);expect(lethalImpact(true,0)).toBe(false);});
  it('provides a clear exit alongside the parked car',()=>{expect(safeDismount(CAR_START)).toEqual({x:733,y:505});});
});