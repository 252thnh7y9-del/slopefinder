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
 toggle.onchange=sync
 sync()
 fetch('air.json',{signal:AbortSignal.timeout(15000)}).then(r=>r.json()).then(data=>{
  if(!data.features?.length)throw Error()
  group=L.geoJSON(data,{renderer,interactive:false,style:f=>airStyles[f.properties.kind]})
  sync()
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
