const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const express = require('express');
const compression = require('compression');
const helmet = require('helmet');
const morgan = require('morgan');
const { khoiTaoKho, layKho } = require('./kho');
const { xuLyKhongTimThay, xuLyLoiTapTrung } = require('./loi');

const CONG = Number(process.env.PORT) || 3000;
const THU_MUC_TINH = path.join(__dirname, '..', 'public');

// Keep the public address at / while existing pages retain their own lifecycle.
const TRANG_UNG_DUNG = `<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Chất lượng không khí TP.HCM</title>
<link rel="icon" href="/images/logo-hcmunre.png">
<style>
html,body{width:100%;height:100%;margin:0;overflow:hidden;background:#f6fbf6}
#app-frame{display:block;width:100%;height:100%;border:0}
@media print{@page{size:A4 portrait;margin:10mm}html,body{width:190mm;height:auto;overflow:visible}#app-frame{width:190mm;height:270mm}}
</style></head><body>
<iframe id="app-frame" title="Chất lượng không khí TP.HCM"></iframe>
<noscript><a href="/index.html">Mở trang tổng quan</a></noscript>
<script>
(function(){
  const frame=document.getElementById('app-frame');
  const pages=['/index.html','/ban-do.html','/tra-cuu.html','/thong-ke.html','/so-sanh.html','/du-bao.html','/phuong-phap.html','/quan-tri.html'];
  const key='khk_current_page';
  function pageUrl(value){
    try{const url=new URL(value,location.origin);return url.origin===location.origin&&pages.includes(url.pathname)?url.pathname+url.search+url.hash:null;}catch(e){return null;}
  }
  function remember(){
    try{
      const url=pageUrl(frame.contentWindow.location.href);
      if(url)sessionStorage.setItem(key,url);
      document.title=frame.contentDocument.title||'Chất lượng không khí TP.HCM';
    }catch(e){}
  }
  frame.addEventListener('load',function(){
    remember();
    try{
      const doc=frame.contentDocument;
      frame.title=doc.title||'Chất lượng không khí TP.HCM';
      frame.contentWindow.addEventListener('hashchange',remember);
      frame.contentWindow.addEventListener('pagehide',remember);
      doc.addEventListener('click',function(event){
        const anchor=event.target.closest('a[href]');
        if(!anchor)return;
        const url=new URL(anchor.href,location.origin);
        if(url.origin!==location.origin){anchor.target='_blank';anchor.rel='noopener noreferrer';}
      });
    }catch(e){}
  });
  window.addEventListener('beforeunload',remember);
  let saved=null;
  try{saved=pageUrl(sessionStorage.getItem(key));}catch(e){}
  const initial=new URL(saved||'/index.html',location.origin);
  frame.src=initial.pathname+initial.search+initial.hash;
})();
</script></body></html>`;

function taoUngDung() {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false, referrerPolicy: { policy: 'strict-origin-when-cross-origin' } }));
  app.use(compression());
  app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
  app.use(express.json({ limit: '1mb' }));

  const api = express.Router();
  api.use((req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  api.use((req, res, next) => {
    if (layKho().cheDo === 'file' && !['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.path !== '/airbot' && req.path !== '/ban-do/vung-dem') {
      return res.status(403).json({ loi: 'Chế độ dữ liệu file chỉ cho phép đọc.' });
    }
    next();
  });
  api.use(require('./routes/danh-muc'));
  api.use(require('./routes/ban-do'));
  api.use(require('./routes/tim-dia-diem'));
  api.use(require('./routes/vung-dem'));
  api.use(require('./routes/thong-ke'));
  api.use(require('./routes/du-bao'));
  api.use(require('./routes/airbot'));
  api.use(require('./routes/xuat'));
  api.use(require('./routes/auth'));
  api.use(require('./routes/quan-tri'));
  api.use(xuLyKhongTimThay);

  app.use('/api', api);
  app.get('/', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.type('html').send(TRANG_UNG_DUNG);
  });
  app.use(express.static(THU_MUC_TINH, {
    extensions: ['html'], maxAge: '1h',
    setHeaders(res, file) {
      if (/\.html$/i.test(file)) res.setHeader('Cache-Control', 'no-cache');
      else if (/\.(css|js)$/i.test(file)) res.setHeader('Cache-Control', res.req.query.v === 'ui-20261207-3' ? 'public, max-age=3600' : 'no-cache');
    }
  }));
  app.use(xuLyKhongTimThay);
  app.use(xuLyLoiTapTrung);
  return app;
}

async function khoiDong() {
  await khoiTaoKho();
  const app = taoUngDung();
  app.listen(CONG, () => {
    console.log(`[server] WebGIS chất lượng không khí TP.HCM đang chạy tại http://localhost:${CONG}`);
  });
}

if (require.main === module) {
  khoiDong().catch((err) => {
    console.error('[server] Không khởi động được:', err.message);
    process.exit(1);
  });
}

module.exports = { taoUngDung, khoiDong };
