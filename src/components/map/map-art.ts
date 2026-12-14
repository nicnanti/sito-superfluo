import { BUILDINGS, DIRT_TRAILS, FENCES, POND, POND_STRIPS, TREES, WORLD } from '@/lib/map-world';

export type Palette = Record<string, string>;
export const readPalette = (): Palette => {
  const style = getComputedStyle(document.documentElement);
  return Object.fromEntries(['grass','grass-light','grass-dark','leaf','leaf-light','leaf-dark','outline','sand','sand-light','sand-dark','wood','wood-light','wall','wall-light','roof','roof-light','roof-dark','water','water-light','water-deep','dirt','dirt-light','dirt-dark','red','skin','paper'].map(key => [key, style.getPropertyValue(`--map-${key}`).trim()]));
};
export function makeWorld(p: Palette): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = WORLD.width; c.height = WORLD.height;
  const g = c.getContext('2d'); if (!g) return c;
  const rect = (x:number,y:number,w:number,h:number,color:string) => { g.fillStyle = p[color]; g.fillRect(Math.round(x),Math.round(y),w,h); };
  let seed = 724; const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  rect(0,0,c.width,c.height,'grass');
  for(let i=0;i<18000;i++) { const x=rand()*c.width,y=rand()*c.height; rect(x,y,2,2,rand()>.45?'grass-light':'grass-dark'); }
  // Worn earth trails: uneven edges and soft bends, never paving tiles.
  const earth = (x:number,y:number,r:number) => {
    for(let yy=-r;yy<=r;yy+=2){
      const half=Math.sqrt(Math.max(0,r*r-yy*yy));
      rect(x-half,y+yy,half*2,2,'dirt');
    }
    for(let i=0;i<8;i++){
      const angle=rand()*Math.PI*2, radius=rand()*r;
      rect(x+Math.cos(angle)*radius,y+Math.sin(angle)*radius,2,1,rand()>.5?'dirt-light':'dirt-dark');
    }
  };
  for(const trail of DIRT_TRAILS)for(let i=1;i<trail.points.length;i++){
    const a=trail.points[i-1],b=trail.points[i],distance=Math.hypot(b[0]-a[0],b[1]-a[1]);
    for(let step=0;step<=distance;step+=3){
      const t=step/distance,wiggle=Math.sin(t*Math.PI)*Math.sin(t*5+i)*8;
      earth(a[0]+(b[0]-a[0])*t+wiggle,a[1]+(b[1]-a[1])*t,trail.width/2+rand()*3);
    }
  }
  // Simple pond: earth bank and flat water, no extra detail.
  for(const strip of POND_STRIPS){
    rect(strip.x-7,strip.y-3,strip.width+14,strip.height+6,'dirt-dark');
    rect(strip.x-3,strip.y-1,strip.width+6,strip.height+2,'dirt-light');
  }
  for(const strip of POND_STRIPS){
    rect(strip.x,strip.y,strip.width,strip.height,'water-light');
    if(strip.width>25)rect(strip.x+5,strip.y,strip.width-10,strip.height,'water');
  }
  // Flower gardens, stones and tufts.
  for(let i=0;i<230;i++){
    const x=90+rand()*1100,y=100+rand()*755;
    if((x>305&&x<1100&&y>240&&y<790)||(x>140&&x<310&&y>280&&y<480)) continue;
    rect(x,y,2,6,'leaf-dark');rect(x-2,y+2,6,2,'leaf');rect(x-2,y-2,6,3,i%3===0?'red':'paper');rect(x,y-3,2,5,'sand-light');
  }
  for(const [x,y] of [[480,450],[770,470],[460,590],[800,630],[1080,580],[535,710],[340,260],[930,290]]){
    rect(x,y+4,12,7,'outline');rect(x-2,y,12,8,'sand-dark');rect(x,y-2,8,6,'sand-light');
    rect(x+17,y+7,2,7,'grass-dark');rect(x+14,y+5,2,5,'grass-dark');rect(x+20,y+4,2,7,'grass-dark');
  }
  // Fences.
  for(const f of FENCES){rect(f.x,f.y-6,f.width,3,'wood');rect(f.x,f.y+2,f.width,3,'wood');for(let x=f.x;x<f.x+f.width;x+=12){rect(x,f.y-10,4,18,'outline');rect(x,f.y-12,3,18,'wood-light');}}
  // Original buildings with blue metal roofs, red shop awning and custom doorways.
  for(const b of BUILDINGS){
    const {x,y,width:w,height:h}=b; const ry=y+8,rh=Math.floor(h*.50), wy=y+rh;
    rect(x+4,y+h,w+4,7,'grass-dark');rect(x-2,wy,w+4,h-rh+2,'outline');rect(x,wy,w,h-rh,'wall');
    for(let yy=wy+8;yy<y+h;yy+=8){rect(x+2,yy,w-4,1,'wall-light');for(let xx=x+8+(yy%16===0?0:8);xx<x+w;xx+=16)rect(xx,yy,1,7,'wall-light');}
    rect(x-6,ry,w+12,rh,'outline');rect(x-3,ry-3,w+6,rh,'roof');rect(x,ry-3,w,4,'roof-light');
    for(let yy=ry+6;yy<ry+rh-2;yy+=7){rect(x-2,yy,w+4,2,'roof-dark');rect(x,yy+2,w,1,'roof-light');}
    rect(x-6,ry+rh-3,w+12,5,'roof-dark');rect(x-6,ry+rh-3,w+12,1,'roof-light');
    rect(x+w-25,y-1,12,18,'outline');rect(x+w-23,y-3,8,17,'wall');rect(x+w-25,y-4,12,4,'wood');
    const dx=x+w/2;
    rect(dx-10,y+h-29,20,29,'outline');rect(dx-7,y+h-27,14,27,'wood');rect(dx-5,y+h-25,10,19,'wood-light');rect(dx+4,y+h-15,2,2,'sand-light');
    rect(dx-15,y+h,30,5,'sand-dark');rect(dx-12,y+h,24,2,'sand-light');
    for(const xx of [x+9,x+w-29]){rect(xx,wy+13,20,19,'outline');rect(xx+2,wy+15,16,14,'water');rect(xx+4,wy+16,6,5,'water-light');rect(xx+9,wy+14,2,16,'wall-light');rect(xx,wy+31,20,3,'wood-light');}
    if(b.route==='/shop'){rect(x-6,wy+4,w+12,10,'red');for(let xx=x-4;xx<x+w+6;xx+=12)rect(xx,wy+4,5,10,'paper');rect(x-6,wy+14,w+12,2,'outline');}
  }
  // Lanterns frame the central square and village paths.
  for(const [x,y] of [[542,470],[733,470],[543,566],[733,566],[470,510],[808,526],[677,660],[1070,300]]){
    rect(x-3,y,8,3,'grass-dark');rect(x,y-26,3,28,'outline');rect(x+1,y-26,1,26,'wood-light');rect(x-4,y-33,11,9,'outline');rect(x-2,y-31,7,5,'sand-light');rect(x-3,y-35,9,2,'roof-dark');
  }
  // Layered pixel canopies.
  for(const t of [...TREES].sort((a,b)=>a.y-b.y)){
    const x=t.x,y=t.y;
    rect(x-12,y+3,26,8,'grass-dark');rect(x-3,y-10,7,19,'outline');rect(x-2,y-8,4,16,'wood');
    rect(x-15,y-24,30,16,'outline');rect(x-11,y-34,22,34,'outline');rect(x-5,y-41,10,8,'outline');
    rect(x-14,y-25,28,13,'leaf-dark');rect(x-10,y-33,20,31,'leaf-dark');
    rect(x-11,y-27,21,14,'leaf');rect(x-7,y-36,15,25,'leaf');rect(x-3,y-39,7,12,'leaf-light');
    rect(x-9,y-24,5,5,'leaf-light');rect(x+3,y-29,5,6,'leaf-light');rect(x-5,y-16,5,4,'leaf-light');rect(x+9,y-19,4,4,'leaf');
  }
  return c;
}
export function makeCharacter(p:Palette): HTMLCanvasElement {
  const c=document.createElement('canvas');c.width=96;c.height=128;const g=c.getContext('2d');if(!g)return c;
  for(let direction=0;direction<4;direction++)for(let frame=0;frame<3;frame++){
    const ox=frame*32,oy=direction*32; const r=(x:number,y:number,w:number,h:number,key:string)=>{g.fillStyle=p[key];g.fillRect(ox+x,oy+y,w,h);};
    r(9,28,14,2,'grass-dark');
    const step=frame===1?2:frame===2?-2:0;
    r(11,23,4,5+(step>0?1:0),'outline');r(18,23,4,5+(step<0?1:0),'outline');r(10,27+(step>0?1:0),5,2,'paper');r(18,27+(step<0?1:0),5,2,'paper');
    r(10,15,13,10,'outline');r(11,16,11,7,'red');r(8,17+step,3,6,'skin');r(22,17-step,3,6,'skin');
    r(10,5,13,11,'outline');r(11,7,11,9,'skin');
    r(10,4,12,5,'outline');r(8,7,5,4,'outline');r(12,4,7,2,'wood');
    if(direction===0){r(13,11,2,2,'outline');r(20,11,2,2,'outline');}
    if(direction===1){r(11,6,11,8,'outline');r(13,17,7,7,'roof');r(14,18,5,4,'roof-light');}
    if(direction===2){r(10,10,2,2,'outline');r(8,11,3,3,'skin');}
    if(direction===3){r(21,10,2,2,'outline');r(22,11,3,3,'skin');}
  }return c;
}
