import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ShoppingBag, Car, LogOut } from 'lucide-react';
import { BUILDINGS } from '@/lib/map-world';
import { joystickVector } from '@/lib/map-input';
import { Button } from '@/components/ui/button';
import { useCartStore } from '@/stores/cartStore';
import type { MapInput, VehicleInput, VehicleState } from '@/components/map/create-map-game';
import { useAuth } from '@/context/AuthContext';
import { claimDiscount, PENDING_DISCOUNT_KEY } from '@/hooks/useDiscount';
import { useShopSettings } from '@/hooks/useShopSettings';
import '@/components/map/map.css';

export default function MapHome() {
  const surface = useRef<HTMLDivElement>(null);
  const signs = useRef<(HTMLDivElement|null)[]>([]);
  const knob = useRef<HTMLDivElement>(null);
  const joystickBase = useRef<HTMLDivElement>(null);
  const touchOrigin = useRef<{x:number;y:number;pointerId:number}|null>(null);
  const input = useRef<MapInput>({x:0,y:0});
  const vehicleInput=useRef<VehicleInput>({toggle:false});
  const [vehicleState,setVehicleState]=useState<VehicleState>('hidden');
  const count = useCartStore(s=>s.items.reduce((total,item)=>total+item.quantity,0));
  const openCart = useCartStore(s=>s.openCart);
  const [leaving,setLeaving] = useState(false);
  const { camicazze_discount_percent: pct } = useShopSettings();
  const [prize,setPrize]=useState<null|'claimed'|'already'|'login'>(null);
  const { user } = useAuth();
  const userRef=useRef(user);userRef.current=user;
  const onCamicazze=useRef(async()=>{
    if(!userRef.current){localStorage.setItem(PENDING_DISCOUNT_KEY,'1');setPrize('login');return;}
    const before=Date.now();const {data}=await claimDiscount();
    setPrize(data&&new Date(data.won_at).getTime()<before-5000?'already':'claimed');
  });
  const navigate = useNavigate();
  useEffect(() => {
    const element=surface.current;if(!element)return;
    let disposed=false;
    let game: {destroy:(removeCanvas:boolean)=>void}|undefined;
    let timer:ReturnType<typeof setTimeout>|undefined;
    const prevent=(e:Event)=>e.preventDefault();
    const previous=document.body.style.overflow;document.body.style.overflow='hidden';
    element.addEventListener('wheel',prevent,{passive:false});
    import('@/components/map/create-map-game').then(({createMapGame})=>{
      if(disposed)return;
      game=createMapGame(element,input.current,camera=>{
        const {width,height}=element.getBoundingClientRect();
        BUILDINGS.forEach((b,i)=>{
          const sign=signs.current[i];if(!sign)return;
          const x=(b.x+b.width/2-camera.x)*camera.zoom-width*(camera.zoom-1)/2;
          const y=(b.y+b.height-34-camera.y)*camera.zoom-height*(camera.zoom-1)/2;
          sign.style.left=`${Math.round(x)}px`;sign.style.top=`${Math.round(y)}px`;
          sign.style.visibility=x>-160&&x<width+160&&y>-40&&y<height+40?'visible':'hidden';
        });
      },route=>{setLeaving(true);timer=setTimeout(()=>navigate(route),240);},vehicleInput.current,setVehicleState,()=>{void onCamicazze.current();});
    });
    return()=>{disposed=true;game?.destroy(true);if(timer)clearTimeout(timer);element.removeEventListener('wheel',prevent);document.body.style.overflow=previous;};
  },[navigate]);
  const joystick=(e:React.PointerEvent<HTMLDivElement>)=>{
    const origin=touchOrigin.current;
    if(!origin||e.pointerId!==origin.pointerId)return;
    const vector=joystickVector(e.clientX-origin.x,e.clientY-origin.y);
    input.current.x=vector.x;input.current.y=vector.y;
    if(knob.current)knob.current.style.transform=`translate(${vector.knobX}px,${vector.knobY}px)`;
  };
  const release=(e:React.PointerEvent<HTMLDivElement>)=>{
    if(touchOrigin.current?.pointerId!==e.pointerId)return;
    touchOrigin.current=null;input.current.x=0;input.current.y=0;
    if(joystickBase.current)joystickBase.current.dataset.active='false';
    if(knob.current)knob.current.style.transform='translate(0,0)';
  };
  const beginTouch=(e:React.PointerEvent<HTMLDivElement>)=>{
    if(e.pointerType==='mouse'||touchOrigin.current||leaving)return;
    e.currentTarget.setPointerCapture(e.pointerId);
    touchOrigin.current={x:e.clientX,y:e.clientY,pointerId:e.pointerId};
    if(joystickBase.current){
      joystickBase.current.style.left=`${e.clientX}px`;joystickBase.current.style.top=`${e.clientY}px`;
      joystickBase.current.dataset.active='true';
    }
    joystick(e);
  };
  return <div className="map-home">
    <div ref={surface} className="map-surface" role="application" aria-label="Mappa esplorabile di superfluo" onPointerDown={beginTouch} onPointerMove={joystick} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release} />
    <h1 className="map-brand">superfluo</h1>
    <Button variant="ghost" className="map-cart" onClick={openCart} aria-label={`Carrello (${count})`}><ShoppingBag size={18} strokeWidth={1.5}/><span>carrello ({count})</span></Button>
    {vehicleState!=='hidden'&&<Button className="map-vehicle-control" onClick={()=>{vehicleInput.current.toggle=true;}}>{vehicleState==='riding'?<LogOut size={18}/>:<Car size={18}/>} {vehicleState==='riding'?'scendi':'sali'}</Button>}
    <div aria-hidden="true">{BUILDINGS.map((b,i)=><div key={b.route} ref={el=>{signs.current[i]=el;}} className={`map-sign ${b.route==='/shop'?'map-sign-shop':''} ${b.route==='/privacy'?'map-sign-privacy':''}`} style={{visibility:'hidden'}}>{b.name}</div>)}</div>
    <div className="map-legend"><div className="map-arrows" aria-hidden="true"><span><ArrowUp size={14}/></span><span><ArrowLeft size={14}/></span><span><ArrowDown size={14}/></span><span><ArrowRight size={14}/></span></div><span>Muoviti con le frecce</span></div>
    <div ref={joystickBase} className="map-joystick" aria-hidden="true" data-active="false"><div ref={knob} className="map-knob"/></div>
    {prize&&<div className="map-prize" role="dialog" aria-label="Sconto camicazze">
      <p className="map-prize-title">hai investito il camicazze</p>
      {prize==='login'?<><p>hai vinto il <strong>{pct}% di sconto</strong>. accedi o registrati per tenerlo: lo usi quando vuoi, una volta.</p>
        <div className="map-prize-actions"><Button asChild><Link to="/login">accedi</Link></Button><Button asChild variant="outline"><Link to="/register">registrati</Link></Button></div></>
      :prize==='already'?<p>lo sconto del {pct}% è già sul tuo account. ne puoi avere uno solo.</p>
      :<p>il <strong>{pct}% di sconto</strong> è sul tuo account: lo trovi già applicato nel carrello, usalo quando vuoi.</p>}
      <button className="map-prize-close" onClick={()=>setPrize(null)}>chiudi</button>
    </div>}
    <div className={`map-curtain ${leaving?'map-curtain-active':''}`} />
  </div>;
}
