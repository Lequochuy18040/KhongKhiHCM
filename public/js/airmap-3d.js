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
    let map = null, data = null, context = null, frame = null, popup = null, selected = null, active = false, lastSelection = null;
    const inspector=createSpatialInspector(pos=>{if(map)map.easeTo({center:[pos.lng,pos.lat],zoom:Math.max(map.getZoom(),11),duration:500});});

    function close() {
      lastSelection=null; inspector.hide();
      if (frame) cancelAnimationFrame(frame);
      frame = null; rotate.setAttribute('aria-pressed', 'false');
      if (popup) { popup.remove(); popup = null; }
      if (map) { map.remove(); map=null; }
      if (active) { active=false; options.onClose(); }
      container.classList.add('hidden'); panel.classList.add('hidden');
      document.getElementById('map').style.visibility='';
      ['tool-distance','tool-area','tool-rectangle','tool-clear'].forEach(id=>document.getElementById(id).disabled=false);
      toggle.setAttribute('aria-pressed','false'); mode2d.setAttribute('aria-pressed','true');
    }
    function prepared() {
      if (!data || !context) return {type:'FeatureCollection',features:[]};
      const max = Number(context.referenceMax);
      const perUnit = Number.isFinite(max) && max > 0 ? 12000 / max : 0;
      document.getElementById('air3d-note').textContent = 'Chiều cao biểu diễn = max(giá trị, 0) × ' + fmt.num(perUnit * Number(factor.value), 2) + ' m / (' + context.unit + '). Không phải độ cao ô nhiễm. Không so sánh chiều cao giữa các thông số khác đơn vị.' + (context.mode === 'luoi' ? ' Lưới có thể là giá trị mẫu gán theo quận, không phải phép đo tại địa chỉ.' : '');
      const features=data.features.map(f => {
        const raw=f.properties.gia_tri;
        const valid=raw !== null && raw !== undefined && raw !== '' && Number.isFinite(Number(raw));
        const key=String(f.properties.ma ?? f.properties.id ?? '');
        return {...f,properties:{...f.properties,air3dValid:valid,air3dHeight:valid ? Math.max(0, Number(raw))*perUnit*Number(factor.value) : 0,air3dColor:valid ? (context.color(raw)||'#d4d4d4') : '#aab1ae',air3dSelected:!!selected && key===selected}};
      });
      container.dataset.featureCount=String(features.length);
      container.dataset.missingCount=String(features.filter(f=>!f.properties.air3dValid).length);
      const sample=features.find(f=>f.properties.air3dValid);
      container.dataset.sampleValue=sample ? String(sample.properties.gia_tri) : '';
      container.dataset.sampleHeight=sample ? String(sample.properties.air3dHeight) : '';
      return {type:'FeatureCollection',features};
    }
    function update() { if (map && map.getSource('air-data')) map.getSource('air-data').setData(prepared()); }
    function updateVisualMode(){
      if(!map||!map.getLayer('extrusions'))return;
      const style=document.getElementById('air3d-style').value;
      map.setPaintProperty('extrusions','fill-extrusion-height',style==='flat'?0:['get','air3dHeight']);
      map.setPaintProperty('extrusions','fill-extrusion-opacity',Number(document.getElementById('air3d-opacity').value));
      const tile=style==='model'?'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}':'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
      map.getSource('base').setTiles([tile]);
    }
    function spin() { if (!map || rotate.getAttribute('aria-pressed') !== 'true') return; map.rotateTo(map.getBearing()+0.12,{duration:0}); frame=requestAnimationFrame(spin); }
    function featureName(p) { return p.ten || ('Ô lưới ' + (p.id ?? '')); }
    function inspect(p,latlng){lastSelection={id:String(context.mode==='luoi'?p.id:p.ma),mode:context.mode,position:latlng};inspector.select(p,context,latlng);}
    function open() {
      if (!window.maplibregl) { App.toast('Không tải được thư viện 3D; tiếp tục dùng bản đồ 2D.', 'error'); return; }
      const glCanvas=document.createElement('canvas');
      if (!(glCanvas.getContext('webgl2') || glCanvas.getContext('webgl'))) { App.toast('Thiết bị không hỗ trợ WebGL; tiếp tục dùng bản đồ 2D.', 'error'); return; }
      const view=options.view();
      options.onOpen();
      active=true;
      container.classList.remove('hidden'); panel.classList.remove('hidden');
      document.getElementById('map').style.visibility='hidden';
      ['tool-distance','tool-area','tool-rectangle','tool-clear'].forEach(id=>document.getElementById(id).disabled=true);
      try {
        map=new maplibregl.Map({container,center:[view.lng,view.lat],zoom:view.zoom-0.6,pitch:55,bearing:-25, attributionControl:true, canvasContextAttributes:{preserveDrawingBuffer:true,antialias:true}, style:{version:8,sources:{base:{type:'raster',tiles:['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],tileSize:256,attribution:'Nền: Esri, Maxar, Earthstar Geographics, HERE, Garmin, © OpenStreetMap'}},layers:[{id:'background',type:'background',paint:{'background-color':'#0d2938'}},{id:'base',type:'raster',source:'base'}]}});
        map.addControl(new maplibregl.NavigationControl({visualizePitch:true}), 'top-right');
        map.on('error', e => { if (e.error && /webgl|context/i.test(e.error.message || '')) { close(); App.toast('Không thể khởi tạo WebGL; đã quay lại 2D.', 'error'); } });
        map.getCanvas().addEventListener('webglcontextlost',()=>{close();App.toast('Mất ngữ cảnh WebGL; đã quay lại 2D.','error');},{once:true});
        map.on('load',()=>{
          if (!map) return;
          map.addSource('air-data',{type:'geojson',data:prepared()});
          map.addLayer({id:'missing',type:'fill',source:'air-data',filter:['==',['get','air3dValid'],false],paint:{'fill-color':'#aab1ae','fill-opacity':0.7,'fill-outline-color':'#68716d'}});
          map.addLayer({id:'extrusions',type:'fill-extrusion',source:'air-data',filter:['==',['get','air3dValid'],true],paint:{'fill-extrusion-color':['case',['get','air3dSelected'],'#184f36',['get','air3dColor']],'fill-extrusion-height':['get','air3dHeight'],'fill-extrusion-base':0,'fill-extrusion-opacity':0.85,'fill-extrusion-height-transition':{duration:350}}});
          map.addLayer({id:'selected',type:'line',source:'air-data',filter:['==',['get','air3dKey'],''],paint:{'line-color':'#123c27','line-width':3}});
          updateVisualMode();
          ['extrusions','missing'].forEach(layer => {
            map.on('mousemove',layer,e=>{map.getCanvas().style.cursor='pointer'; const p=e.features[0].properties; if(!popup)popup=new maplibregl.Popup({closeButton:false,closeOnClick:false}); popup.setLngLat(e.lngLat).setText(featureName(p)+' · '+context.name+': '+(p.air3dValid ? fmt.num(p.gia_tri)+' '+context.unit : 'Không có dữ liệu')+' · '+context.period).addTo(map);});
            map.on('mouseleave',layer,()=>{if(map)map.getCanvas().style.cursor='';if(popup){popup.remove();popup=null;}});
            map.on('click',layer,e=>{const p=e.features[0].properties; selected=String(p.ma || p.id || '');map.setFilter('selected',['==',['to-string',['coalesce',['get','ma'],['get','id'],'']],selected]);update();const f=data.features.find(x=>String(context.mode==='luoi'?x.properties.id:x.properties.ma)===selected);const center=f?L.geoJSON(f).getBounds().getCenter():e.lngLat;inspect(p,center);});
          });
        });
        toggle.setAttribute('aria-pressed','true'); mode2d.setAttribute('aria-pressed','false');
      } catch(e) { close(); App.toast('Không thể mở bản đồ 3D: '+e.message,'error'); }
    }
    toggle.addEventListener('click',()=>{if(!map)open();});
    mode2d.addEventListener('click',()=>{if(map)close();});
    factor.addEventListener('change',update);
    document.getElementById('air3d-style').addEventListener('change',updateVisualMode);
    document.getElementById('air3d-opacity').addEventListener('change',updateVisualMode);
    rotate.addEventListener('click',()=>{const on=rotate.getAttribute('aria-pressed')!=='true';rotate.setAttribute('aria-pressed',String(on));if(on)spin();else if(frame){cancelAnimationFrame(frame);frame=null;}});
    document.getElementById('air3d-reset').addEventListener('click',()=>{if(map)map.easeTo({bearing:0,pitch:55,duration:400});});
    document.getElementById('air3d-export').addEventListener('click',()=>{
      if(!map || !context) return;
      try {
        map.once('render',()=>{try{const source=map.getCanvas(),out=document.createElement('canvas');out.width=source.width;out.height=source.height+90;const ctx=out.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,out.width,out.height);ctx.drawImage(source,0,0);ctx.fillStyle='#193d2a';ctx.font='16px Roboto, sans-serif';ctx.fillText('AirMap 3D · '+context.name+' · '+context.period+' · '+context.unit,12,source.height+24);ctx.font='12px Roboto, sans-serif';ctx.fillText('Chiều cao chỉ biểu diễn giá trị, không phải độ cao ô nhiễm. Ảnh nền: Esri, Maxar, Earthstar Geographics.',12,source.height+48);if(context.mode==='luoi')ctx.fillText('Lưới có thể là giá trị mẫu gán theo quận; không phải phép đo tại địa chỉ.',12,source.height+69);const a=document.createElement('a');a.download='airmap-3d.png';a.href=out.toDataURL('image/png');a.click();}catch(e){App.toast('Không xuất được ảnh do giới hạn của nguồn nền hoặc trình duyệt.','error');}});map.triggerRepaint();
      } catch(e) { App.toast('Không xuất được ảnh: '+e.message,'error'); }
    });
    return {update(fc,ctx){data=fc;context=ctx;update();if(map&&lastSelection&&inspector.isOpen()){if(ctx.mode!==lastSelection.mode){inspector.hide();lastSelection=null;return;}const f=fc.features.find(x=>String(ctx.mode==='luoi'?x.properties.id:x.properties.ma)===lastSelection.id);if(f)inspect(f.properties,lastSelection.position);else{inspector.hide();lastSelection=null;}}}, isOpen(){return !!map;}, resize(){if(map)map.resize();}};
  };
})();
