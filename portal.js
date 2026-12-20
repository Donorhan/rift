// Use the mean cone profile so the animated plasma cannot kill a stationary observer.
export function touchesBack(p,eye,world,radius){
  const depth=world?p.z:-p.z
  if(depth<0 || depth>3.45+radius)return false
  const width=.055+1.96*Math.max(0,1-depth/3.45)**1.37
  return Math.hypot(p.x,p.y-eye)<width+radius
}
