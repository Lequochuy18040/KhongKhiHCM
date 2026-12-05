const assert=require('assert');
const fs=require('fs');
const predictions=JSON.parse(fs.readFileSync('data/du_bao/ket_qua_du_bao.json','utf8'));
const districts=JSON.parse(fs.readFileSync('data/ranh_gioi.geojson','utf8')).features.map(f=>f.properties.ma);
const codes=['pm25','pm10','no2','co','so2','o3'];
const mean=values=>values.reduce((a,b)=>a+b,0)/values.length;
const close=(a,b)=>Math.abs(a-b)<1e-8;
async function get(base,path){const r=await fetch(base+path);assert.equal(r.status,200,path);return r.json();}
(async()=>{
 let checks=0;const file='http://localhost:3130',db='http://localhost:3000';
 for(const code of codes)for(let year=2026;year<=2030;year++)for(const month of [null,1,2,3,4,5,6,7,8,9,10,11,12]){
  const q=new URLSearchParams({thong_so:code,nam:year});if(month)q.set('thang',month);
  const d=await get(file,'/api/du-bao?'+q),rows=predictions.filter(r=>r.thong_so===code&&r.nam===year&&(!month||r.thang===month));
  assert.equal(d.khu_vuc.length,24);assert.equal(rows.length,24*(month?1:12));
  for(const area of districts){const actual=mean(rows.filter(r=>r.ma_quan===area).map(r=>r.gia_tri));assert(close(d.khu_vuc.find(x=>x.ma===area).gia_tri,actual));}
  assert(close(d.tong_quan.gia_tri,mean(rows.map(r=>r.gia_tri))));assert(close(d.du_bao.find(x=>x.nam===year).gia_tri,d.tong_quan.gia_tri));checks++;
 }
 for(const area of districts){const q=new URLSearchParams({thong_so:'pm25',nam:2027,ma_quan:area});const d=await get(file,'/api/du-bao?'+q);assert(close(d.du_bao.find(x=>x.nam===2027).gia_tri,d.khu_vuc.find(x=>x.ma===area).gia_tri));checks++;}
 for(const code of codes){const q=new URLSearchParams({thong_so:code,nam:2028,thang:3,ma_quan:'Q1'}),a=await get(file,'/api/du-bao?'+q),b=await get(db,'/api/du-bao?'+q);assert.deepEqual(a.khu_vuc,b.khu_vuc);checks++;}
 for(const [query,n] of [['thong_so=pm25&nam=2026',288],['thong_so=pm25&nam=2026&thang=3',24],['thong_so=pm25&nam=2026&ma_quan=Q1',12],['thong_so=pm25&nam=2026&ma_quan=Q1&thang=3',1]]){const r=await fetch(file+'/api/du-bao/xuat?'+query);assert.equal(r.status,200);const lines=(await r.text()).trim().split('\n');assert.equal(lines.length-1,n);for(const line of lines.slice(1)){const [code,area,year,month,value,model]=line.split(','),original=predictions.find(x=>x.thong_so===code&&x.ma_quan===area&&x.nam===Number(year)&&x.thang===Number(month));assert(original&&close(original.gia_tri,Number(value))&&original.model===model);}checks++;}
 console.log(JSON.stringify({api_scenarios:checks,city_periods:390,district_scenarios:24,postgis_comparisons:6,csv_scenarios:4}));
})().catch(e=>{console.error(e);process.exitCode=1});
