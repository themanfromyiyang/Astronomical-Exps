// Ideal two-body teaching model; constants and approximations: docs/ORBIT_REVIEW_20261112.md.
export const MODEL={MU:1,R0:1.001,SURFACE:1,KM_PER_UNIT:7.9,V_CIRC_KM:7.9,V_ESC:7.9*Math.sqrt(2/1.001),R_FAR:9,EARTH_ORBIT_KM:29.78};
export const GEARS=[
 {v:4.5,name:'低速发射',result:'落回地面',note:'速度不足，炮弹落回地面。'},
 {v:7.9,name:'第一宇宙速度',result:'环绕地球',note:'近地环绕的理想参考速度。'},
 {v:11.2,name:'第二宇宙速度',result:'逃离地球',note:'逃离地球，仍受太阳引力束缚。'},
 {v:16.7,name:'第三宇宙速度',result:'逃离太阳系',note:'顺地球公转方向出发，利用地球公转速度。'}
];
function conic(v,r0=MODEL.R0,unit=MODEL.KM_PER_UNIT,surface=1){const v0=v/unit,eps=v0*v0/2-1/r0,h=r0*v0,p=h*h,e=Math.abs(v0*v0*r0-1),peri=p/(1+e),apo=e<1?p/(1-e):Infinity;return{vKm:v,v:v0,eps,h,p,e,peri,apo,u:v0*v0*r0,r0,unit,surface,kind:eps>=0?'open':peri>=surface-1e-12?'closed':'impact',a:eps<0?-1/(2*eps):Infinity};}
export const model=(v,height=null)=>conic(v,height===null?MODEL.R0:1+height/6371000);
export function sampleConic(m,far=9){
 const at=u=>{const theta=m.u>1?u:Math.PI-u,r=m.p/(1+m.e*Math.cos(theta));return{x:r*Math.sin(u),y:r*Math.cos(u),r};};let end=2*Math.PI;
 if(m.kind==='open'){const c=Math.max(-1,Math.min(1,(m.p/far-1)/m.e));end=m.u>1?Math.acos(c):Math.PI-Math.acos(c);}
 if(m.kind==='impact'){const c=Math.max(-1,Math.min(1,(m.p/m.surface-1)/m.e));end=m.u>1?Math.acos(c):Math.PI-Math.acos(c);}
 const pts=[],count=m.kind==='closed'?720:480;let elapsed=0;for(let i=0;i<=count;i++){const q=at(end*i/count);if(i){const prev=pts.at(-1);elapsed+=Math.abs(prev.x*q.y-prev.y*q.x)/m.h;}pts.push({...q,time:elapsed});}
 return{m,pts,duration:elapsed,closure:Math.hypot(pts[0].x-pts.at(-1).x,pts[0].y-pts.at(-1).y),endR:pts.at(-1).r};
}
export const pathOf=(v,far=MODEL.R_FAR,height=null)=>sampleConic(model(v,height),far);
// Flat-ground teaching view: constant gravity and no air resistance.
const GROUND_GRAVITY=9.81;
export function groundPath(m,height){
 const duration=Math.sqrt(2*height/GROUND_GRAVITY);
 const pts=Array.from({length:121},(_,i)=>{
  const fraction=i/120,time=fraction*duration;
  return {x:m.vKm*time,y:0,r:1+(m.r0-1)*(1-fraction**2),time};
 });
 return {m,pts,duration};
}
export const projectGroundDistance=km=>1050*km/(7.9*Math.sqrt(2*100000/GROUND_GRAVITY));
export function solarPath(v,far=3,height=null){const escape=height===null?MODEL.V_ESC:MODEL.KM_PER_UNIT*Math.sqrt(2/(1+height/6371000));if(v<escape)return null;const excess=Math.sqrt(v*v-escape**2),heliocentric=MODEL.EARTH_ORBIT_KM+excess,m=conic(heliocentric,1,MODEL.EARTH_ORBIT_KM,0);return{...sampleConic(m,far),excess,heliocentric};}
// The 16.7 preset represents the rounded critical speed. In the solar frame
// its limiting trajectory is a parabola with perihelion at Earth's orbit.
export function criticalSolarPath(far){
 const model=conic(Math.SQRT2*MODEL.EARTH_ORBIT_KM,1,MODEL.EARTH_ORBIT_KM,0);
 return sampleConic({...model,kind:'open',eps:0,e:1,p:2,h:Math.SQRT2,a:Infinity},far);
}
export function positionAt(path,fraction){const target=Math.max(0,Math.min(1,fraction))*path.duration,pts=path.pts;let lo=0,hi=pts.length-1;while(lo+1<hi){const mid=(lo+hi)>>1;if(pts[mid].time<target)lo=mid;else hi=mid;}const a=pts[lo],b=pts[hi],u=(target-a.time)/(b.time-a.time||1);return{x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u,r:a.r+(b.r-a.r)*u,index:hi};}
