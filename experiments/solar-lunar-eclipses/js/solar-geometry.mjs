// Finite apparent discs at one observer. Status is independent of display colors.
export function classifySolarDiscs(sunR,moonR,separation){
 if(separation>=sunR+moonR)return 'none';
 if(moonR>=sunR&&separation<=moonR-sunR)return 'total';
 if(sunR>moonR&&separation<=sunR-moonR)return 'annular';
 return 'partial';
}
export function exactSolarCone(M,center,radius,sun,sunRadius){
 const distance=M.dist(center,sun),axis=M.unit(M.sub(center,sun)),difference=sunRadius-radius,sum=sunRadius+radius;
 const innerSlope=difference/Math.sqrt(distance*distance-difference*difference),outerSlope=sum/Math.sqrt(distance*distance-sum*sum),innerIntercept=radius*distance/Math.sqrt(distance*distance-difference*difference),outerIntercept=radius*distance/Math.sqrt(distance*distance-sum*sum),umbraLength=distance*radius/difference;
 return {axis,sourceRadius:radius,umbraLength,umbraApex:M.add(center,M.mul(axis,umbraLength)),penumbraApex:M.add(center,M.mul(axis,-distance*radius/sum)),umbraHalfAngle:Math.asin(difference/distance),penumbraHalfAngle:Math.asin(sum/distance),umbraRadiusAt:t=>innerIntercept-innerSlope*t,penumbraRadiusAt:t=>outerIntercept+outerSlope*t};
}

// A section through the aligned shadow axis, perpendicular to the viewing plane's
// projected axis. Both generator pairs use the same signed radii as the cone mesh.
export function solarLimbRays(M,scene,front){
 const {origin,cone,model,receiver}=scene,axis=cone.axis;
 const normal=M.unit({x:front.y*axis.z-front.z*axis.y,y:front.z*axis.x-front.x*axis.z,z:front.x*axis.y-front.y*axis.x});
 const sunDistance=M.dist(model.SUN,origin),rays=[];
 for(const [kind,radiusAt] of [['umbra',cone.umbraRadiusAt],['penumbra',cone.penumbraRadiusAt]]){
  const radius=radiusAt(0),slope=radiusAt(1)-radius,denom=1+slope*slope;
  // Axial coordinates of the two tangencies on the Sun and Moon.
  const sunT=(-sunDistance-slope*radius)/denom,moonT=-slope*radius/denom;
  for(const side of [-1,1]){
   const point=t=>M.add(origin,M.add(M.mul(axis,t),M.mul(normal,side*(radius+slope*t))));
   const start=point(0),direction=M.add(axis,M.mul(normal,side*slope)),offset=M.sub(start,receiver);
   const along=M.dot(offset,direction),disc=along*along-denom*(M.dot(offset,offset)-1);
   const endT=disc>=0?(-along-Math.sqrt(disc))/denom:scene.length;
   rays.push({kind,sun:point(sunT),moon:point(moonT),end:point(endT)});
  }
 }
 return rays;
}

// Compare the whole cone with the unit Earth, independent of camera orientation.
export function solarDragLimits(M,scene,currentScale=1){
 const moon=M.unit(scene.origin),baseDistance=M.len(scene.origin)/currentScale;
 const {SUN,SUN_R,MOON_R}=scene.model;
 function footprint(percent){
  const origin=M.mul(moon,baseDistance*percent/100),cone=exactSolarCone(M,origin,MOON_R,SUN,SUN_R);
  const toEarth=M.mul(origin,-1),depth=M.dot(toEarth,cone.axis);
  const offset=M.len(M.sub(toEarth,M.mul(cone.axis,depth)));
  const slope=cone.penumbraRadiusAt(1)-cone.penumbraRadiusAt(0);
  // Greatest perpendicular distance from Earth center to a penumbral generator.
  const outer=(offset+cone.penumbraRadiusAt(depth))/Math.hypot(1,slope);
  const surfaceDepth=depth-Math.sqrt(Math.max(0,1-offset*offset));
  return {outer,core:cone.umbraRadiusAt(surfaceDepth)/MOON_R};
 }
 let min=100,max=100;
 // The near reference shows a core about one quarter the Moon's diameter.
 while(min>60 && footprint(min-1).core<=.25)min--;
 // The far reference shows a small antumbra (~11% of the lunar diameter).
 // An annular preset can already start with a wider antumbra.
 const limitCore=footprint(100).core>-.11;
 while(max<112){
  const next=footprint(max+1);
  if(next.outer>=1 || (limitCore && next.core<-.11))break;
  max++;
 }
 return {min:min/100,max:max/100};
}
