const $=id=>document.getElementById(id),w={},bounds=L.latLngBounds([[32.5,-117.61],[33.56,-115.96]])
let timer,land,areas=[],failed=false,landDone=false,countiesDone=false
// Explanations shown by each slider's (i) button.
const scoreNote='<p><b>How the score works:</b> each spot gets a direction, slope and relief factor from 0 to 1. The score is all three multiplied together, so a spot must do well on every one to be a full match. Flat ground always scores zero.</p>'
const info={
 wind:'<p>The compass direction the wind blows <b>from</b>: 0° north, 90° east, 180° south, 270° west. The buttons below set the eight main directions.</p><p>Slope Finder looks for windward slopes, the faces that point into this wind, where air is pushed upward. Each slope\'s facing direction is compared with this setting, and relief is measured looking toward this direction.</p>'+scoreNote,
 tol:'<p>How far a slope\'s facing direction can differ from the wind direction and still count fully. The facing direction (aspect) is the compass direction the ground points downhill, estimated from the elevation data.</p><p>Within the tolerance the direction factor is 100%. Beyond it the factor falls steadily and reaches zero 45° past the limit. For example, with wind from 270° and a 35° tolerance, slopes facing 235°–305° score fully, and a slope facing 200° gets about 22%.</p><p>A larger tolerance finds more slopes, including ones the wind strikes at an angle.</p>'+scoreNote,
 height:'<p>How far the ground must drop away in front of a spot, looking into the wind. From each spot the map steps upwind as far as the <b>Windward distance</b> and finds the greatest height of the spot above the terrain along that line.</p><p>Relief at or above this value gets full credit. Less relief scores proportionally, so half the minimum gives 50%. More relief usually means a taller, stronger band of lift. Trees, buildings and other obstructions are not considered.</p>'+scoreNote,
 low:'<p>The gentlest slope that counts fully, in degrees. Slope is the steepness of the ground, calculated from the USGS elevation grid (about 30 m spacing, so short cliffs and small bumps are smoothed out).</p><p>Slopes gentler than this lose credit steadily and score zero 15° below the limit. Gentle slopes deflect less air upward.</p><p>There is no maximum: steeper ground always counts fully.</p>'+scoreNote,
 range:'<p>How far upwind the map looks from each spot when measuring relief, in feet along the wind direction.</p><p>A longer distance can reach a lower valley floor and find more relief, but may give credit for terrain too far away to shape the lift at your launch. A shorter distance focuses on the slope right in front of you.</p>'+scoreNote,
 buffer:'<p>How close to a building a spot can be and still be scored. Any terrain cell with a building in it, or within this many meters of one, scores zero and shows red. At 0 m only cells that contain a building are ruled out.</p><p>Buildings come from Overture Maps, which combines OpenStreetMap, Microsoft, Google and Esri building outlines. Some sheds, barns and new construction are missing, so always check the ground yourself. Terrain cells are about 30 m across, so one house can rule out a whole cell.</p>'+scoreNote,
 opacity:'<p>How strongly the score colors are drawn on the map. On <b>Topo maps</b> the colors are blended with the shaded relief and contour lines. On <b>Satellite</b> they are drawn over the imagery with this transparency.</p><p>This changes only the display, not any scores. Lower it to see more of the terrain or imagery underneath.</p>'
}
$('infoClose').onclick=()=>$('infoBox').close()
$('infoBox').onclick=e=>{if(e.target===$('infoBox'))$('infoBox').close()}
$('controls').addEventListener('click',e=>{
 const b=e.target.closest('button.info');if(!b)return
 e.preventDefault()
 $('infoTitle').textContent=b.dataset.title;$('infoText').innerHTML=info[b.dataset.info];$('infoBox').showModal()
})
// No maximum slope: 90° means steep ground is never penalized.
w.high=90
// Index of the compass button (N, NE … NW) closest to the wind slider; scoring uses the exact slider value.
const nearestWind=()=>Math.round(w.wind/45)%8
for(let [id,title,min,max,val,unit,step] of [['wind','Wind from',0,359,270,'°'],['tol','Aspect tolerance',0,90,35,'°'],['height','Minimum relief',10,800,150,' ft',10],['low','Minimum slope',1,60,20,'°'],['range','Windward distance',300,3600,1500,' ft',100],['buffer','Building buffer',0,200,20,' m',5],['opacity','Overlay opacity',0,100,65,'%']]){
 if(Number.isFinite(saved[id])&&saved[id]>=min&&saved[id]<=max)val=saved[id]
 w[id]=val
 $('controls').insertAdjacentHTML('beforeend','<label>'+title+'<button type=button class=info data-info='+id+' data-title="'+title+'" aria-label="About '+title+'">i</button><output id=o'+id+'>'+val+unit+'</output><input type=range id='+id+' min='+min+' max='+max+' step='+(step||1)+' value='+val+'></label>')
 $(id).oninput=()=>{
 w[id]=+$(id).value
 $('o'+id).textContent=w[id]+unit
 document.querySelectorAll('nav button').forEach((b,i)=>b.classList.toggle('on',nearestWind()===i))
 refresh()
 }
 if(id==='wind'){
 let nav=document.createElement('nav');$('controls').append(nav)
 'N NE E SE S SW W NW'.split(' ').forEach((s,i)=>{let b=document.createElement('button');b.textContent=s;b.className=nearestWind()===i?'on':'';b.onclick=()=>{$('wind').value=i*45;$('wind').oninput()};nav.append(b)})
 }
}
const map=L.map('map',{minZoom:9,maxZoom:16,maxBounds:bounds.pad(.35),preferCanvas:true,closePopupOnClick:false}).fitBounds(bounds)
// A shared link (?at=lat,lng) zooms to that spot; its popup opens once the data it needs has loaded.
const shared=(new URLSearchParams(location.search).get('at')||'').split(',').map(Number)
const sharedSpot=shared.length===2&&shared.every(Number.isFinite)&&bounds.pad(.35).contains(shared)?L.latLng(shared):null
if(sharedSpot)map.setView(sharedSpot,14)
else if(Array.isArray(saved.view)&&saved.view.length===3&&saved.view.every(Number.isFinite))map.setView([saved.view[0],saved.view[1]],saved.view[2])
L.control.scale().addTo(map)
map.attributionControl.setPrefix('Leaflet · USGS 3DEP / PAD-US')
const cache=new Map()
function report(){
 // Only shown on first load or when terrain is missing; recalculating shows nothing so the sidebar never shifts.
 $('status').innerHTML=failed?'Missing terrain. <button onclick="location.reload()">Retry</button>':''
}
function refresh(){map.closePopup();clearTimeout(timer);timer=setTimeout(()=>grid.redraw(),180)}
$('only').onchange=refresh
const grid=new (L.GridLayer.extend({createTile(c,done){
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d'),name=[c.z,c.x,c.y].join('-')+'.png'
 canvas.width=canvas.height=256
 let d=40075016.69/256/2**c.z/Math.cosh(Math.PI*(1-2*(c.y+.5)/2**c.z)),o=options(w,d)
 function paint(h){
 let pixels=ctx.createImageData(256,256),p=pixels.data,sat=$('base').value==='sat',zero=blockMask(c)
 for(let y=0,j=0;y<256;y++)for(let x=0;x<256;x++,j+=4){
 let i=(y+44)*344+x+44,v=assess(h,i,d,o)
 if(!v)continue
 let {e,n,score:s}=v
 if(zero&&zero[y*256+x])s=0
 if(h.bld[i]<=w.buffer)s=0
 let b=198+85*(e-n)/Math.hypot(1,e,n),t=o.opacity/100
 if(Math.floor(h[i]/100)!==Math.floor(h[i-1]/100)||Math.floor(h[i]/100)!==Math.floor(h[i-344]/100))b*=.78
 if(h[i]<=0&&v.slope===0)continue
 if($('only').checked&&s<1)t=0
 let k=Math.min(1,s*2),g=s===1?1:Math.min(.77,Math.max(0,s*2-1))
 if(sat){p[j]=224+31*k-255*g;p[j+1]=63+141*k-51*g;p[j+2]=53+36*g;p[j+3]=255*t;continue}
 p[j]=b*(1-t)+t*(224+31*k-255*g)
 p[j+1]=(b+6)*(1-t)+t*(63+141*k-51*g)
 p[j+2]=(b-6)*(1-t)+t*(53+36*g);p[j+3]=255
 }
 ctx.putImageData(pixels,0,0);done(null,canvas)
 }
 if(cache.has(name))requestAnimationFrame(()=>paint(cache.get(name)))
 else{
 let img=new Image(),timeout=setTimeout(()=>img.onerror(),15000)
 img.onerror=()=>{clearTimeout(timeout);img.onload=null;failed=true;done(Error(),canvas);report()}
 img.onload=()=>{clearTimeout(timeout);let a=document.createElement('canvas');a.width=a.height=344;let q=a.getContext('2d');q.drawImage(img,0,0)
 let p=q.getImageData(0,0,344,344).data,h=new Float32Array(344*344),bld=new Uint8Array(344*344)
 // Red and green hold height; blue holds meters to the nearest building (0 = in the cell, 255 = 255 m or more).
 for(let i=0;i<h.length;i++){let v=p[i*4]*256+p[i*4+1];h[i]=v?(v-1000)/2:NaN;bld[i]=p[i*4+2]}
 h.bld=bld
 if(cache.size>100)cache.delete(cache.keys().next().value)
 cache.set(name,h);paint(h)}
 img.src=name
 }
 return canvas
}}))({bounds,minNativeZoom:10,maxNativeZoom:12,noWrap:true})
grid.on('load',report).addTo(map)
map.on('zoomend',report)
const imagery=L.tileLayer('https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}',{maxZoom:16,zIndex:0,attribution:'Imagery: USGS The National Map'})
$('base').onchange=()=>{if($('base').value==='sat')imagery.addTo(map);else imagery.remove();refresh()}
if($('base').value==='sat')imagery.addTo(map)
const towns=L.layerGroup().addTo(map)
const metrics=document.createElement('canvas').getContext('2d')
metrics.font='bold 14px system-ui'
function drawTowns(){
 towns.clearLayers()
 const zoom=map.getZoom()
 metrics.font='bold 14px system-ui'
 const labels=townLayout(zoom,(lat,lng)=>map.project([lat,lng],zoom),name=>metrics.measureText(name).width)
 for(const {name,lat,lng,width,offset} of labels){
  const label=document.createElement('span')
  label.textContent=name
  const icon=L.divIcon({className:'town',html:label,iconSize:[width,20],iconAnchor:[width/2-offset,10]})
  L.marker([lat,lng],{interactive:false,keyboard:false,icon}).addTo(towns)
 }
}
drawTowns()
map.on('zoomend',drawTowns)
const codes={OA:'Open',RA:'Restricted',XA:'Closed',UK:'Unknown'}
fetch('land.json',{signal:AbortSignal.timeout(20000)}).then(r=>r.json()).then(data=>{
 land=L.geoJSON(data,{interactive:false,style:f=>({color:({OA:'#0058cd',RA:'#9820cc',XA:'#171722'})[f.properties.Pub_Access]||'#888',weight:1.4,fillOpacity:.16}),onEachFeature:(f,l)=>areas.push(l)})
 $('access').onchange()
}).catch(()=>{$('key').textContent='Access unavailable. Reload to retry.'}).finally(()=>landDone=true)
$('access').onchange=()=>{if(land)$('access').checked?land.addTo(map):land.remove()}
// California state border (coast and Mexico border), always shown.
const statePane=map.createPane('statePane')
statePane.style.zIndex=422
statePane.style.pointerEvents='none'
fetch('state.json',{signal:AbortSignal.timeout(15000)}).then(r=>r.json()).then(data=>{
 L.geoJSON(data,{pane:'statePane',interactive:false,style:{color:'#000',weight:2,opacity:1}}).addTo(map)
}).catch(()=>{})
const cityPane=map.createPane('cityPane')
cityPane.style.zIndex=420
cityPane.style.pointerEvents='none'
// City outlines are optional, but the data always loads so tapped points can show city rules.
let cities,cityFailed=false
$('cities').onchange=()=>{
 $('cityError').hidden=!(cityFailed&&$('cities').checked)
 if(cities)$('cities').checked?cities.addTo(map):cities.remove()
}
fetch('cities.json',{signal:AbortSignal.timeout(15000)}).then(r=>r.json()).then(data=>{
 cities=L.geoJSON(data,{pane:'cityPane',interactive:false,style:{color:'#1b2a4e',weight:2,dashArray:'7 4',fill:false}})
 $('cities').onchange()
}).catch(()=>{cityFailed=true;$('cities').onchange()})
// Unincorporated points fall back to the county name.
let counties
fetch('counties.json',{signal:AbortSignal.timeout(15000)}).then(r=>r.json()).then(data=>{counties=L.geoJSON(data)}).catch(()=>{}).finally(()=>countiesDone=true)
function within(group,l){
 const names=[]
 if(group)group.eachLayer(layer=>{
  const {geometry:g,properties:{name}}=layer.feature
  if(layer.getBounds().contains(l)&&(g.type==='Polygon'?[g.coordinates]:g.coordinates).some(poly=>poly.filter(r=>inside(r,l.lng,l.lat)).length%2))names.push(name)
 })
 return names
}
// Places with a section on rules.html.
const ruleAnchors={'San Diego County':'san-diego-county-government'}
const ruleCities=['Carlsbad','Chula Vista','Coronado','Del Mar','El Cajon','Encinitas','Escondido','Imperial Beach','La Mesa','Lemon Grove','National City','Oceanside','Poway','San Diego','San Marcos','Santee','Solana Beach','Vista']
function inspectCity(l,div){
 let names=within(cities,l)
 if(!names.length)names=within(counties,l)
 if(!names.length)return
 const section=document.createElement('section')
 section.innerHTML='<b>Government Restrictions</b>'
 for(const name of names){
  // Cities read "City of Carlsbad"; counties already end in "County".
  const place=/ County$/.test(name)?name:'City of '+name,line=document.createElement('div')
  const anchor=ruleAnchors[name]||(ruleCities.includes(name)&&name.toLowerCase().replace(/[^a-z0-9]+/g,'-'))
  if(anchor){const a=document.createElement('a');a.href='rules.html#'+anchor;a.target='_blank';a.rel='noopener';a.textContent=place+' RC Aircraft Rules';line.append(a)}
  else line.textContent=place
  section.append(line)
 }
 div.append(section,document.createElement('hr'))
}
function inside(r,x,y){
 let hit=false
 for(let i=0,j=r.length-1;i<r.length;j=i++){
 let [a,b]=r[i],[c,d]=r[j]
 if((b>y)!=(d>y)&&x<(c-a)*(y-b)/(d-b)+a)hit=!hit
 }
 return hit
}
const inspectAir=setupAir()
function showSpot(l,pin){
 let z=Math.max(10,Math.min(12,map.getZoom())),p=map.project(l,z).floor(),x=p.x>>8,y=p.y>>8,h=cache.get([z,x,y].join('-')+'.png'),d=40075016.69/256/2**z/Math.cosh(Math.PI*(1-2*(y+.5)/2**z))
 let idx=(p.y%256+44)*344+p.x%256+44,v=h&&assess(h,idx,d,options(w,d)),div=document.createElement('div'),zero=v&&blockedBy(l)
 const near=h?h.bld[idx]:255,nearText=near===0?'Building in this cell':near===255?'Nearest building 255+ m':'Nearest building '+near+' m'
 if(v&&!zero&&near<=w.buffer)zero=near?'building within '+w.buffer+' m':'building'
 if(zero)v.score=0
 // Google Earth 3D view: ground altitude in meters, camera 1.2 km away, tilted 70°, facing into the wind.
 const earth='https://earth.google.com/web/@'+l.lat.toFixed(6)+','+l.lng.toFixed(6)+','+Math.round(v?v.a*.3048:0)+'a,1200d,35y,'+w.wind+'h,70t,0r'
 div.innerHTML='<div style="white-space:nowrap"><b>'+l.lat.toFixed(5)+', '+l.lng.toFixed(5)+'</b><a class=gmaps target="_blank" rel="noopener" href="'+earth+'">Google Earth</a><a class=gmaps target="_blank" rel="noopener" href="https://maps.google.com/?q='+l.lat+','+l.lng+'">Google Maps</a></div>'+(v?'Score '+Math.floor(v.score*100)+'%'+(zero?' ('+zero+')':'')+' · '+Math.round(v.a)+' ft elevation<br>Slope '+v.slope.toFixed(1)+'° · Aspect '+(v.slope?Math.round(v.aspect)%360+'°':'—')+'<br>Windward relief '+Math.round(v.r)+' ft<br>'+nearText:'Terrain unavailable')+'<hr>'
 inspectCity(l,div)
 inspectAir(l,div)
 let hits=new Set()
 for(let a of areas)if(a.getBounds().contains(l)){
 let {geometry:g,properties:b}=a.feature
 if((g.type==='Polygon'?[g.coordinates]:g.coordinates).some(poly=>poly.filter(r=>inside(r,l.lng,l.lat)).length%2))hits.add((codes[b.Pub_Access]||'Unknown')+' · '+b.MngNm_Desc+' · '+b.Unit_Nm)
 }
 div.insertAdjacentHTML('beforeend','<hr><b>Ground Access</b>')
 for(let s of hits.size?hits:['Access unknown']){let line=document.createElement('div');line.textContent=s;div.append(line)}
 div.insertAdjacentHTML('beforeend','<hr><b>Actions</b><div class=actions></div>')
 const button=document.createElement('button')
 button.className='action';button.textContent=pin?'Remove Pin':'Add Pin'
 button.onclick=()=>{if(pin){removePin(pin);map.closePopup()}else showSpot(l,addPin(l,true))}
 div.lastChild.append(button)
 // Share: reveal a link that reopens this spot, selected and ready to copy.
 const share=document.createElement('button')
 share.className='action';share.textContent='Share Location'
 share.onclick=()=>{
  share.hidden=true // hide rather than remove, so Leaflet still sees the click as inside the popup
  // Taps land exactly on terrain cell edges, so rounding can tip into the next cell. Nudge by 1e-6° until the
  // rounded point lands in the same finest (z12) cell, and so in the same cell at every zoom.
  const cell=ll=>map.project(ll,12).floor().toString(),want=cell(l)
  let at=[l.lat.toFixed(6),l.lng.toFixed(6)]
  nudge:for(const dy of [0,1,-1])for(const dx of [0,1,-1]){
   const c=[(+at[0]+dy*1e-6).toFixed(6),(+at[1]+dx*1e-6).toFixed(6)]
   if(cell(L.latLng(+c[0],+c[1]))===want){at=c;break nudge}
  }
  const url=location.origin+location.pathname+'?at='+at.join(',')
  const box=document.createElement('div');box.className='share'
  box.innerHTML='<input readonly aria-label="Link to this location"><button class=action>Copy</button>'
  const input=box.firstChild,copy=box.lastChild
  input.value=url
  input.onfocus=()=>input.select()
  copy.onclick=()=>{
   input.select()
   const done=()=>{copy.textContent='Copied';setTimeout(()=>copy.textContent='Copy',1500)}
   if(navigator.clipboard)navigator.clipboard.writeText(url).then(done,()=>{try{document.execCommand('copy');done()}catch(e){}})
   else{try{document.execCommand('copy');done()}catch(e){}}
  }
  div.append(box);input.focus();popup.update()
 }
 div.lastChild.append(share)
 // Tall enough for most points without scrolling, but never taller than the map leaves room for.
 popup=L.popup({maxWidth:340,maxHeight:Math.max(200,Math.min(420,map.getSize().y-70)),closeButton:false,offset:pin?[0,-26]:[0,7]}).setLatLng(l).setContent(div).openOn(map)
}
// A click with a popup open only closes it; the next click opens a new one.
let popup
const popupOpen=()=>popup&&map.hasLayer(popup)
function tapSpot(l,pin){if(popupOpen())map.closePopup();else showSpot(l,pin)}
map.on('click',({latlng:l})=>tapSpot(l))
// The score legend floats over the map, so hide it while a popup is open.
map.on('popupopen',()=>document.querySelector('footer').hidden=true)
map.on('popupclose',()=>document.querySelector('footer').hidden=false)
// Pinned locations, kept in this browser's localStorage.
const pins=[],pinIcon=L.divIcon({className:'',iconSize:[24,32],iconAnchor:[12,32],html:'<svg width=24 height=32 viewBox="0 0 24 32"><path d="M12 31C12 31 2 18.5 2 11.5a10 10 0 0 1 20 0C22 18.5 12 31 12 31z" fill="#1d4ed8" stroke="white" stroke-width="2"/><circle cx=12 cy=11.5 r=4 fill="white"/></svg>'})
function savePins(){try{localStorage.setItem('slopeFinderPins',JSON.stringify(pins.map(m=>{const l=m.getLatLng();return [+l.lat.toFixed(6),+l.lng.toFixed(6)]})))}catch(e){}}
function addPin(l,save){
 const marker=L.marker(l,{icon:pinIcon,title:'Pinned location',zIndexOffset:1000}).addTo(map)
 marker.on('click',()=>tapSpot(marker.getLatLng(),marker))
 pins.push(marker);if(save)savePins()
 return marker
}
function removePin(marker){marker.remove();pins.splice(pins.indexOf(marker),1);savePins()}
if(sharedSpot){
 // Wait for the spot's terrain tile, land, city, county and FAA data (up to 20 s), then open its popup once.
 const started=Date.now(),z=Math.max(10,Math.min(12,map.getZoom())),p=map.project(sharedSpot,z),key=[z,p.x>>8,p.y>>8].join('-')+'.png'
 const wait=setInterval(()=>{
  if(!(cache.has(key)&&landDone&&countiesDone&&(cities||cityFailed)&&airDone)&&Date.now()-started<20000)return
  clearInterval(wait);showSpot(sharedSpot)
  history.replaceState(null,'',location.pathname)
 },200)
}
// Locate me: ask for the device position (the browser asks permission the first time) and mark it with a
// blue dot inside a pale circle the size of the reported accuracy.
let myDot,myRing
const mePane=map.createPane('mePane');mePane.style.zIndex=610;mePane.style.pointerEvents='none'
function locateMsg(text){$('locateMsg').textContent=text;$('locateMsg').hidden=!text}
$('locate').onclick=()=>{
 $('locate').blur();locateMsg('')
 if(!navigator.geolocation)return locateMsg('This browser cannot share its location.')
 $('locate').classList.add('busy')
 navigator.geolocation.getCurrentPosition(({coords:{latitude:lat,longitude:lng,accuracy}})=>{
  $('locate').classList.remove('busy')
  const l=L.latLng(lat,lng)
  if(myDot){myDot.remove();myRing.remove()}
  myRing=L.circle(l,{pane:'mePane',radius:accuracy,interactive:false,color:'#1a73e8',weight:1,opacity:.5,fillColor:'#1a73e8',fillOpacity:.12}).addTo(map)
  myDot=L.circleMarker(l,{pane:'mePane',radius:8,interactive:false,color:'white',weight:3,fillColor:'#1a73e8',fillOpacity:1}).addTo(map)
  if(map.options.maxBounds.contains(l))map.setView(l,Math.max(map.getZoom(),13))
  else locateMsg('You are outside the area this map covers.')
 },e=>{
  $('locate').classList.remove('busy')
  locateMsg(e.code===1?'Location permission was denied. Allow it in your browser settings to use this.':'Could not get your location. Try again.')
 },{enableHighAccuracy:true,timeout:15000,maximumAge:30000})
}
try{for(const [lat,lng] of JSON.parse(localStorage.getItem('slopeFinderPins'))||[])if(Number.isFinite(lat)&&Number.isFinite(lng))addPin(L.latLng(lat,lng))}catch(e){}

// Keep roads above land shading and below town names. Neither layer captures taps.
const roadPane=map.createPane('roadPane')
roadPane.style.zIndex=425
roadPane.style.pointerEvents='none'
const roadInk=L.canvas({pane:'roadPane',padding:.25})
const lines=L.layerGroup(),badges=L.layerGroup()
let routes=[]
const streetCache=new Map()
let streetVersion=0,locals=[]
function streetData(key){
 if(!streetCache.has(key)){
  const request=fetch('streets/'+key+'.json',{signal:AbortSignal.timeout(15000)})
   .then(r=>{if(!r.ok)throw Error('Street data unavailable');return r.json()})
   .catch(err=>{streetCache.delete(key);throw err})
  streetCache.set(key,request)
 }
 return streetCache.get(key)
}
async function refreshStreets(){
 const version=++streetVersion,z=map.getZoom(),view=map.getBounds().pad(.08)
 locals=[]
 drawRoads()
 $('streetStatus').textContent=''
 if(!$('streets').checked)return
 if(z<12)return
 $('streetStatus').textContent='Loading local streets…'
 try{
  const index=await streetData('index')
  if(version!==streetVersion)return
  const keys=index.filter(key=>{
   const [x,y]=key.split('_').map(Number)
   return view.intersects([[y/10,x/10],[(y+1)/10,(x+1)/10]])
  })
  const groups=await Promise.all(keys.map(streetData))
  if(version!==streetVersion)return
  const seen=new Set()
  for(const group of groups)for(const [id,name,coords] of group){
   if(seen.has(id))continue
   seen.add(id)
   const points=coords.map(([x,y])=>L.latLng(y,x))
   if(!view.intersects(L.latLngBounds(points)))continue
   const length=points.reduce((s,p,i)=>i?s+p.distanceTo(points[i-1]):0,0)
   if(z===12&&length<1000)continue
   locals.push({name,rank:4,points,length})
  }
  $('streetStatus').textContent=z===12?'Zoom in for neighborhood streets.':''
  drawRoads()
 }catch(err){
  if(version===streetVersion)$('streetStatus').innerHTML='<button onclick="refreshStreets()">Retry local streets</button>'
 }
}
function drawRoads(){
 lines.clearLayers()
 badges.clearLayers()
 if(locals.length){
  const paths=locals.map(r=>r.points),weight=1+(map.getZoom()-12)*.45
  for(const edge of [true,false])L.polyline(paths,{renderer:roadInk,interactive:false,
   weight:weight+(edge?1.2:0),color:edge?'#535c5f':'#fff',opacity:edge?.5:.7}).addTo(lines)
 }
 const z=map.getZoom(),limit=z<10?1:z<11?2:3
 const visible=($('roads').checked?routes:[]).filter(r=>r.rank<=limit&&map.getBounds().pad(.25).intersects(r.bounds))
 for(const edge of [true,false])for(const {rank,points} of visible.slice().reverse()){
  const width=(rank===0?2.5:rank===1?1.8:1.2)*Math.min(2,2**((z-10)/6))
  L.polyline(points,{renderer:roadInk,interactive:false,weight:width+(edge?1.6:0),
   color:edge?'#485053':rank===0?'#ffca63':rank===1?'#fff2b6':'#fff',smoothFactor:.5}).addTo(lines)
 }
 const used=[],size=map.getSize()
 map.eachLayer(m=>{
  if(m.options.icon?.options.className==='town'){
   let {x,y}=map.latLngToContainerPoint(m.getLatLng())
   const {iconSize,iconAnchor}=m.options.icon.options
   used.push({x:x+iconSize[0]/2-iconAnchor[0],y,width:iconSize[0]})
  }
 })
 // Give longer named county roads first choice of label position at street scale.
 if(z>=13)for(const r of locals)if(r.length>=({13:1800,14:650,15:250}[z]||80))visible.push(r)
 const priority=r=>z>=11&&r.rank===2?-1:r.rank
 visible.sort((a,b)=>priority(a)-priority(b)||b.length-a.length)
 metrics.font='600 12px system-ui'
 for(const {name,rank,points} of visible){
  if(!name||rank===3&&z<13||rank===2&&z<11)continue
  // Major road names use the same halo style as street names, one size larger.
  const font=rank===4?'600 12px/20px system-ui':'600 14px/20px system-ui'
  metrics.font=font.replace('/20px','')
  const width=18+Math.ceil(metrics.measureText(name).width)
  const mid=Math.floor(points.length/2)
  for(let i=0;i<points.length;i++){
   const point=points[mid+(i%2?-(i+1)/2:i/2)]
   const {x,y}=map.latLngToContainerPoint(point)
   if(x<width/2+15||x>size.x-width/2-15||y<35||y>size.y-83||x<70&&y<110)continue
   if(used.some(a=>Math.abs(x-a.x)<(width+a.width)/2+22&&Math.abs(y-a.y)<38||
    name===a.name&&Math.hypot(x-a.x,y-a.y)<260))continue
   const label=document.createElement('span')
   label.textContent=name
   label.style.cssText='white-space:nowrap;font:'+font+';color:#203537;text-shadow:0 0 2px white,0 0 3px white,0 0 4px white,0 0 5px white'
   L.marker(point,{interactive:false,keyboard:false,pane:'shadowPane',icon:L.divIcon({html:label,className:'route',iconSize:[width,20]})}).addTo(badges)
   used.push({x,y,width,name})
   break
  }
 }
}
fetch('roads.json',{signal:AbortSignal.timeout(15000)}).then(r=>r.json()).then(data=>{
 routes=data.map(([rank,name,coords])=>{
  const points=coords.map(([lng,lat])=>L.latLng(lat,lng))
  const length=points.reduce((sum,p,i)=>i?sum+p.distanceTo(points[i-1]):0,0)
  return {rank,name,points,length,bounds:L.latLngBounds(points)}
 })
 drawRoads()
}).catch(()=>{$('roadError').hidden=false})

lines.addTo(map);badges.addTo(map)
map.on('moveend',refreshStreets)
$('roads').onchange=drawRoads
$('streets').onchange=refreshStreets
refreshStreets()
// Remember settings and map view between visits.
function saveSettings(){
 const c=map.getCenter(),s={view:[+c.lat.toFixed(5),+c.lng.toFixed(5),map.getZoom()],base:$('base').value}
 for(const id of ['wind','tol','height','low','range','buffer','opacity'])s[id]=w[id]
 for(const id of ['only','roads','streets','access','cities','air'])s[id]=$(id).checked
 try{localStorage.setItem('slopeFinder',JSON.stringify(s))}catch(e){}
}
document.querySelector('aside').addEventListener('input',saveSettings)
document.querySelector('aside').addEventListener('change',saveSettings)
document.querySelector('aside').addEventListener('click',saveSettings)
map.on('moveend',saveSettings)
