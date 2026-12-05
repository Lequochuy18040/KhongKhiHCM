const express=require('express'),fs=require('fs'),path=require('path'),proj4=require('proj4'),clip=require('polygon-clipping');
const {layKho}=require('../kho');const {loi400}=require('../loi');const router=express.Router();
const {dienTich:area,phanBo,tongHop,DUNG_SAI_M2}=require('../kho/vung-dem-hinh-hoc');
const {layDuBao}=require('../kho/du-bao-toan-ven');
const root=path.join(__dirname,'..','..','data'),read=n=>JSON.parse(fs.readFileSync(path.join(root,n),'utf8'));const boundaries=read('ranh_gioi.geojson'),grid=read('luoi.geojson');
const utm='+proj=utm +zone=48 +datum=WGS84 +units=m +no_defs',forward=p=>proj4('EPSG:4326',utm,p),back=p=>proj4(utm,'EPSG:4326',p);
const coords=(g,fn)=>({type:g.type,coordinates:(g.type==='Polygon'?g.coordinates.map(r=>r.map(fn)):g.coordinates.map(p=>p.map(r=>r.map(fn))))});
const multi=g=>g.type==='Polygon'?[g.coordinates]:g.coordinates;
// Normalize private projected copies; original research geometries remain unchanged.
const projected=boundaries.features.map(f=>({properties:f.properties,shape:clip.union(multi(coords(f.geometry,forward)))})),cells=grid.features.map(f=>clip.union(multi(coords(f.geometry,forward))));
let requests=new Map();
router.post('/ban-do/vung-dem',async(req,res)=>{const now=Date.now(),ip=req.ip,prior=requests.get(ip)||[];const fresh=prior.filter(t=>now-t<60000);if(fresh.length>=60)return res.status(429).json({loi:'Quá nhiều yêu cầu; vui lòng thử lại sau.'});fresh.push(now);requests.set(ip,fresh);if(requests.size>1000)requests=new Map([[ip,fresh]]);
 const {kinh_do,vi_do,ban_kinh_m,thong_so,nam,thang,loai_du_lieu}=req.body||{},lon=Number(kinh_do),lat=Number(vi_do),r=Number(ban_kinh_m),year=Number(nam),month=thang==null||thang===''?null:Number(thang),forecast=loai_du_lieu==='du_bao';
 if(!Number.isFinite(lon)||lon<105||lon>108||!Number.isFinite(lat)||lat<9||lat>12||!Number.isFinite(r)||r<100||r>30000||!['pm25','pm10','no2','co','so2','o3'].includes(thong_so)||!Number.isInteger(year)||(forecast?(year<2026||year>2035):(year<2020||year>2025))||(month!==null&&(!Number.isInteger(month)||month<1||month>12)))throw loi400('Tọa độ, bán kính (100–30.000 m), thông số hoặc thời gian không hợp lệ.');
 const center=forward([lon,lat]),ring=Array.from({length:129},(_,i)=>[center[0]+r*Math.cos(i*Math.PI/64),center[1]+r*Math.sin(i*Math.PI/64)]),buffer=[[ring]],kho=layKho();let parts,cellCount;
 const predictions=layDuBao().predictions;
 if(kho.cheDo==='postgis'){const data=await kho.giaoVungDem(lon,lat,r);parts=data.areas.map(x=>({ma:x.ma,ten:x.ten,area:x.area,geometry:x.geometry}));cellCount=data.cells;}else{parts=[];for(const f of projected){let g=clip.intersection(buffer,f.shape);let a=area(g);if(a>0.01)parts.push({ma:f.properties.ma,ten:f.properties.ten,area:a,geometry:coords({type:'MultiPolygon',coordinates:g},back)});}cellCount=0;for(const cell of cells){let g=clip.intersection(buffer,cell);if(area(g)>0.01)cellCount++;}}
 // Allocate overlapping geometry deterministically in both modes before computing weights.
 parts=phanBo(parts.map(p=>({...p,shape:multi(coords(p.geometry,forward))}))).map(({shape,...p})=>({...p,geometry:coords({type:'MultiPolygon',coordinates:shape},back)}));
 const values=forecast?null:await kho.giaTriQuan(thong_so,year,month),params=await kho.layThongSo(),param=params.find(x=>x.ma===thong_so);
 function forecastValue(ma,y){const rows=predictions.filter(x=>x.thong_so===thong_so&&x.ma_quan===ma&&x.nam===y&&(!month||x.thang===month));return rows.length===(month?1:12)?rows.reduce((s,x)=>s+x.gia_tri,0)/rows.length:null}
 for(const p of parts)p.gia_tri=forecast?forecastValue(p.ma,year):(values.find(v=>v.ma===p.ma)?.gia_tri??null);
 const cityValues=forecast?(await kho.danhSachQuan()).map(x=>forecastValue(x.ma,year)):values.map(x=>x.gia_tri),cityValid=cityValues.filter(Number.isFinite),cityMean=cityValid.length===24?cityValid.reduce((s,v)=>s+v,0)/24:null;
 const total=area(buffer),inside=parts.reduce((s,p)=>s+p.area,0),{validArea,mean,sorted}=tongHop(parts);
 async function period(y,periodMonth=month){const vals=y<=2025?await kho.giaTriQuan(thong_so,y,periodMonth):null;let sum=0,a=0;for(const p of parts){const v=vals?(vals.find(x=>x.ma===p.ma)?.gia_tri??null):forecastValue(p.ma,y);if(Number.isFinite(v)){sum+=v*p.area;a+=p.area}}return {nam:y,gia_tri:a?sum/a:null,ti_le_du_lieu:inside?a/inside:null};}
 const history=await Promise.all(Array.from({length:6},(_,i)=>period(2020+i))),future=await Promise.all(Array.from({length:10},(_,i)=>period(2026+i)));
 const monthly=await Promise.all(Array.from({length:12},async(_,i)=>({thang:i+1,...await period(2025,i+1)})));
 res.json({tam:[lon,lat],ban_kinh_m:r,thong_so:param,nam:year,thang:month,loai_du_lieu:forecast?'du_bao':'lich_su',vung_dem:{type:'Polygon',coordinates:[ring.map(back)]},khu_vuc:parts,dien_tich_vung_dem:total,dien_tich_trong:inside,dien_tich_ngoai:Math.max(0,total-inside),ti_le_bao_phu:inside/total,so_o_luoi:cellCount,trung_binh:mean,trung_binh_thanh_pho:cityMean,thap_nhat:sorted[0]||null,cao_nhat:sorted.at(-1)||null,ti_le_du_lieu:inside?validArea/inside:null,lich_su:history,du_bao:future,thang_2025:monthly,dung_sai_m2:DUNG_SAI_M2,canh_bao:'Diện tích EPSG:32648; giao cắt trên 0,01 m²; nếu ranh giới chồng lấn, phần chung được phân cho mã quận/huyện xếp trước. Trung bình vùng dùng trọng số diện tích giao quận/huyện có dữ liệu; trung bình thành phố không trọng số 24 quận/huyện. Ô lưới không phải quan trắc độc lập. Vùng đệm không mô tả phát tán. Dự báo sau 2026 là ngoại suy chưa kiểm định theo chân trời tương ứng.'});
});module.exports=router;
