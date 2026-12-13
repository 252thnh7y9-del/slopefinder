// Place coastal names offshore and reserve their footprints before drawing route badges.
function townLayout(zoom,project,measure){
 const labels=[]
 for(const [name,lat,lng,min] of places){
  if(zoom<min)continue
  const width=Math.ceil(measure(name))+10
  const west=['Encinitas','Solana Beach','Carlsbad','Oceanside','Del Mar','Imperial Beach'].includes(name)
  const offset=west?-width/2-3:0
  const p=project(lat,lng),x=p.x+offset,y=p.y
  if(labels.some(a=>Math.abs(x-a.x)<(width+a.width)/2+4&&Math.abs(y-a.y)<21))continue
  labels.push({name,lat,lng,width,offset,x,y})
 }
 return labels
}
