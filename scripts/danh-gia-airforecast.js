/* Đánh giá đối chứng ngoại suy 12 tháng. Không sửa dữ liệu nghiên cứu. */
const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });
const { khoiTaoKho } = require('../server/kho');

const PARAMS = ['pm25', 'pm10', 'no2', 'co', 'so2', 'o3'];
function finite(v) { return v !== null && v !== undefined && Number.isFinite(Number(v)); }
function metrics(actual, predicted, history) {
  const pairs=actual.map((v,i)=>[v,predicted[i]]).filter(([a,p])=>finite(a)&&finite(p)).map(([a,p])=>[Number(a),Number(p)]);
  if(!pairs.length)return null;
  const errors=pairs.map(([a,p])=>Math.abs(a-p));
  const diffs=history.slice(12).map((v,i)=>finite(v)&&finite(history[i])?Math.abs(Number(v)-Number(history[i])):null).filter(v=>v!==null);
  const denom=diffs.length?diffs.reduce((a,b)=>a+b,0)/diffs.length:null;
  return { n:pairs.length, mae:errors.reduce((a,b)=>a+b,0)/pairs.length, rmse:Math.sqrt(errors.reduce((a,b)=>a+b*b,0)/pairs.length), mase:denom>0?errors.reduce((a,b)=>a+b,0)/pairs.length/denom:null };
}
function predict(model,history) {
  if(model==='seasonal_naive')return history.slice(-12);
  const last=history[history.length-1];return Array(12).fill(finite(last)?Number(last):null);
}
function evaluate(rows) {
  const indexed=new Map(rows.map(r=>[`${r.nam}-${r.thang}`,r.tb]));
  const year=y=>Array.from({length:12},(_,i)=>indexed.get(`${y}-${i+1}`)??null);
  const train=[2020,2021,2022,2023].flatMap(year), validation=year(2024), test=year(2025);
  const models=['persistence','seasonal_naive'];
  const validationScores=models.map(model=>({model,...metrics(validation,predict(model,train),train)})).filter(x=>x.n===12);
  validationScores.sort((a,b)=>a.mae-b.mae);
  if(!validationScores.length||test.some(v=>!finite(v)))return {status:'khong_du_du_lieu'};
  const selected=validationScores[0].model, finalHistory=train.concat(validation);
  return { status:'chi_danh_gia_chua_cong_bo', selected, validation:validationScores, test:metrics(test,predict(selected,finalHistory),finalHistory), train_end:'2023-12', validation_period:'2024-01/2024-12', test_period:'2025-01/2025-12', horizon_months:12, observations:rows.filter(r=>finite(r.tb)).length, note:'Trung bình không trọng số giữa các quận theo API hiện tại; kiểm định một lần 12 tháng, chưa đủ cơ sở công bố dự báo đến 2035.' };
}
async function main(){
  const kho=await khoiTaoKho();try{
    const params=await kho.layThongSo();const results={};
    for(const ma of PARAMS){const rows=await kho.chuoiThoiGian(ma,null,null,null);results[ma]={unit:params.find(p=>p.ma===ma)?.don_vi||null,...evaluate(rows)};}
    const artifact={created_at:new Date().toISOString(),source_mode:kho.cheDo,models:['persistence','seasonal_naive'],results};
    const out=path.join(__dirname,'..','data','airforecast-validation.json');fs.writeFileSync(out,JSON.stringify(artifact,null,2)+'\n');console.log('Đã ghi kết quả kiểm định:',out);
  }finally{if(kho.dong)await kho.dong();}
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1});
module.exports={metrics,predict,evaluate};
