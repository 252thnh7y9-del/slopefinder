const assert=require('node:assert/strict')
eval(require('fs').readFileSync('dist/model.js','utf8'))
const h=new Float32Array(344**2),i=172*345
function run(wind){return assess(h,i,30,options({wind,tol:5,low:20,high:40,range:1500,height:150},30))}
assert.equal(run(0).score,0)
for(let a of [0,90,180,270]){
 let t=a*Math.PI/180
 for(let j=0;j<h.length;j++)h[j]=((j%344-172)*-Math.sin(t)+(Math.floor(j/344)-172)*Math.cos(t))*15+304.8
 let v=run(a)
 assert(Math.abs(v.slope-26.565)<.01&&Math.abs(v.r-750)<.01&&Math.abs(v.a-1000)<.01)
 assert.equal(v.score,1);assert.equal(run(a+27.5).score,.5);assert.equal(run((a+180)%360).score,0)
 if(!a)assert.equal(run(359).score,1)
}
h[i+1]=NaN;assert(!run(90));assert(!assess(h,0,30,options({wind:0,range:1500},30)))
