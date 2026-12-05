const assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs');
const {kiemTraNguon}=require('../server/kho/du-bao-toan-ven');
const lf=fs.readFileSync('data/thong_ke_thang.json').toString('utf8').replace(/\r\n/g,'\n');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const legacy={source_sha256:hash(lf.replace(/\n/g,'\r\n'))},canonical={source_sha256:hash(lf),source_hash_method:'sha256-lf'};
for(const metadata of [legacy,canonical])for(const text of [lf,lf.replace(/\n/g,'\r\n')])assert(kiemTraNguon(Buffer.from(text),metadata));
for(const metadata of [legacy,canonical])assert(!kiemTraNguon(Buffer.from(lf.replace('2020','2021')),metadata));
console.log('LF, CRLF, legacy and modified source: PASS');
