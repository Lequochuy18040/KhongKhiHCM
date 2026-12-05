const fs=require('fs'),path=require('path'),crypto=require('crypto');
const root=path.join(__dirname,'..','..','data'),dir=path.join(root,'du_bao');
function bam(bytes){return crypto.createHash('sha256').update(bytes).digest('hex');}
function kiemTraNguon(bytes,metadata){
  const lf=Buffer.from(bytes.toString('latin1').replace(/\r\n/g,'\n'),'latin1');
  const candidates=[bam(lf)];
  // Historical metadata used raw Windows CRLF bytes; only line endings may differ.
  if(!metadata.source_hash_method)candidates.push(bam(Buffer.from(lf.toString('latin1').replace(/\n/g,'\r\n'),'latin1')));
  return candidates.includes(metadata.source_sha256);
}
let cache,signature;
function layDuBao(){
 const paths=['thong_ke_thang.json','du_bao/thong_tin_du_bao.json','du_bao/ket_qua_du_bao.json','du_bao/chi_so_mo_hinh.json','du_bao/lua_chon_mo_hinh.json'].map(x=>path.join(root,x));
 const key=paths.map(p=>{const s=fs.statSync(p);return s.mtimeMs+':'+s.size;}).join('|');
 if(cache&&key===signature)return cache;
 const metadata=JSON.parse(fs.readFileSync(paths[1],'utf8'));
 if(!kiemTraNguon(fs.readFileSync(paths[0]),metadata))throw new Error('Dữ liệu lịch sử đã thay đổi; không thể sử dụng dự báo.');
 cache={metadata,predictions:JSON.parse(fs.readFileSync(paths[2],'utf8')),metrics:JSON.parse(fs.readFileSync(paths[3],'utf8')),selection:JSON.parse(fs.readFileSync(paths[4],'utf8'))};signature=key;return cache;
}
module.exports={kiemTraNguon,layDuBao};
