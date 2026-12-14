import Phaser from 'phaser';
import { POND } from '@/lib/map-world';
import type { Palette } from './map-art';

function animalTexture(p: Palette, kind: 'cow' | 'duck' | 'cat') {
  const canvas = document.createElement('canvas');
  canvas.width = kind === 'cow' ? 96 : 64;
  canvas.height = 32;
  const g = canvas.getContext('2d');
  if (!g) return canvas;
  const size = kind === 'cow' ? 48 : 32;
  for (let frame = 0; frame < 2; frame++) {
    const r = (x:number,y:number,w:number,h:number,key:string) => {
      g.fillStyle = p[key]; g.fillRect(frame*size+x,y,w,h);
    };
    if (kind === 'cow') {
      r(7,27,33,3,'grass-dark');
      r(9,22,4,6-frame,'outline');r(29,22,4,5+frame,'outline');
      r(6,10,29,15,'outline');r(8,9,25,14,'paper');
      r(11,10,7,7,'outline');r(24,17,7,6,'outline');r(8,19,5,3,'outline');
      r(32,8,11,15,'outline');r(33,10,9,10,'paper');
      r(31,6,3,5,'sand-light');r(40,6,3,5,'sand-light');
      r(30,10,4,3,'paper');r(42,10,4,3,'paper');
      r(34,19,10,5,'skin');r(35,20,2,2,'wood');r(41,20,2,2,'wood');
      r(39,13,2,2,'outline');r(5,13,2,10,'outline');r(3,21+frame,3,3,'outline');
    } else if(kind==='cat') {
      r(6,27,20,2,'grass-dark');r(8,19,15,7,'outline');r(10,19,11,5,'wood-light');
      r(19,12,8,10,'outline');r(20,14,6,6,'wood-light');r(19,10,3,5,'outline');r(25,10,3,5,'outline');
      r(21,16,1,2,'leaf-light');r(25,16,1,2,'leaf-light');r(24,19,2,1,'skin');
      r(9,25,3,3-frame,'outline');r(20,25,3,2+frame,'outline');r(5,16-frame,3,8,'outline');r(4,14-frame,3,3,'outline');
    } else {
      r(3,24,22,1,'water-light');r(6,27,13,1,'water-light');
      r(7,16+frame,16,7,'outline');r(8,15+frame,14,7,'paper');
      r(10,17+frame,8,3,'sand-light');r(6,15+frame,4,3,'paper');
      r(19,9+frame,7,9,'leaf-dark');r(20,9+frame,5,5,'leaf');
      r(24,14+frame,5,3,'sand-dark');r(23,10+frame,1,2,'outline');r(19,17+frame,5,2,'paper');
    }
  }
  return canvas;
}

export function createWildlife(scene: Phaser.Scene, palette: Palette, walls: Phaser.Physics.Arcade.StaticGroup) {
  for (const kind of ['cow','duck','cat'] as const) {
    const texture = scene.textures.addCanvas(kind,animalTexture(palette,kind));
    if (!texture) continue;
    const size = kind === 'cow' ? 48 : 32;
    texture.add(0,0,0,0,size,32);texture.add(1,0,size,0,size,32);
  }
  const cows = [
    {x:480,y:475,rx:60,ry:45}, {x:780,y:570,rx:65,ry:55},
    {x:365,y:760,rx:60,ry:50}, {x:815,y:230,rx:50,ry:35},
  ].map((home,i)=>{
    const sprite=scene.physics.add.sprite(home.x,home.y,'cow',0).setDepth(1);
    sprite.setSize(31,10).setOffset(7,18).setCollideWorldBounds(true);
    scene.physics.add.collider(sprite,walls);
    return {sprite,home,phase:i*1.7};
  });
  const ducks=Array.from({length:3},(_,i)=>scene.add.sprite(POND.x+70,POND.y+70,'duck',0).setDepth(1).setData('phase',i*Math.PI*2/3));
  const cat=scene.physics.add.sprite(600,555,'cat',0).setDepth(2).setSize(15,7).setOffset(8,20).setCollideWorldBounds(true);
  scene.physics.add.collider(cat,walls);
  return {cows:cows.map(c=>c.sprite),cat,update:(time:number)=>{
    const seconds=time/1000;
    for(const {sprite,home,phase} of cows){
      if(!sprite.active)continue;
      const angle=seconds*.16+phase;
      const targetX=home.x+Math.cos(angle)*home.rx,targetY=home.y+Math.sin(angle)*home.ry;
      const dx=targetX-sprite.x,dy=targetY-sprite.y,distance=Math.hypot(dx,dy);
      const grazing=Math.sin(seconds*.6+phase)>.78;
      if(distance>3&&!grazing){
        sprite.setVelocity(dx/distance*15,dy/distance*15);
        sprite.setFlipX(dx<0);sprite.setFrame(Math.floor(seconds*4)%2);
      }else{sprite.setVelocity(0);sprite.setFrame(0);}
    }
    for(const duck of ducks){
      const phase=Number(duck.getData('phase')),angle=seconds*.22+phase;
      duck.setPosition(POND.x+POND.width/2+Math.cos(angle)*34,POND.y+POND.height/2+Math.sin(angle)*47);
      duck.setFlipX(Math.sin(angle)>0);duck.setFrame(Math.floor(seconds*2+phase)%2);
    }
    const angle=seconds*.24;
    const dx=610+Math.cos(angle)*100-cat.x,dy=575+Math.sin(angle)*55-cat.y,distance=Math.hypot(dx,dy);
    if(distance>3){cat.setVelocity(dx/distance*27,dy/distance*27);cat.setFlipX(dx<0);cat.setFrame(Math.floor(seconds*5)%2);}else cat.setVelocity(0);
  },kill:(animal:Phaser.Physics.Arcade.Sprite)=>{
    if(!animal.active)return;
    const stain=scene.add.graphics().setDepth(.5);
    const color=Phaser.Display.Color.HexStringToColor(getComputedStyle(document.documentElement).getPropertyValue('--map-blood').trim()).color;
    stain.fillStyle(color,1);
    for(const [dx,dy,w,h] of [[-16,-3,29,8],[-11,-6,18,14],[-21,2,5,3],[17,-4,3,3],[-4,9,6,2]])stain.fillRect(animal.x+dx,animal.y+dy,w,h);
    animal.disableBody(true,true);
  }};
}