import Phaser from 'phaser';
import { adminExitAt, BUILDINGS, doorPosition, entranceAt, FENCES, MAP_BOUNDS, MAP_POSITION_KEY, oldHomeExitAt, POND_STRIPS, readMapPosition, TREES, WORLD } from '@/lib/map-world';
import { makeCharacter, makeWorld, readPalette } from './map-art';
import { createWildlife } from './map-wildlife';
import { createCar } from './map-car';
import { createCamicazze } from './map-camicazze';
import { canBoard, CAR_SPEED, lethalImpact, safeDismount } from '@/lib/map-vehicle';
export type VehicleInput = { toggle:boolean };
export type VehicleState = 'hidden' | 'board' | 'riding';
export type MapInput = { x:number; y:number };
export type CameraState = { x:number; y:number; zoom:number };
export function createMapGame(parent:HTMLElement, input:MapInput, onCamera:(camera:CameraState)=>void, onEnter:(route:string)=>void, vehicleInput:VehicleInput, onVehicle:(state:VehicleState)=>void, onCamicazze:()=>void = ()=>{}) {
  class Village extends Phaser.Scene {
    private player?:Phaser.Physics.Arcade.Sprite;
    private keys:Record<string,Phaser.Input.Keyboard.Key> = {};
    private leaving=false;
    private enteredAt=0;
    private direction=0;
    private wasMoving=false;
    private wildlife?: ReturnType<typeof createWildlife>;
    private camicazze?: ReturnType<typeof createCamicazze>;
    private car?:Phaser.Physics.Arcade.Sprite;
    private riding=false;
    private vehicleState:VehicleState='hidden';
    create() {
      const palette=readPalette();
      this.textures.addCanvas('village',makeWorld(palette));
      const characterTexture = this.textures.addCanvas('walker',makeCharacter(palette));
      if (!characterTexture) return;
      for (let frame = 0; frame < 12; frame++) {
        characterTexture.add(frame, 0, (frame % 3) * 32, Math.floor(frame / 3) * 32, 32, 32);
      }
      this.add.image(0,0,'village').setOrigin(0);
      for(let d=0;d<4;d++)this.anims.create({key:`walk-${d}`,frames:[{key:'walker',frame:d*3+1},{key:'walker',frame:d*3},{key:'walker',frame:d*3+2},{key:'walker',frame:d*3}],frameRate:9,repeat:-1});
      const saved=readMapPosition();
      this.player=this.physics.add.sprite(saved.x,saved.y-12,'walker',0).setDepth(2);
      this.player.setSize(10,7).setOffset(11,24).setCollideWorldBounds(true);
      this.physics.world.setBounds(74,84,WORLD.width-148,WORLD.height-152);
      const walls=this.physics.add.staticGroup();
      const wall=(x:number,y:number,w:number,h:number)=>{
        const zone=this.add.zone(x+w/2,y+h/2,w,h);walls.add(zone);
        const body=zone.body as Phaser.Physics.Arcade.StaticBody;body.setSize(w,h);
      };
      for(const b of BUILDINGS)wall(b.x-4,b.y+20,b.width+8,b.height-20);
      for(const t of TREES)wall(t.x-11,t.y-19,22,27);
      for(const f of FENCES)wall(f.x,f.y-4,f.width,12);
      for(const strip of POND_STRIPS)wall(strip.x,strip.y,strip.width,strip.height);
      this.physics.add.collider(this.player,walls);
      this.wildlife=createWildlife(this,palette,walls);
      this.car=createCar(this,palette,walls);
      this.camicazze=createCamicazze(this,palette,walls,MAP_BOUNDS);
      this.physics.add.collider(this.player,this.car);
      for(const animal of [...this.wildlife.cows,this.wildlife.cat])this.physics.add.overlap(this.car,animal,()=>{
        const body=this.car?.body;
        if(body&&lethalImpact(this.riding,Math.hypot(body.velocity.x,body.velocity.y)))this.wildlife?.kill(animal);
      });
      this.physics.add.overlap(this.car,this.camicazze.sprite,()=>{
        const body=this.car?.body;
        if(body&&lethalImpact(this.riding,Math.hypot(body.velocity.x,body.velocity.y))&&this.camicazze?.kill(this.time.now))onCamicazze();
      });
      if(this.input.keyboard){this.keys=this.input.keyboard.addKeys('UP,DOWN,LEFT,RIGHT,W,A,S,D') as Record<string,Phaser.Input.Keyboard.Key>;this.input.keyboard.addCapture(['UP','DOWN','LEFT','RIGHT','SPACE','ENTER']);
        let lastEnter=-Infinity;
        this.input.keyboard.on('keydown-ENTER',()=>{if(this.time.now-lastEnter>300){lastEnter=this.time.now;vehicleInput.toggle=true;}});}
      const camera=this.cameras.main;camera.setBounds(0,0,WORLD.width,WORLD.height);camera.setZoom(this.scale.width < 768 ? WORLD.mobileScale : WORLD.scale);camera.startFollow(this.player,true,1,1,0,-12);camera.roundPixels=true;
      this.enteredAt=this.time.now;
      this.game.events.on('blur',this.stopMovement,this);
      this.events.once('shutdown',()=>{this.game.events.off('blur',this.stopMovement,this);});
      this.scale.on('resize',()=>{camera.setSize(this.scale.width,this.scale.height);camera.setZoom(this.scale.width < 768 ? WORLD.mobileScale : WORLD.scale);});
    }
    private stopMovement(){ for(const k of Object.values(this.keys))k.reset();input.x=0;input.y=0;this.player?.setVelocity(0);this.car?.setVelocity(0); }
    update(time:number) {
      this.wildlife?.update(time);
      const player=this.player;if(!player)return;
      const car=this.car;
      this.camicazze?.update(time,car?{x:car.x,y:car.y}:null);
      if(car&&vehicleInput.toggle){
        vehicleInput.toggle=false;
        if(this.riding){
          const exit=safeDismount(car);
          if(exit){this.riding=false;car.setVelocity(0).setFrame(0);player.enableBody(true,exit.x,exit.y-12,true,true);this.cameras.main.startFollow(player,true,1,1,0,-12);}
        }else if(canBoard({x:player.x,y:player.y+12},car)){
          this.riding=true;player.disableBody(true,true);car.setFrame(1);this.cameras.main.startFollow(car,true,1,1);
        }
      }
      const pressed=(key:string)=>this.keys[key]?.isDown;
      let x=input.x+(pressed('RIGHT')||pressed('D')?1:0)-(pressed('LEFT')||pressed('A')?1:0);
      let y=input.y+(pressed('DOWN')||pressed('S')?1:0)-(pressed('UP')||pressed('W')?1:0);
      const length=Math.hypot(x,y);if(length>1){x/=length;y/=length;}
      if(this.leaving){x=0;y=0;}
      if(this.riding&&car){
        car.setVelocity(x*CAR_SPEED,y*CAR_SPEED);
        if(Math.hypot(x,y)>.05)car.setRotation(Math.atan2(y,x)+Math.PI/2);
      }else{player.setVelocity(x*WORLD.walkSpeed,y*WORLD.walkSpeed);car?.setVelocity(0);}
      const moving=Math.hypot(x,y)>.05;
      if(moving&&!this.riding){this.direction=Math.abs(x)>Math.abs(y)?(x>0?3:2):(y>0?0:1);player.anims.play(`walk-${this.direction}`,true);}
      else if(this.wasMoving){player.anims.stop();player.setFrame(this.direction*3);}
      this.wasMoving=moving;
      const feet=this.riding&&car?{x:car.x,y:car.y}:{x:player.x,y:player.y+12};
      const nextState:VehicleState=this.riding?'riding':car&&canBoard(feet,car)?'board':'hidden';
      if(nextState!==this.vehicleState){this.vehicleState=nextState;onVehicle(nextState);}
      // Save only when walking: the saved doorway remains safe on returning.
      if(moving&&!this.leaving)sessionStorage.setItem(MAP_POSITION_KEY,JSON.stringify(feet));
      const camera=this.cameras.main;
      onCamera({x:camera.scrollX,y:camera.scrollY,zoom:camera.zoom});
      const canLeave=!this.riding&&!this.leaving&&moving&&time-this.enteredAt>650;
      if(oldHomeExitAt(feet)&&canLeave){
        this.leaving=true;player.setVelocity(0);
        sessionStorage.setItem(MAP_POSITION_KEY,JSON.stringify({x:150,y:160}));
        onEnter('/old-home');return;
      }
      if(adminExitAt(feet)&&canLeave){
        this.leaving=true;player.setVelocity(0);
        sessionStorage.setItem(MAP_POSITION_KEY,JSON.stringify({x:WORLD.width-160,y:170}));
        onEnter('/admin');return;
      }
      const b=entranceAt(feet);
      if(b&&canLeave){
        this.leaving=true;player.setVelocity(0);
        sessionStorage.setItem(MAP_POSITION_KEY,JSON.stringify(doorPosition(b)));
        onEnter(b.route);
      }
    }
  }
  return new Phaser.Game({type:Phaser.CANVAS,parent,width:parent.clientWidth,height:parent.clientHeight,pixelArt:true,roundPixels:true,transparent:true,scale:{mode:Phaser.Scale.RESIZE},physics:{default:'arcade',arcade:{debug:false}},scene:Village,audio:{noAudio:true},input:{activePointers:3}});
}
