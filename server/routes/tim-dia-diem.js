const express=require('express');
const router=express.Router(),cache=new Map();let last=0,queue=Promise.resolve();
router.get('/ban-do/tim-dia-diem',async(req,res)=>{
 const q=String(req.query.q||'').trim();if(q.length<3||q.length>180)return res.status(400).json({loi:'Nhập từ 3 đến 180 ký tự.'});
 const key=q.toLocaleLowerCase('vi'),entry=cache.get(key);if(entry&&Date.now()-entry.at<86400000)return res.json(entry.data);
 const work=queue.then(async()=>{const saved=cache.get(key);if(saved&&Date.now()-saved.at<86400000)return saved.data;
  async function search(query){const wait=Math.max(0,1100-(Date.now()-last));if(wait)await new Promise(resolve=>setTimeout(resolve,wait));last=Date.now();const url=new URL(process.env.GEOCODER_URL||'https://nominatim.openstreetmap.org/search');url.search=new URLSearchParams({q:query,format:'jsonv2',addressdetails:'1',limit:'8',countrycodes:'vn','accept-language':'vi',viewbox:'106.3,11.2,107.1,10.3',bounded:'0'});const response=await fetch(url,{headers:{'User-Agent':'AIRHCM-WebGIS/1.0 (https://github.com/Lequochuy18040/KhongKhiHCM)'},signal:AbortSignal.timeout(12000)});if(!response.ok)throw Error('Dịch vụ địa điểm trả về HTTP '+response.status);return response.json();}
  let rows=await search(q);if(!rows.length){const simplified=q.replace(/\bTP\.?\s*H\.?\s*C\.?\s*M\.?\b/gi,'Hồ Chí Minh').replace(/^trường\s+đại\s+học\s+/i,'').replace(/\s+và\s+/gi,' ').trim();if(simplified!==q&&simplified.length>=3)rows=await search(simplified);}
  const data=rows.map(x=>({ten:x.name||x.display_name.split(',')[0],dia_chi:x.display_name,lat:Number(x.lat),lng:Number(x.lon),loai:x.type})).filter(x=>Number.isFinite(x.lat)&&Number.isFinite(x.lng)).slice(0,8);cache.set(key,{at:Date.now(),data});if(cache.size>500)cache.delete(cache.keys().next().value);return data;});queue=work.catch(()=>{});try{res.json(await work)}catch(err){res.status(503).json({loi:'Không kết nối được dịch vụ địa điểm. Vui lòng thử lại.'})}
});module.exports=router;
