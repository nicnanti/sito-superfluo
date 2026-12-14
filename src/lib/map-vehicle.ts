import { BUILDINGS, FENCES, POND_STRIPS, TREES, WORLD, type MapPosition } from './map-world';
export const CAR_SPEED = 180;
export const BOARD_DISTANCE = 58;
export const CAR_START = {x:695,y:505};
export const canBoard = (player:MapPosition,car:MapPosition) => Math.hypot(player.x-car.x,player.y-car.y)<=BOARD_DISTANCE;
export const lethalImpact = (riding:boolean,speed:number) => riding && speed>80;
export function safeDismount(car:MapPosition): MapPosition | undefined {
  return [{x:car.x+38,y:car.y},{x:car.x-38,y:car.y},{x:car.x,y:car.y+40},{x:car.x,y:car.y-40}].find(p=>{
    if(p.x<85||p.x>WORLD.width-85||p.y<100||p.y>WORLD.height-85)return false;
    if(BUILDINGS.some(b=>p.x>b.x-12&&p.x<b.x+b.width+12&&p.y>b.y+14&&p.y<b.y+b.height+10))return false;
    if(TREES.some(t=>Math.abs(p.x-t.x)<18&&p.y>t.y-26&&p.y<t.y+14))return false;
    return ![...FENCES,...POND_STRIPS].some(r=>p.x>r.x-10&&p.x<r.x+r.width+10&&p.y>r.y-10&&p.y<r.y+r.height+10);
  });
}