function assess(h,i,d,w){
 let a=h[i],e=(h[i+1]-h[i-1])/(2*d),n=(h[i-344]-h[i+344])/(2*d)
 let slope=Math.atan(Math.hypot(e,n))*180/Math.PI,aspect=(Math.atan2(-e,-n)*180/Math.PI+360)%360
 let diff=Math.abs(aspect-w.wind),r=0
 for(let j=1;j<=w.steps;j++){
 let t=j*w.length/w.steps,x=t*w.dx,y=t*w.dy,u=Math.floor(x),v=Math.floor(y),k=i+u+344*v
 x-=u;y-=v
 r=Math.max(r,a-((1-x)*h[k]+x*h[k+1])*(1-y)-((1-x)*h[k+344]+x*h[k+345])*y)
 }
 r/=.3048
 let taper=x=>Math.max(0,1-Math.max(0,x))
 let score=slope===0?0:taper((Math.min(diff,360-diff)-w.tol)/45)*taper(Math.max(w.low-slope,slope-w.high)/15)*Math.min(1,r/w.height)
 if(Number.isFinite(score+a+r+slope))return {a:a/.3048,slope,aspect,r,score,e,n}
}
function options(w,d){
 let t=w.wind*Math.PI/180,length=w.range*.3048/d
 return {...w,length,steps:Math.ceil(length),dx:Math.sin(t),dy:-Math.cos(t)}
}
