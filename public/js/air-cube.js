import * as THREE from '../vendor/three.module.js';
import { OrbitControls } from '../vendor/three-orbit-controls.js';

export function createCube() {
  const root=document.getElementById('air-cube'), host=document.getElementById('cube-scene');
  const status=document.getElementById('cube-status'), list=document.getElementById('cube-layers');
  const spacing=document.getElementById('cube-spacing');
  const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera(38,1,0.1,100);
  camera.position.set(7,7,9); camera.lookAt(0,0,0);
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5)); host.appendChild(renderer.domElement);
  const controls=new OrbitControls(camera,renderer.domElement); controls.enableDamping=true; controls.target.set(0,0,0); controls.update();
  scene.add(new THREE.AmbientLight(0xffffff,1.3)); const light=new THREE.DirectionalLight(0xffffff,2);light.position.set(5,8,5);scene.add(light);
  const group=new THREE.Group();scene.add(group);const slabs=[]; const colors=[0x44c69c,0xe75e4e,0x287fb1,0x248c9b,0x37ad94,0x176594];
  const textures=[];
  for(let i=0;i<6;i++){
    const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=672;
    const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;textures.push({canvas,texture});
    const side=new THREE.MeshPhongMaterial({color:colors[i],transparent:true,opacity:.86});
    const top=new THREE.MeshPhongMaterial({map:texture,transparent:true,opacity:.96});
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(3.5,.12,2.3),[side,side,top,side,side,side]);mesh.userData.index=i;mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry),new THREE.LineBasicMaterial({color:0xb5fff0})));group.add(mesh);slabs.push(mesh);
  }
  let frame=0,target=1,current=0,selected=-1,sequence=0,closed=false;const ray=new THREE.Raycaster(),mouse=new THREE.Vector2();
  function resize(){const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
  const observer=new ResizeObserver(resize);observer.observe(host);
  function render(){if(closed||root.hidden){frame=0;return;}current+=(target-current)*.075;slabs.forEach((m,i)=>{m.position.y=(2.5-i)*(.16+.65*current);m.position.x=selected===i?.25:0;m.material.forEach(mat=>mat.opacity=selected<0||selected===i?.93:.38);});controls.update();renderer.render(scene,camera);frame=requestAnimationFrame(render);}
  const titles=['Vị trí ô lưới','Giá trị thông số','Diễn biến 2020–2025','So sánh với năm 2020','Độ đầy đủ dữ liệu','Nguồn và phương pháp'];
  function showLayers(rows,values){list.replaceChildren();rows.forEach((row,i)=>{
    const b=document.createElement('button');b.type='button';b.setAttribute('aria-pressed',String(i===selected));b.textContent=(i+1)+'. '+titles[i];const s=document.createElement('small');s.textContent=row;b.appendChild(s);b.addEventListener('click',()=>{selected=selected===i?-1:i;showLayers(rows,values);});list.appendChild(b);
    const {canvas,texture}=textures[i], ctx=canvas.getContext('2d');ctx.fillStyle=['#126c5e','#a63e3f','#155577','#126878','#147669','#104563'][i];ctx.fillRect(0,0,1024,672);ctx.strokeStyle='#8de8d1';ctx.lineWidth=8;ctx.strokeRect(12,12,1000,648);ctx.fillStyle='#f2f8f9';ctx.font='bold 53px Roboto, sans-serif';ctx.fillText((i+1)+'. '+titles[i],42,95);ctx.font='34px Roboto, sans-serif';
    const words=String(row).split(' ');let line='',y=160;for(const word of words){const next=line+word+' ';if(ctx.measureText(next).width>920&&line){ctx.fillText(line,42,y);y+=49;line=word+' ';if(y>470)break;}else line=next;}if(y<=470)ctx.fillText(line,42,y);
    if(i===2&&values){const numeric=values.filter(v=>v!==null&&Number.isFinite(Number(v))).map(Number);if(numeric.length){const lo=Math.min(...numeric),hi=Math.max(...numeric);ctx.strokeStyle='#83f4dd';ctx.lineWidth=7;let drawing=false;values.forEach((v,j)=>{if(v===null||!Number.isFinite(Number(v))){drawing=false;return;}const x=90+j*165,py=620-(hi===lo?.5:(Number(v)-lo)/(hi-lo))*115;if(!drawing){ctx.beginPath();ctx.moveTo(x,py);drawing=true;}else{ctx.lineTo(x,py);ctx.stroke();}ctx.fillStyle='#d3fff4';ctx.beginPath();ctx.arc(x,py,8,0,Math.PI*2);ctx.fill();});}}
    texture.needsUpdate=true;
  });}
  let start;renderer.domElement.addEventListener('pointerdown',e=>{start=[e.clientX,e.clientY]});renderer.domElement.addEventListener('pointerup',e=>{if(!start||Math.hypot(e.clientX-start[0],e.clientY-start[1])>4)return;const r=renderer.domElement.getBoundingClientRect();mouse.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(mouse,camera);const hit=ray.intersectObjects(slabs,false)[0];if(hit){const i=hit.object.userData.index;list.children[i]?.click();}});
  document.getElementById('cube-close').onclick=()=>{root.hidden=true;sequence++;};
  document.getElementById('cube-collapse').onclick=()=>{spacing.value='0';target=0;};
  document.getElementById('cube-explode').onclick=()=>{spacing.value='100';target=1;};
  spacing.oninput=()=>{target=Number(spacing.value)/100;};
  async function select(props,context,position){
    const token=++sequence, id=String(props.id);selected=-1;root.hidden=false;if(!frame)render();document.getElementById('cube-id').textContent=id;status.textContent='Đang tải dữ liệu ô…';target=1;current=0;spacing.value='100';resize();
    const val=props.gia_tri == null?'Không có dữ liệu':fmt.num(props.gia_tri)+' '+context.unit;
    showLayers([`Mã ô ${id} · quận ${props.ma_quan||'chưa xác định'} · tâm khung bao ${position.lat.toFixed(4)}, ${position.lng.toFixed(4)}`,`${context.name}: ${val} · ${context.period}`,'Đang tải…','Đang tải…','Chưa có dữ liệu độ bao phủ cho ô này.',context.source||'Chưa có metadata nguồn.']);
    try{
      const years=[2020,2021,2022,2023,2024,2025];
      const all=await Promise.all(years.map(nam=>API.cached('/ban-do/luoi',{thong_so:context.ma,nam,thang:context.month||undefined})));
      if(token!==sequence)return;
      const values=all.map(fc=>{const p=fc.features.find(f=>String(f.properties.id)===id);return p?.properties.gia_tri??null;});
      const base=values[0], now=props.gia_tri;const delta=base!==null&&now!==null&&now!==undefined?Number(now)-Number(base):null;
      const history=years.map((y,i)=>y+': '+(values[i]===null?'thiếu':fmt.num(values[i]))).join(' · ');
      const compare=delta===null?'Không đủ dữ liệu để so sánh.':`2020: ${fmt.num(base)} · ${context.period}: ${fmt.num(now)} · Δ ${fmt.signed(delta)} ${context.unit}`+(Number(base)!==0?` (${fmt.pct(delta/Number(base)*100,1,true)})`:' · Không tính % vì giá trị gốc bằng 0.');
      showLayers([`Mã ô ${id} · quận ${props.ma_quan||'chưa xác định'} · tâm khung bao ${position.lat.toFixed(4)}, ${position.lng.toFixed(4)}`,`${context.name}: ${val} · ${context.period}`,history,compare,'Chưa có dữ liệu độ bao phủ cho ô này.',context.source||'Chưa có metadata nguồn.'],values);
      status.textContent='Giá trị lịch sử; chiều cao và khoảng cách tầng chỉ có ý nghĩa trình bày.';
    }catch(e){if(token===sequence)status.textContent='Không tải được chuỗi ô lưới: '+e.message;}
  }
  return {select,hide(){sequence++;root.hidden=true;},destroy(){closed=true;sequence++;cancelAnimationFrame(frame);observer.disconnect();controls.dispose();scene.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)(Array.isArray(o.material)?new Set(o.material):[o.material]).forEach(m=>m.dispose());});textures.forEach(t=>t.texture.dispose());renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();root.hidden=true;}};
}
