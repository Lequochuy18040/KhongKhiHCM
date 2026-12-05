/* AirMap: visual representation only; source values remain unchanged. */
(function () {
  'use strict';
  window.createAirMap3D = function (options) {
    const container = document.getElementById('map-3d');
    const panel = document.getElementById('air3d-controls');
    const toggle = document.getElementById('air3d-toggle');
    const mode2d = document.getElementById('mode-2d');
    const factor = document.getElementById('air3d-height');
    const rotate = document.getElementById('air3d-rotate');
    let map = null, data = null, context = null, frame = null, popup = null, selected = null, active = false, lastSelection = null, baseData = null, difference = false, isolated = false, analysisSeq = 0;
    const differenceButton = document.getElementById('air3d-difference'), isolateButton = document.getElementById('air3d-isolate'), baseYear = document.getElementById('air3d-base-year'), analysisStatus = document.getElementById('air3d-analysis-status');
    const lensToggle=document.getElementById('air3d-lens-toggle'), lensRadius=document.getElementById('air3d-lens-radius'), lensLock=document.getElementById('air3d-lens-lock'), lensResult=document.getElementById('air3d-lens-result');
    let lensMarker=null, lensCenter=null, section=null, layersActive=false, layersSeq=0, layersCamera=null, morphFrame=null, rendered=null, cinematic=null;
    const layersToggle=document.getElementById('air3d-layers-toggle'), layersGap=document.getElementById('air3d-layers-gap'), layersStatus=document.getElementById('air3d-layers-status');
    const twinContainer=document.getElementById('air3d-twin-map'), twinToggle=document.getElementById('air3d-twin-toggle'), twinYear=document.getElementById('air3d-twin-year'), twinMonth=document.getElementById('air3d-twin-month'), twinLock=document.getElementById('air3d-twin-lock'), twinStatus=document.getElementById('air3d-twin-status');
    let twin=null,twinSeq=0,twinSyncing=false;
    const inspector=createSpatialInspector(pos=>{if(map)map.easeTo({center:[pos.lng,pos.lat],zoom:Math.max(map.getZoom(),11),duration:500});});

    function close() {
      stopCinematic();
      if(morphFrame)cancelAnimationFrame(morphFrame);morphFrame=null;rendered=null;layersCamera=null;
      layersSeq++;layersActive=false;layersToggle.setAttribute('aria-pressed','false');layersStatus.textContent='';
      if(section){section.destroy();section=null;}
      closeTwin();
      if(lensMarker){lensMarker.remove();lensMarker=null;} lensCenter=null; lensToggle.setAttribute('aria-pressed','false'); lensResult.replaceChildren();
      lastSelection=null; selected=null; difference=false; isolated=false; baseData=null; analysisSeq++; differenceButton.setAttribute('aria-pressed','false'); isolateButton.setAttribute('aria-pressed','false'); isolateButton.disabled=true; analysisStatus.textContent=''; inspector.hide();
      if (frame) cancelAnimationFrame(frame);
      frame = null; rotate.setAttribute('aria-pressed', 'false');
      if (popup) { popup.remove(); popup = null; }
      if (map) { map.remove(); map=null; }
      if (active) { active=false; document.body.classList.remove('air3d-active'); options.onClose(); }
      container.classList.add('hidden'); panel.classList.add('hidden');
      document.getElementById('map').style.visibility='';
      ['tool-distance','tool-area','tool-rectangle','tool-clear'].forEach(id=>document.getElementById(id).disabled=false);
      toggle.setAttribute('aria-pressed','false'); mode2d.setAttribute('aria-pressed','true');
    }
    function prepared() {
      if (!data || !context) return {type:'FeatureCollection',features:[]};
      const max = Number(context.referenceMax);
      const perUnit = Number.isFinite(max) && max > 0 ? 5000 / max : 0;
      document.getElementById('air3d-note').textContent = 'Chiều cao biểu diễn = max(giá trị, 0) × ' + fmt.num(perUnit * Number(factor.value), 2) + ' m / (' + context.unit + '). Không phải độ cao ô nhiễm. Không so sánh chiều cao giữa các thông số khác đơn vị.' + (context.mode === 'luoi' ? ' Lưới có thể là giá trị mẫu gán theo quận, không phải phép đo tại địa chỉ.' : '');
      const baseById = new Map((baseData?.features || []).map(f=>[String(context.mode==='luoi'?f.properties.id:f.properties.ma),f]));
      const features=data.features.map(f => {
        const raw=f.properties.gia_tri;
        const key=String(f.properties.ma ?? f.properties.id ?? '');
        const baseFeature=baseById.get(key), base=baseFeature?.properties?.gia_tri, compatible=!!baseFeature && JSON.stringify(baseFeature.geometry)===JSON.stringify(f.geometry), validRaw=raw !== null && raw !== undefined && raw !== '' && Number.isFinite(Number(raw)), validBase=compatible && base !== null && base !== undefined && base !== '' && Number.isFinite(Number(base));
        const valid=validRaw && (!difference || validBase), delta=valid && difference ? Number(raw)-Number(base) : null;
        const color=difference ? (delta<0?'#2b5c8a':delta>0?'#9e2f24':'#f1efe9') : context.color(raw);
        return {...f,properties:{...f.properties,air3dValid:valid,air3dHeight:valid ? (difference?Math.abs(delta):Math.max(0,Number(raw)))*perUnit*Number(factor.value) : 0,air3dColor:valid ? (color||'#d4d4d4') : '#aab1ae',air3dBase:validBase?Number(base):null,air3dDelta:delta,air3dKey:key,air3dSelected:!!selected && key===selected,air3dLift:isolated && key===selected ? Number(document.getElementById('air3d-lift').value) : 0}};
      });
      container.dataset.featureCount=String(features.length);
      container.dataset.missingCount=String(features.filter(f=>!f.properties.air3dValid).length);
      const sample=features.find(f=>f.properties.air3dValid);
      container.dataset.sampleValue=sample ? String(sample.properties.gia_tri) : '';
      container.dataset.sampleHeight=sample ? String(sample.properties.air3dHeight) : '';
      return {type:'FeatureCollection',features};
    }
    function update() { if (map && map.getSource('air-data')) { if(morphFrame)cancelAnimationFrame(morphFrame);morphFrame=null;rendered=prepared();map.getSource('air-data').setData(rendered); if(map.getLayer('missing')) map.setPaintProperty('missing','fill-color',App.PM_SCALES[context.ma] ? App.PM_MISSING : '#aab1ae'); if(map.getLayer('extrusions'))map.setFilter('extrusions',['==',['get','air3dValid'],true]); if(map.getLayer('sandbox-base')) map.setFilter('sandbox-base',isolated&&selected?['==',['get','air3dKey'],selected]:['==',['get','air3dKey'],'']); updateLens(); } }
    function animatePeriod(previousContext){
      if(!map||!map.getSource('air-data'))return;
      if(morphFrame)cancelAnimationFrame(morphFrame);morphFrame=null;
      const old=rendered,target=prepared(),duration=window.matchMedia('(prefers-reduced-motion: reduce)').matches?0:Number(document.getElementById('air3d-motion').value);
      if(!old||!duration||difference||!previousContext||previousContext.ma!==context.ma||previousContext.mode!==context.mode||Boolean(previousContext.month)!==Boolean(context.month)){rendered=target;map.getSource('air-data').setData(target);updateLens();return;}
      const oldByKey=new Map(old.features.map(f=>[f.properties.air3dKey,f]));
      const rgb=c=>{const match=/^#([0-9a-f]{6})$/i.exec(c||'');return match?[0,2,4].map(i=>parseInt(match[1].slice(i,i+2),16)):null;};
      // Geometry comparison and colour parsing are invariant during an animation.
      // Compute them once instead of serialising every polygon on every frame.
      const transitions=target.features.map(f=>{const p=f.properties,previous=oldByKey.get(p.air3dKey),prior=previous?.properties;if(!p.air3dValid||!prior?.air3dValid||JSON.stringify(previous.geometry)!==JSON.stringify(f.geometry))return null;return {height:prior.air3dHeight,from:rgb(prior.air3dColor),to:rgb(p.air3dColor)};});
      const started=performance.now();function tick(now){if(!map||!map.getSource('air-data')){morphFrame=null;return;}const t=Math.min(1,(now-started)/duration),eased=t*t*(3-2*t);const features=target.features.map((f,index)=>{const p=f.properties,transition=transitions[index];if(!transition)return f;const a=transition.from,b=transition.to,color=a&&b?'#'+a.map((v,i)=>Math.round(v+(b[i]-v)*eased).toString(16).padStart(2,'0')).join(''):p.air3dColor;return {...f,properties:{...p,air3dHeight:transition.height+(p.air3dHeight-transition.height)*eased,air3dColor:color}};});rendered={type:'FeatureCollection',features};map.getSource('air-data').setData(rendered);container.dataset.morphProgress=String(t);if(t<1)morphFrame=requestAnimationFrame(tick);else{morphFrame=null;rendered=target;}}container.dataset.morphProgress='0';morphFrame=requestAnimationFrame(tick);updateLens();
    }
    // Equirectangular local projection at the lens latitude. The study area is small;
    // objects are included when their actual polygon intersects the circle.
    function lensIntersects(geometry,center,radius){
      if(!geometry || !['Polygon','MultiPolygon'].includes(geometry.type))return false;
      const project=p=>[(p[0]-center.lng)*111195*Math.cos(center.lat*Math.PI/180),(p[1]-center.lat)*111195];
      const polygons=geometry.type==='Polygon'?[geometry.coordinates]:geometry.coordinates;
      return polygons.some(poly=>{
        let inside=false;
        for(const ring of poly){let ringInside=false;
          for(let i=0,j=ring.length-1;i<ring.length;j=i++){
            const a=project(ring[j]),b=project(ring[i]),dx=b[0]-a[0],dy=b[1]-a[1],length=dx*dx+dy*dy;
            const t=length?Math.max(0,Math.min(1,-(a[0]*dx+a[1]*dy)/length)):0;
            if(Math.hypot(a[0]+t*dx,a[1]+t*dy)<=radius)return true;
            if((a[1]>0)!==(b[1]>0) && 0 < a[0]+(b[0]-a[0])*(-a[1])/(b[1]-a[1]))ringInside=!ringInside;
          }
          if(ringInside)inside=!inside;
        }
        return inside;
      });
    }
    function updateLens(){
      if(!map||!lensCenter||!map.getSource('lens-circle')||!data||!context)return;
      const radius=Number(lensRadius.value)*1000,lat=lensCenter.lat*Math.PI/180,lon=lensCenter.lng*Math.PI/180,angular=radius/6371008.8,ring=[];
      for(let i=0;i<=96;i++){const a=i*2*Math.PI/96, y=Math.asin(Math.sin(lat)*Math.cos(angular)+Math.cos(lat)*Math.sin(angular)*Math.cos(a)),x=lon+Math.atan2(Math.sin(a)*Math.sin(angular)*Math.cos(lat),Math.cos(angular)-Math.sin(lat)*Math.sin(y));ring.push([x*180/Math.PI,y*180/Math.PI]);}
      map.getSource('lens-circle').setData({type:'Feature',geometry:{type:'Polygon',coordinates:[ring]},properties:{}});
      const hits=data.features.filter(f=>lensIntersects(f.geometry,lensCenter,radius)),values=hits.map(f=>f.properties.gia_tri).filter(v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))).map(Number);
      map.setFilter('lens-highlight',['in',['get','air3dKey'],['literal',hits.map(f=>String(f.properties.ma??f.properties.id??''))]]);
      const stats=values.length?'Trung bình '+fmt.num(values.reduce((a,b)=>a+b,0)/values.length)+' · Thấp nhất '+fmt.num(Math.min(...values))+' · Cao nhất '+fmt.num(Math.max(...values))+' '+context.unit:'Không có giá trị hợp lệ';
      lensResult.textContent=hits.length+' đối tượng giao vùng; '+values.length+' hợp lệ ('+(hits.length?Math.round(values.length/hits.length*100):0)+'%). '+stats+'. Trung bình không trọng số; '+(context.mode==='luoi'?'các ô có thể cùng giá trị gán theo quận, không phải phép đo độc lập.':'theo các đối tượng giao vùng.');
      lensResult.dataset.total=String(hits.length);lensResult.dataset.valid=String(values.length);lensResult.dataset.mean=values.length?String(values.reduce((a,b)=>a+b,0)/values.length):'';
    }
    function restoreLegend(){if(context?.legendScale)document.getElementById('legend').innerHTML=App.legendHTML(context.legendScale,context.name+' · '+context.period,context.unit);}
    function setExplodedLayers(){
      if(!map||!map.getLayer('extrusions'))return;
      const gap=layersActive?Number(layersGap.value):0,visible=id=>document.getElementById('air3d-layers-'+id).checked,opacity=id=>Number(document.getElementById('air3d-layers-'+id+'-opacity').value);
      for(const [id,mult] of [['admin',1],['grid',2]]){const layer='exploded-'+id;if(!map.getLayer(layer))continue;map.setLayoutProperty(layer,'visibility',layersActive&&visible(id)?'visible':'none');map.setPaintProperty(layer,'fill-extrusion-base',gap*mult);map.setPaintProperty(layer,'fill-extrusion-height',gap*mult+30);map.setPaintProperty(layer,'fill-extrusion-opacity',opacity(id));}
      map.setLayoutProperty('extrusions','visibility',!layersActive||visible('values')?'visible':'none');
      map.setLayoutProperty('missing','visibility',layersActive?'none':'visible');
      if(map.getLayer('exploded-missing')){map.setLayoutProperty('exploded-missing','visibility',layersActive&&visible('values')?'visible':'none');map.setPaintProperty('exploded-missing','fill-extrusion-base',gap*3);map.setPaintProperty('exploded-missing','fill-extrusion-height',gap*3+30);}
      map.setPaintProperty('extrusions','fill-extrusion-base',layersActive?['+',['get','air3dLift'],gap*3]:['get','air3dLift']);
      const style=document.getElementById('air3d-style').value;
      map.setPaintProperty('extrusions','fill-extrusion-height',style==='flat'?['+',['get','air3dLift'],gap*3]:['+',['get','air3dHeight'],['get','air3dLift'],gap*3]);
      map.setPaintProperty('extrusions','fill-extrusion-opacity',layersActive?opacity('values'):Number(document.getElementById('air3d-opacity').value));
    }
    async function loadExplodedLayers(){
      if(!map||!layersActive||!context)return;const seq=++layersSeq;layersStatus.textContent='Đang tải geometry quận/huyện và ô lưới…';
      try{const params={thong_so:context.ma,nam:Number(document.getElementById('sel-year').value),thang:context.month||undefined};const [admin,grid]=await Promise.all([API.get('/ban-do/khu-vuc',params),API.get('/ban-do/luoi',params)]);if(seq!==layersSeq||!map||!layersActive)return;map.getSource('exploded-admin').setData(admin);map.getSource('exploded-grid').setData(grid);layersStatus.textContent='Từ dưới lên: nền gốc, ranh giới quận/huyện, ô lưới, giá trị ô nhiễm. Độ nâng chỉ để biểu diễn; ảnh nền giữ nguyên vị trí, không có DEM.';setExplodedLayers();}catch(e){if(seq===layersSeq){layersActive=false;layersToggle.setAttribute('aria-pressed','false');isolateButton.disabled=!selected;layersStatus.textContent='Không tải được geometry các lớp; đã hợp nhất.';setExplodedLayers();}}
    }
    function syncTwinCamera(from,to){if(!twinLock.checked||twinSyncing||!from||!to)return;twinSyncing=true;to.jumpTo({center:from.getCenter(),zoom:from.getZoom(),pitch:from.getPitch(),bearing:from.getBearing()});twinSyncing=false;}
    function closeTwin(){twinSeq++;if(map)map.off('move',mainTwinMove);if(twin){twin.remove();twin=null;}twinContainer.hidden=true;document.body.classList.remove('air3d-twin','air3d-twin-swapped');twinToggle.setAttribute('aria-pressed','false');twinStatus.textContent='';if(map)map.resize();}
    function mainTwinMove(){syncTwinCamera(map,twin);}
    function twinFeatures(fc){const perUnit=Number(context.referenceMax)>0?5000/Number(context.referenceMax):0;return {type:'FeatureCollection',features:fc.features.map(f=>{const v=f.properties.gia_tri,valid=v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v));return {...f,properties:{...f.properties,air3dKey:String(f.properties.ma??f.properties.id??''),air3dValid:valid,air3dHeight:valid?Math.max(0,Number(v))*perUnit*Number(factor.value):0,air3dColor:valid?context.color(v):'#b0b7be'}};})};}
    async function loadTwin(){
      if(!twin||!context)return;const seq=++twinSeq,month=twinMonth.value;
      if(difference||Boolean(month)!==Boolean(context.month)){if(twin.getSource('twin-data'))twin.getSource('twin-data').setData({type:'FeatureCollection',features:[]});twinStatus.textContent='Chọn hai kỳ cùng loại (cùng là tháng hoặc cả năm), và tắt chế độ chênh lệch.';return;}
      twinStatus.textContent='Đang tải kỳ so sánh…';if(twin.getSource('twin-data'))twin.getSource('twin-data').setData({type:'FeatureCollection',features:[]});
      try{const fc=await API.get(context.mode==='luoi'?'/ban-do/luoi':'/ban-do/khu-vuc',{thong_so:context.ma,nam:Number(twinYear.value),thang:month||undefined});if(seq!==twinSeq||!twin)return;const source=twin.getSource('twin-data');if(!source)return;source.setData(twinFeatures(fc));twinContainer.dataset.featureCount=String(fc.features.length);twinStatus.textContent='Kỳ chính: '+context.period+' · Kỳ so sánh: '+(month?'tháng '+month+'/':'năm ')+twinYear.value+' · '+context.name+' ('+context.unit+'). Cùng thang màu và tỷ lệ chiều cao.';}catch(e){if(seq===twinSeq){twinStatus.textContent='Không tải được kỳ so sánh.';const source=twin&&twin.getSource('twin-data');if(source)source.setData({type:'FeatureCollection',features:[]});}}
    }
    function openTwin(){
      if(!map||twin)return;if(difference){twinStatus.textContent='Tắt chế độ chênh lệch trước khi so sánh hai kỳ.';return;}
      twinMonth.value=String(context.month||'');twinContainer.hidden=false;document.body.classList.add('air3d-twin');map.resize();
      try{twin=new maplibregl.Map({container:twinContainer,center:map.getCenter(),zoom:map.getZoom(),pitch:map.getPitch(),bearing:map.getBearing(),style:{version:8,sources:{base:{type:'raster',tiles:map.getSource('base').tiles,tileSize:256,attribution:'Nền: Esri, © OpenStreetMap'}},layers:[{id:'base',type:'raster',source:'base'}]}});
        map.on('move',mainTwinMove);twin.on('move',()=>syncTwinCamera(twin,map));
        twin.on('load',()=>{if(!twin)return;twin.addSource('twin-data',{type:'geojson',data:{type:'FeatureCollection',features:[]}});twin.addLayer({id:'twin-missing',type:'fill',source:'twin-data',filter:['==',['get','air3dValid'],false],paint:{'fill-color':'#b0b7be','fill-opacity':0.7}});twin.addLayer({id:'twin-extrusions',type:'fill-extrusion',source:'twin-data',filter:['==',['get','air3dValid'],true],paint:{'fill-extrusion-color':['get','air3dColor'],'fill-extrusion-height':['get','air3dHeight'],'fill-extrusion-opacity':0.75}});twin.addLayer({id:'twin-selected',type:'line',source:'twin-data',filter:['==',['get','air3dKey'],selected||''],paint:{'line-color':'#103b26','line-width':3}});twin.on('click','twin-extrusions',e=>{selected=e.features[0].properties.air3dKey;twin.setFilter('twin-selected',['==',['get','air3dKey'],selected]);if(map&&map.getLayer('selected'))map.setFilter('selected',['==',['get','air3dKey'],selected]);});loadTwin();});twinToggle.setAttribute('aria-pressed','true');
      }catch(e){closeTwin();twinStatus.textContent='Không thể mở bản đồ thứ hai: '+e.message;}
    }
    async function loadDifference(){const seq=++analysisSeq;if(!difference||!context)return;baseData=null;update();document.getElementById('air3d-ranking').replaceChildren();analysisStatus.textContent='Đang tải dữ liệu kỳ gốc…';try{const base=await API.get(context.mode==='luoi'?'/ban-do/luoi':'/ban-do/khu-vuc',{thong_so:context.ma,nam:Number(baseYear.value),thang:context.month||undefined});if(seq!==analysisSeq||!difference)return;baseData=base;analysisStatus.textContent='Chênh lệch = kỳ hiện tại − '+(context.month?'tháng '+context.month+'/':'năm ')+baseYear.value+'. Xanh: giảm · đỏ: tăng · xám: thiếu.';document.getElementById('legend').innerHTML='<div class="legend"><div class="legend__title"><b>Chênh lệch '+App.escapeHtml(context.name)+' · '+App.escapeHtml(context.period)+' − '+App.escapeHtml(baseYear.value)+'</b><span>'+App.escapeHtml(context.unit)+'</span></div><div class="legend__bar legend__bar--classes"><span style="background:#2b5c8a;color:white">Giảm</span><span style="background:#f1efe9">Không đổi</span><span style="background:#9e2f24;color:white">Tăng</span></div></div>';update();renderRanking();}catch(e){if(seq===analysisSeq){difference=false;differenceButton.setAttribute('aria-pressed','false');analysisStatus.textContent='Không tải được kỳ gốc. Vui lòng thử lại.';restoreLegend();update();}}}
    function renderRanking(){
      const root=document.getElementById('air3d-ranking'); root.replaceChildren();
      if(!difference||!baseData)return;
      const rows=prepared().features.filter(f=>f.properties.air3dValid).sort((a,b)=>b.properties.air3dDelta-a.properties.air3dDelta);
      if(!rows.length){root.textContent='Không có đối tượng có dữ liệu và hình học tương thích.';return;}
      const title=document.createElement('strong');title.textContent='Chênh lệch theo đối tượng';root.appendChild(title);
      rows.slice(0,3).concat(rows.slice(-3).reverse()).filter((f,i,a)=>a.findIndex(x=>x.properties.air3dKey===f.properties.air3dKey)===i).forEach(f=>{const b=document.createElement('button');b.type='button';b.textContent=featureName(f.properties)+' · '+fmt.signed(f.properties.air3dDelta)+' '+context.unit;b.title='Tập trung vào đối tượng';b.addEventListener('click',()=>{if(!map)return;const bounds=L.geoJSON(f).getBounds();if(bounds.isValid())map.fitBounds([[bounds.getWest(),bounds.getSouth()],[bounds.getEast(),bounds.getNorth()]],{padding:120,pitch:55,duration:600});});root.appendChild(b);});
    }
    function updateVisualMode(){
      if(!map||!map.getLayer('extrusions'))return;
      const style=document.getElementById('air3d-style').value;
      map.setPaintProperty('extrusions','fill-extrusion-height',style==='flat'?['get','air3dLift']:['+',['get','air3dHeight'],['get','air3dLift']]);
      map.setPaintProperty('extrusions','fill-extrusion-opacity',Number(document.getElementById('air3d-opacity').value));
      const tile=style==='model'?'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}':'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
      map.getSource('base').setTiles([tile]);
      if(layersActive)setExplodedLayers();
    }
    function spin() { if (!map || rotate.getAttribute('aria-pressed') !== 'true') return; map.rotateTo(map.getBearing()+0.12,{duration:0}); frame=requestAnimationFrame(spin); }
    const cinemaPanel=document.getElementById('air3d-cinematic'),cinemaPlay=document.getElementById('air3d-cinematic-play'),cinemaTitle=document.getElementById('air3d-cinematic-title'),cinemaProgress=document.getElementById('air3d-cinematic-progress'),cinemaSpeed=document.getElementById('air3d-cinematic-speed');
    const scenes=['Toàn cảnh vùng nghiên cứu','Góc nhìn từ trên','Phối cảnh 3D','Đối tượng có giá trị cao nhất','Trở về toàn cảnh'];
    function cinemaOverview(pitch){map.fitBounds([[106.35,10.35],[107.03,11.17]],{padding:{top:60,bottom:120,left:Math.min(320,Math.floor(container.clientWidth*.3)),right:Math.min(350,Math.floor(container.clientWidth*.3))},pitch,bearing:pitch?-20:0,duration:800*Number(cinemaSpeed.value)});}
    function cinemaScene(index){if(!cinematic||!map)return;cinematic.index=Math.max(0,Math.min(scenes.length-1,index));cinemaTitle.textContent=(cinematic.index+1)+' / '+scenes.length+' · '+scenes[cinematic.index];cinemaProgress.max=scenes.length;cinemaProgress.value=cinematic.index+1;map.stop();if(cinematic.index===0||cinematic.index===4)cinemaOverview(50);else if(cinematic.index===1)map.easeTo({pitch:0,bearing:0,duration:800*Number(cinemaSpeed.value)});else if(cinematic.index===2)map.easeTo({pitch:60,bearing:-25,duration:800*Number(cinemaSpeed.value)});else{const candidates=(data?.features||[]).filter(f=>f.properties.gia_tri!==null&&f.properties.gia_tri!==''&&Number.isFinite(Number(f.properties.gia_tri))).sort((a,b)=>Number(b.properties.gia_tri)-Number(a.properties.gia_tri));const f=candidates[0];if(f){const b=L.geoJSON(f).getBounds();if(b.isValid())map.fitBounds([[b.getWest(),b.getSouth()],[b.getEast(),b.getNorth()]],{padding:140,pitch:60,duration:800*Number(cinemaSpeed.value)});}}}
    function cinemaPause(){if(!cinematic)return;cinematic.playing=false;clearTimeout(cinematic.timer);cinematic.timer=null;cinemaPlay.textContent='Phát';if(map)map.stop();}
    function cinemaSchedule(){if(!cinematic||!cinematic.playing)return;clearTimeout(cinematic.timer);cinematic.timer=setTimeout(()=>{if(!cinematic||!cinematic.playing)return;if(cinematic.index>=scenes.length-1){cinemaPause();return;}cinemaScene(cinematic.index+1);cinemaSchedule();},2500*Number(cinemaSpeed.value));}
    function stopCinematic(){if(!cinematic)return;const saved=cinematic;cinemaPause();cinematic=null;cinemaPanel.hidden=true;document.body.classList.remove('air3d-cinematic-active');if(map){map.stop();map.jumpTo(saved.camera);if(saved.rotating){rotate.setAttribute('aria-pressed','true');spin();}}if(saved.fullscreen&&document.fullscreenElement)document.exitFullscreen().catch(()=>{});}
    function featureName(p) { return p.ten || ('Ô lưới ' + (p.id ?? '')); }
    function inspect(p,latlng){lastSelection={id:String(context.mode==='luoi'?p.id:p.ma),mode:context.mode,position:latlng};inspector.select(p,context,latlng);}
    function open() {
      if (!window.maplibregl) { App.toast('Không tải được thư viện 3D; tiếp tục dùng bản đồ 2D.', 'error'); return; }
      const glCanvas=document.createElement('canvas');
      if (!(glCanvas.getContext('webgl2') || glCanvas.getContext('webgl'))) { App.toast('Thiết bị không hỗ trợ WebGL; tiếp tục dùng bản đồ 2D.', 'error'); return; }
      const view=options.view();
      options.onOpen();
      active=true; document.body.classList.add('air3d-active');
      container.classList.remove('hidden'); panel.classList.remove('hidden');
      document.getElementById('map').style.visibility='hidden';
      ['tool-distance','tool-area','tool-rectangle','tool-clear'].forEach(id=>document.getElementById(id).disabled=true);
      try {
        map=new maplibregl.Map({container,center:[view.lng,view.lat],zoom:view.zoom-0.6,pitch:55,bearing:-25, attributionControl:true, canvasContextAttributes:{preserveDrawingBuffer:true,antialias:true}, style:{version:8,sources:{base:{type:'raster',tiles:['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],tileSize:256,attribution:'Nền: Esri, Maxar, Earthstar Geographics, HERE, Garmin, © OpenStreetMap'}},layers:[{id:'background',type:'background',paint:{'background-color':'#0d2938'}},{id:'base',type:'raster',source:'base'}]}});
        map.addControl(new maplibregl.NavigationControl({visualizePitch:true}), 'top-right');
        const syncCube=()=>{if(!map)return;document.getElementById('air3d-cube').style.transform='rotateX('+(-map.getPitch())+'deg) rotateY('+(-map.getBearing())+'deg)';document.getElementById('air3d-compass').textContent='Bắc · '+Math.round((map.getBearing()+360)%360)+'°';};
        map.on('rotate',syncCube);map.on('pitch',syncCube);syncCube();
        map.on('error', e => { if (e.error && /webgl|context/i.test(e.error.message || '')) { close(); App.toast('Không thể khởi tạo WebGL; đã quay lại 2D.', 'error'); } });
        map.getCanvas().addEventListener('webglcontextlost',()=>{close();App.toast('Mất ngữ cảnh WebGL; đã quay lại 2D.','error');},{once:true});
        map.on('load',()=>{
          if (!map) return;
          map.fitBounds([[106.35,10.35],[107.03,11.17]],{padding:{top:75,bottom:110,left:Math.min(320,Math.floor(container.clientWidth*.3)),right:Math.min(350,Math.floor(container.clientWidth*.3))},pitch:50,bearing:-20,duration:0});
          rendered=prepared();map.addSource('air-data',{type:'geojson',data:rendered});
          map.addLayer({id:'missing',type:'fill',source:'air-data',filter:['==',['get','air3dValid'],false],paint:{'fill-color':App.PM_SCALES[context.ma] ? App.PM_MISSING : '#aab1ae','fill-opacity':0.7,'fill-outline-color':'#68716d'}});
          map.addLayer({id:'sandbox-base',type:'fill-extrusion',source:'air-data',filter:['==',['get','air3dKey'],''],paint:{'fill-extrusion-color':'#b7c9b9','fill-extrusion-base':0,'fill-extrusion-height':['get','air3dLift'],'fill-extrusion-opacity':0.25}});
          map.addLayer({id:'extrusions',type:'fill-extrusion',source:'air-data',filter:['==',['get','air3dValid'],true],paint:{'fill-extrusion-color':['get','air3dColor'],'fill-extrusion-height':['+',['get','air3dHeight'],['get','air3dLift']],'fill-extrusion-base':['get','air3dLift'],'fill-extrusion-opacity':0.75,'fill-extrusion-height-transition':{duration:350}}});
          ['admin','grid'].forEach(id=>{map.addSource('exploded-'+id,{type:'geojson',data:{type:'FeatureCollection',features:[]}});map.addLayer({id:'exploded-'+id,type:'fill-extrusion',source:'exploded-'+id,layout:{visibility:'none'},paint:{'fill-extrusion-color':id==='admin'?'#2d7143':'#77a88a','fill-extrusion-base':0,'fill-extrusion-height':30,'fill-extrusion-opacity':0.4,'fill-extrusion-base-transition':{duration:500},'fill-extrusion-height-transition':{duration:500}}});});
          map.addLayer({id:'exploded-missing',type:'fill-extrusion',source:'air-data',filter:['==',['get','air3dValid'],false],layout:{visibility:'none'},paint:{'fill-extrusion-color':'#b0b7be','fill-extrusion-base':0,'fill-extrusion-height':30,'fill-extrusion-opacity':0.7}});
          map.addLayer({id:'selected',type:'line',source:'air-data',filter:['==',['get','air3dKey'],''],paint:{'line-color':'#123c27','line-width':3}});
          map.addSource('lens-circle',{type:'geojson',data:{type:'FeatureCollection',features:[]}});
          map.addLayer({id:'lens-fill',type:'fill',source:'lens-circle',paint:{'fill-color':'#25a75a','fill-opacity':0.12}});
          map.addLayer({id:'lens-outline',type:'line',source:'lens-circle',paint:{'line-color':'#106b2d','line-width':2,'line-dasharray':[3,2]}});
          map.addLayer({id:'lens-highlight',type:'line',source:'air-data',filter:['==',['get','air3dKey'],''],paint:{'line-color':'#f5dd41','line-width':2}});
          section=createAir3DCrossSection(map,()=>data,()=>context);
          updateVisualMode();
          ['extrusions','missing'].forEach(layer => {
            map.on('mousemove',layer,e=>{map.getCanvas().style.cursor='pointer'; const p=e.features[0].properties; if(!popup)popup=new maplibregl.Popup({closeButton:false,closeOnClick:false}); popup.setLngLat(e.lngLat).setText(featureName(p)+' · '+context.name+': '+(p.air3dValid ? (difference?'Kỳ gốc '+fmt.num(p.air3dBase)+' · hiện tại '+fmt.num(p.gia_tri)+' · chênh lệch '+fmt.signed(p.air3dDelta):fmt.num(p.gia_tri))+' '+context.unit : 'Không có dữ liệu')+(!difference&&context.label?' · '+context.label(p.air3dValid ? p.gia_tri : null):'')+' · '+context.period).addTo(map);});
            map.on('mouseleave',layer,()=>{if(map)map.getCanvas().style.cursor='';if(popup){popup.remove();popup=null;}});
            map.on('click',layer,e=>{if(section?.isDrawing())return;const p=e.features[0].properties; selected=String(p.ma || p.id || '');isolateButton.disabled=layersActive;map.setFilter('selected',['==',['to-string',['coalesce',['get','ma'],['get','id'],'']],selected]);if(twin&&twin.getLayer('twin-selected'))twin.setFilter('twin-selected',['==',['get','air3dKey'],selected]);update();const f=data.features.find(x=>String(context.mode==='luoi'?x.properties.id:x.properties.ma)===selected);const center=f?L.geoJSON(f).getBounds().getCenter():e.lngLat;inspect(p,center);});
          });
        });
        toggle.setAttribute('aria-pressed','true'); mode2d.setAttribute('aria-pressed','false');
      } catch(e) { close(); App.toast('Không thể mở bản đồ 3D: '+e.message,'error'); }
    }
    toggle.addEventListener('click',()=>{if(!map)open();});
    mode2d.addEventListener('click',()=>{if(map)close();});
    factor.addEventListener('input',()=>{document.getElementById('air3d-height-value').textContent=Number(factor.value).toLocaleString('vi-VN')+'×';update();});
    factor.addEventListener('change',update);
    document.getElementById('air3d-cinematic-open').addEventListener('click',()=>{if(!map||cinematic)return;const rotating=rotate.getAttribute('aria-pressed')==='true';if(rotating){rotate.setAttribute('aria-pressed','false');if(frame)cancelAnimationFrame(frame);frame=null;}cinematic={camera:{center:map.getCenter(),zoom:map.getZoom(),pitch:map.getPitch(),bearing:map.getBearing(),padding:map.getPadding()},rotating,index:0,playing:false,timer:null,fullscreen:false};cinemaPanel.hidden=false;document.body.classList.add('air3d-cinematic-active');cinemaScene(0);});
    cinemaPlay.addEventListener('click',()=>{if(!cinematic)return;if(cinematic.playing)cinemaPause();else{cinematic.playing=true;cinemaPlay.textContent='Tạm dừng';cinemaSchedule();}});
    document.getElementById('air3d-cinematic-prev').addEventListener('click',()=>{if(cinematic){cinemaScene(cinematic.index-1);cinemaSchedule();}});
    document.getElementById('air3d-cinematic-next').addEventListener('click',()=>{if(cinematic){cinemaScene(cinematic.index+1);cinemaSchedule();}});
    document.getElementById('air3d-cinematic-restart').addEventListener('click',()=>{if(cinematic){cinemaScene(0);cinemaSchedule();}});
    document.getElementById('air3d-cinematic-exit').addEventListener('click',stopCinematic);
    document.getElementById('air3d-cinematic-fullscreen').addEventListener('click',async()=>{if(!cinematic)return;try{if(!document.fullscreenElement){await container.parentElement.requestFullscreen();if(cinematic)cinematic.fullscreen=true;}else{await document.exitFullscreen();cinematic.fullscreen=false;}}catch(e){App.toast('Không thể mở toàn màn hình.','error');}});
    layersToggle.addEventListener('click',()=>{if(!map||!map.getLayer('exploded-admin'))return;if(!layersActive&&isolated){layersStatus.textContent='Hãy hợp nhất sa bàn trước khi tách lớp.';return;}layersActive=!layersActive;layersToggle.setAttribute('aria-pressed',String(layersActive));isolateButton.disabled=layersActive||!selected;if(layersActive){layersCamera={center:map.getCenter(),zoom:map.getZoom(),pitch:map.getPitch(),bearing:map.getBearing()};map.fitBounds([[106.35,10.35],[107.03,11.17]],{padding:{top:70,bottom:110,left:Math.min(320,Math.floor(container.clientWidth*.3)),right:Math.min(350,Math.floor(container.clientWidth*.3))},pitch:65,bearing:-25,duration:600});loadExplodedLayers();}else{layersSeq++;layersStatus.textContent='Các lớp đã được hợp nhất.';setExplodedLayers();if(layersCamera){map.easeTo({...layersCamera,duration:600});layersCamera=null;}}});
    layersGap.addEventListener('input',()=>{document.getElementById('air3d-layers-gap-value').textContent=Number(layersGap.value).toLocaleString('vi-VN')+' m';setExplodedLayers();});
    ['admin','grid','values'].forEach(id=>{document.getElementById('air3d-layers-'+id).addEventListener('change',setExplodedLayers);document.getElementById('air3d-layers-'+id+'-opacity').addEventListener('input',setExplodedLayers);});
    twinToggle.addEventListener('click',()=>{if(twin)closeTwin();else openTwin();});
    twinYear.addEventListener('change',loadTwin);twinMonth.addEventListener('change',loadTwin);factor.addEventListener('change',loadTwin);
    document.getElementById('air3d-twin-reset').addEventListener('click',()=>{if(map&&twin){const locked=twinLock.checked;twinLock.checked=true;syncTwinCamera(map,twin);twinLock.checked=locked;}});
    document.getElementById('air3d-twin-swap').addEventListener('click',()=>{if(!twin)return;document.body.classList.toggle('air3d-twin-swapped');map.resize();twin.resize();});
    lensToggle.addEventListener('click',()=>{
      if(!map||!map.getSource('lens-circle'))return;
      if(lensMarker){lensMarker.remove();lensMarker=null;lensCenter=null;lensToggle.setAttribute('aria-pressed','false');lensResult.replaceChildren();map.getSource('lens-circle').setData({type:'FeatureCollection',features:[]});map.setFilter('lens-highlight',['==',['get','air3dKey'],'']);return;}
      lensCenter=map.getCenter();lensMarker=new maplibregl.Marker({color:'#106b2d',draggable:!lensLock.checked}).setLngLat(lensCenter).addTo(map);
      lensMarker.on('drag',()=>{lensCenter=lensMarker.getLngLat();updateLens();});lensToggle.setAttribute('aria-pressed','true');updateLens();
    });
    lensRadius.addEventListener('input',()=>{document.getElementById('air3d-lens-radius-value').textContent=lensRadius.value+' km';updateLens();});
    lensLock.addEventListener('change',()=>{if(lensMarker)lensMarker.setDraggable(!lensLock.checked);});
    differenceButton.addEventListener('click',()=>{difference=!difference;differenceButton.setAttribute('aria-pressed',String(difference));if(difference)loadDifference();else{analysisSeq++;baseData=null;analysisStatus.textContent='';document.getElementById('air3d-ranking').replaceChildren();restoreLegend();update();}if(twin)loadTwin();});
    baseYear.addEventListener('change',()=>{if(difference)loadDifference();});
    isolateButton.addEventListener('click',()=>{if(!selected||!map)return;isolated=!isolated;isolateButton.setAttribute('aria-pressed',String(isolated));update();if(isolated){const f=data.features.find(x=>String(context.mode==='luoi'?x.properties.id:x.properties.ma)===selected);if(f){const bounds=L.geoJSON(f).getBounds();if(bounds.isValid())map.fitBounds([[bounds.getWest(),bounds.getSouth()],[bounds.getEast(),bounds.getNorth()]],{padding:120,pitch:55,duration:700});}}});
    document.getElementById('air3d-lift').addEventListener('input',e=>{document.getElementById('air3d-lift-value').textContent=Number(e.target.value).toLocaleString('vi-VN')+' m';update();});
    document.getElementById('air3d-style').addEventListener('change',updateVisualMode);
    document.getElementById('air3d-opacity').addEventListener('change',updateVisualMode);
    rotate.addEventListener('click',()=>{const on=rotate.getAttribute('aria-pressed')!=='true';rotate.setAttribute('aria-pressed',String(on));if(on)spin();else if(frame){cancelAnimationFrame(frame);frame=null;}});
    document.getElementById('air3d-reset').addEventListener('click',()=>{factor.value='1';document.getElementById('air3d-height-value').textContent='1×';update();if(map)map.easeTo({bearing:0,pitch:50,duration:400});});
    panel.querySelectorAll('[data-camera]').forEach(button=>button.addEventListener('click',()=>{if(!map)return;const direction=button.dataset.camera;const bearing={north:0,east:90,south:180,west:-90}[direction];map.stop();map.easeTo({bearing:bearing===undefined?map.getBearing():bearing,pitch:direction==='top'?0:50,duration:500});}));
    document.getElementById('air3d-export').addEventListener('click',()=>{
      if(!map || !context) return;
      if(difference){App.toast('Xuất ảnh chênh lệch 3D chưa được hỗ trợ.','error');return;}
      try {
        map.once('render',()=>{try{const source=map.getCanvas(),out=document.createElement('canvas');out.width=source.width;out.height=source.height+150;const ctx=out.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,out.width,out.height);ctx.drawImage(source,0,0);ctx.fillStyle='#193d2a';ctx.font='16px Roboto, sans-serif';ctx.fillText('AirMap 3D · '+context.name+' · '+context.period+' · '+context.unit,12,source.height+24);const sc=context.legendScale;if(sc&&sc.colors){const labels=sc.threshold!==undefined?['≤ '+App.legendNumber(sc.threshold),'> '+App.legendNumber(sc.threshold)]:sc.discrete&&sc.colors.length===3?['≤ '+App.legendNumber(sc.stops[1]),'> '+App.legendNumber(sc.stops[1])+' – ≤ '+App.legendNumber(sc.stops[2]),'> '+App.legendNumber(sc.stops[2])]:sc.colors.map((_,i)=>App.legendNumber(sc.stops[i]));let x=12;ctx.font='11px Roboto, sans-serif';sc.colors.forEach((color,i)=>{ctx.fillStyle=color;ctx.fillRect(x,source.height+37,22,14);ctx.fillStyle='#193d2a';const text=(labels[i]||'')+' '+context.unit;ctx.fillText(text,x+26,source.height+48);x+=Math.max(115,ctx.measureText(text).width+43);});}ctx.fillStyle='#193d2a';ctx.font='12px Roboto, sans-serif';ctx.fillText('Chiều cao biểu diễn giá trị, không phải độ cao ô nhiễm; không phải AQI. Nền: Esri và OpenStreetMap.',12,source.height+83);if(context.mode==='luoi')ctx.fillText('Lưới có thể là giá trị mẫu gán theo quận; không phải phép đo tại địa chỉ.',12,source.height+104);const a=document.createElement('a');a.download='airmap-3d.png';a.href=out.toDataURL('image/png');a.click();}catch(e){App.toast('Không xuất được ảnh do giới hạn của nguồn nền hoặc trình duyệt.','error');}});map.triggerRepaint();
      } catch(e) { App.toast('Không xuất được ảnh: '+e.message,'error'); }
    });
    return {update(fc,ctx){const previousContext=context;data=fc;context=ctx;if(difference){baseData=null;loadDifference();}else animatePeriod(previousContext);if(layersActive)loadExplodedLayers();if(section)section.refresh();if(twin)loadTwin();if(map&&lastSelection&&inspector.isOpen()){if(ctx.mode!==lastSelection.mode){inspector.hide();lastSelection=null;selected=null;isolated=false;isolateButton.disabled=true;isolateButton.setAttribute('aria-pressed','false');return;}const f=fc.features.find(x=>String(ctx.mode==='luoi'?x.properties.id:x.properties.ma)===lastSelection.id);if(f)inspect(f.properties,lastSelection.position);else{inspector.hide();lastSelection=null;}}}, isOpen(){return !!map;}, resize(){if(map)map.resize();if(twin)twin.resize();}};
  };
})();
