import assert from 'node:assert/strict';
import {classifySolarDiscs,exactSolarCone,solarLimbRays} from './js/solar-geometry.mjs';
assert.equal(classifySolarDiscs(1,1.2,0),'total');assert.equal(classifySolarDiscs(1,.8,0),'annular');assert.equal(classifySolarDiscs(1,1.2,.4),'partial');assert.equal(classifySolarDiscs(1,1.2,2.3),'none');
assert.equal(classifySolarDiscs(1,1.2,.199),'total');assert.equal(classifySolarDiscs(1,1.2,.201),'partial');
const M={dist:(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),sub:(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z}),add:(a,b)=>({x:a.x+b.x,y:a.y+b.y,z:a.z+b.z}),mul:(a,k)=>({x:a.x*k,y:a.y*k,z:a.z*k}),unit:a=>{const n=Math.hypot(a.x,a.y,a.z);return{x:a.x/n,y:a.y/n,z:a.z/n};}};
const cone=exactSolarCone(M,{x:-2,y:0,z:0},.3,{x:-10,y:0,z:0},1);
for(const [f,sign] of [[cone.umbraRadiusAt,-1],[cone.penumbraRadiusAt,1]]){const intercept=f(0),slope=f(1)-intercept,denom=Math.sqrt(1+slope*slope);assert(Math.abs(intercept/denom-.3)<1e-12);assert(Math.abs(Math.abs(intercept-slope*8)/denom-1)<1e-12);assert.equal(Math.sign(slope),sign);}
assert(cone.umbraRadiusAt(cone.umbraLength+1)<0);console.log('PASS apparent-disc classification, inner-contact boundaries, exact finite-sphere tangent lines and signed antumbra.');

M.dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const sun={x:-200,y:0,z:0},receiver={x:0,y:0,z:0};
for(const distance of [3.45,4.6,5.75]){
 const origin={x:-distance,y:0,z:0},cone=exactSolarCone(M,origin,.36,sun,18);
 const rays=solarLimbRays(M,{origin,cone,model:{SUN:sun},receiver,length:distance+2},{x:.8,y:.5,z:.3});
 assert.equal(rays.length,4);
 for(const ray of rays){
  const direction=M.unit(M.sub(ray.end,ray.sun));
  for(const [center,contact,radius] of [[sun,ray.sun,18],[origin,ray.moon,.36]]){
   assert(Math.abs(M.dist(center,contact)-radius)<1e-10);
   assert(Math.abs(M.dot(M.sub(contact,center),direction))<1e-10);
  }
  assert(Math.abs(M.dist(ray.end,receiver)-1)<1e-10);
  assert(ray.end.x<0);
 }
}
console.log('PASS four limiting rays tangent to both spheres and terminating on the sunward surface across drag distances.');