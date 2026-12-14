import Phaser from 'phaser';
import { CAR_START } from '@/lib/map-vehicle';
import type { Palette } from './map-art';

export function createCar(scene:Phaser.Scene,p:Palette,walls:Phaser.Physics.Arcade.StaticGroup){
  const c=document.createElement('canvas');c.width=96;c.height=48;const g=c.getContext('2d');
  if(g)for(let frame=0;frame<2;frame++){
    const r=(x:number,y:number,w:number,h:number,key:string)=>{g.fillStyle=p[key];g.fillRect(x+frame*48,y,w,h);};
    r(6,39,36,4,'grass-dark');r(6,13,7,10,'outline');r(35,13,7,10,'outline');r(6,32,7,10,'outline');r(35,32,7,10,'outline');
    r(10,6,28,35,'outline');r(12,7,24,31,'red');r(13,8,22,3,'paper');
    r(14,16,20,17,'outline');r(16,17,16,14,'water');r(17,18,5,11,'water-light');
    r(15,13,18,3,'roof-light');r(14,34,20,3,'roof-dark');r(13,9,5,3,'sand-light');r(30,9,5,3,'sand-light');
    if(frame){r(23,21,7,7,'skin');r(23,20,7,3,'outline');r(23,28,7,3,'red');}
  }
  const texture=scene.textures.addCanvas('car',c);
  texture?.add(0,0,0,0,48,48);texture?.add(1,0,48,0,48,48);
  const car=scene.physics.add.sprite(CAR_START.x,CAR_START.y,'car',0).setDepth(3);
  car.setSize(42,46).setOffset(3,0).setCollideWorldBounds(true).setPushable(false);
  scene.physics.add.collider(car,walls);
  return car;
}