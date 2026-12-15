const airStyles={
 airport:{color:'#00606b',weight:.45,fillOpacity:.14},
 zero:{color:'#493584',weight:.6,fillOpacity:.27},
 special:{color:'#a84c00',weight:3,dashArray:'3 5',fillOpacity:.13},
 security:{color:'#bb005b',weight:2.5,fillOpacity:.24}
}
function containsAir(feature,point){
 const g=feature.geometry
 return (g.type==='Polygon'?[g.coordinates]:g.coordinates).some(poly=>poly.filter(r=>inside(r,point.lng,point.lat)).length%2)
}
// 0 ft AGL grid cells and security zones; slopes inside score zero while the FAA layer is on.
let blockers=[]
const blockerNames={zero:'FAA 0 ft grid',security:'FAA security zone'}
function blockedBy(l){
 if(!$('air').checked)return ''
 const hit=blockers.find(b=>l.lng>=b.box[0]&&l.lng<=b.box[2]&&l.lat>=b.box[1]&&l.lat<=b.box[3]&&containsAir(b.feature,l))
 return hit?blockerNames[hit.feature.properties.kind]:''
}
function blockMask(c){
 if(!$('air').checked||!blockers.length)return null
 const x0=c.x*256,y0=c.y*256,nw=map.unproject([x0,y0],c.z),se=map.unproject([x0+256,y0+256],c.z)
 const hits=blockers.filter(b=>b.box[0]<=se.lng&&b.box[2]>=nw.lng&&b.box[1]<=nw.lat&&b.box[3]>=se.lat)
 if(!hits.length)return null
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
 canvas.width=canvas.height=256
 for(const {feature:{geometry:g}} of hits){
  ctx.beginPath()
  for(const poly of g.type==='Polygon'?[g.coordinates]:g.coordinates)for(const ring of poly)ring.forEach(([lng,lat],i)=>{
   const q=map.project([lat,lng],c.z);ctx[i?'lineTo':'moveTo'](q.x-x0,q.y-y0)
  })
  ctx.fill('evenodd')
 }
 const alpha=ctx.getImageData(0,0,256,256).data,mask=new Uint8Array(65536)
 for(let i=0;i<65536;i++)mask[i]=alpha[i*4+3]>127
 return mask
}
function setupAir(){
 const pane=map.createPane('airspace')
 pane.style.zIndex=415
 pane.style.pointerEvents='none'
 const renderer=L.canvas({pane:'airspace'})
 const toggle=$('air'),note=$('airNote')
 let group,state='Loading FAA map…'
 function sync(){
  $('airKey').hidden=!toggle.checked
  if(group)toggle.checked?group.addTo(map):group.remove()
 }
 toggle.onchange=()=>{sync();if(blockers.length)refresh()}
 sync()
 fetch('air.json',{signal:AbortSignal.timeout(15000)}).then(r=>r.json()).then(data=>{
  if(!data.features?.length)throw Error()
  group=L.geoJSON(data,{renderer,interactive:false,style:f=>airStyles[f.properties.kind]})
  blockers=data.features.filter(f=>blockerNames[f.properties.kind]).map(feature=>{
   const g=feature.geometry,pts=(g.type==='Polygon'?[g.coordinates]:g.coordinates).flat(2),xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1])
   return {feature,box:[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]}
  }).sort((a,b)=>(b.feature.properties.kind==='security')-(a.feature.properties.kind==='security'))
  sync()
  if(blockers.length)refresh()
  note.textContent=state=''
 }).catch(()=>{note.textContent=state='FAA layer unavailable. Reload to retry.'})
 return (point,div)=>{
  const hits=new Set()
  if(group)group.eachLayer(layer=>{
   if(layer.getBounds().contains(point)&&containsAir(layer.feature,point))hits.add(layer.feature.properties.label)
  })
  const section=document.createElement('section')
  section.innerHTML='<b>FAA airspace · Dec 12, 2026</b>'
  for(const text of hits.size?[...hits].reverse():[state||'No mapped match. Other restrictions may apply.']){
   const p=document.createElement('div')
   p.textContent=text
   section.append(p)
  }
  section.insertAdjacentHTML('beforeend','<div>Not flight clearance. Check <a href="https://www.faa.gov/uas/getting_started/b4ufly" target="_blank" rel="noopener">B4UFLY</a> and <a href="https://tfr.faa.gov/" target="_blank" rel="noopener">TFRs</a>.</div><hr><b>Ground access</b>')
  div.append(section)
 }
}
