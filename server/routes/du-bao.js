const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { layKho } = require('../kho');
const { loi400 } = require('../loi');
const router = express.Router();
const dir = path.join(__dirname, '..', '..', 'data', 'du_bao');
const read = name => JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
let cache;
function artifacts() { if (!cache) { const metadata=read('thong_tin_du_bao.json');const hash=crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname,'..','..','data','thong_ke_thang.json'))).digest('hex');if(hash!==metadata.source_sha256) throw new Error('Dữ liệu lịch sử đã thay đổi; cần huấn luyện lại dự báo.');cache={predictions:read('ket_qua_du_bao.json'),metrics:read('chi_so_mo_hinh.json'),selection:read('lua_chon_mo_hinh.json'),metadata}; }return cache; }
router.get('/du-bao', async (req,res) => {
  const code=String(req.query.thong_so||'pm25'), year=Number(req.query.nam||2026), month=req.query.thang?Number(req.query.thang):null, area=String(req.query.ma_quan||'');
  const params=await layKho().layThongSo(), districts=await layKho().danhSachQuan();
  if(!params.some(p=>p.ma===code)||!Number.isInteger(year)||year<2026||year>2035||(month!==null&&(!Number.isInteger(month)||month<1||month>12))||(area&&!districts.some(d=>d.ma===area))) throw loi400('Bộ lọc dự báo không hợp lệ');
  const a=artifacts(), rows=a.predictions.filter(r=>r.thong_so===code&&r.nam===year&&(!month||r.thang===month));
  const regions=districts.map(d=>{const values=rows.filter(r=>r.ma_quan===d.ma);return {...d,gia_tri:values.length===(month?1:12)?values.reduce((s,r)=>s+r.gia_tri,0)/values.length:null,model:values[0]?.model||null};});
  const historic=await layKho().giaTriQuan(code,2025,month);
  const target=area||null, mean=values=>values.length&&values.every(Number.isFinite)?values.reduce((s,v)=>s+v,0)/values.length:null;
  const history=await Promise.all([2020,2021,2022,2023,2024,2025].map(async y=>{const all=await layKho().giaTriQuan(code,y,month),r=all.find(x=>x.ma===target);return {nam:y,gia_tri:target?(r?.gia_tri??null):mean(all.map(x=>x.gia_tri))};}));
  const future=Array.from({length:10},(_,i)=>2026+i).map(y=>{const vals=a.predictions.filter(r=>r.thong_so===code&&(!target||r.ma_quan===target)&&r.nam===y&&(!month||r.thang===month));return {nam:y,gia_tri:vals.length===(month?1:12)*(target?1:districts.length)?mean(vals.map(r=>r.gia_tri)):null};});
  const monthlyHistory=await layKho().chuoiThoiGian(code,target,null,null);
  const monthlyFuture=target?a.predictions.filter(r=>r.thong_so===code&&r.ma_quan===target):Array.from({length:120},(_,i)=>{const nam=2026+Math.floor(i/12),thang=i%12+1,vals=a.predictions.filter(r=>r.thong_so===code&&r.nam===nam&&r.thang===thang);return {nam,thang,gia_tri:vals.length===districts.length?mean(vals.map(r=>r.gia_tri)):null};});
  const city={ma:'',ten:'Toàn TP.HCM',gia_tri:mean(regions.map(r=>r.gia_tri)),model:null};
  res.json({thong_so:params.find(p=>p.ma===code),nam:year,thang:month,ma_quan:target,khu_vuc:regions,tong_quan:city,hien_trang:historic,lich_su:history,du_bao:future,lich_su_thang:monthlyHistory,du_bao_thang:monthlyFuture,danh_gia:target?(a.metrics.find(r=>r.thong_so===code&&r.ma_quan===target)||null):null,metadata:a.metadata});
});
router.get('/du-bao/xuat',async(req,res)=>{const code=String(req.query.thong_so||''),year=Number(req.query.nam),month=req.query.thang?Number(req.query.thang):null,area=String(req.query.ma_quan||'');if(!['pm25','pm10','no2','co','so2','o3'].includes(code)||!Number.isInteger(year)||year<2026||year>2035||(month!==null&&(!Number.isInteger(month)||month<1||month>12))||(area&&!(await layKho().danhSachQuan()).some(d=>d.ma===area)))throw loi400('Bộ lọc không hợp lệ');const rows=artifacts().predictions.filter(r=>r.thong_so===code&&r.nam===year&&(!area||r.ma_quan===area)&&(!month||r.thang===month));res.type('text/csv; charset=utf-8').attachment('du-bao-'+code+'.csv').send('\ufeffthong_so,ma_quan,nam,thang,gia_tri,model\n'+rows.map(r=>[r.thong_so,r.ma_quan,r.nam,r.thang,r.gia_tri,r.model].join(',')).join('\n'));});
module.exports=router;
