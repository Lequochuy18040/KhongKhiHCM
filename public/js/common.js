(function () {
  { const css=document.createElement('link');css.rel='stylesheet';css.href='css/airbot.css';document.head.appendChild(css);const js=document.createElement('script');js.src='js/airbot.js';js.defer=true;document.head.appendChild(js); }
  if (!document.querySelector('link[href="css/portal.css"]')) { const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'css/portal.css'; document.head.appendChild(css); }
  { const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'css/ux.css'; document.head.appendChild(css); }
  { const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'css/monitoring.css'; document.head.appendChild(css); }
  { const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'css/typography.css'; document.head.appendChild(css); }
  { const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'css/ui-consistency.css'; document.head.appendChild(css); }
  const NAV = [
    { href: 'index.html', label: 'Trang chủ' },
    { href: 'ban-do.html', label: 'Bản đồ' },
    { href: 'tra-cuu.html', label: 'Tra cứu' },
    { href: 'thong-ke.html', label: 'Thống kê' },
    { href: 'so-sanh.html', label: 'So sánh' },
    { href: 'du-bao.html', label: 'Dự báo' },
    { href: 'phuong-phap.html', label: 'Dữ liệu & phương pháp' },
    { href: 'quan-tri.html', label: 'Quản trị' }
  ];

  const YEARS = [2020, 2021, 2022, 2023, 2024, 2025];

  const FALLBACK_PARAMS = [
    { ma: 'pm25', ten: 'PM2.5', don_vi: 'µg/m³', nguon: 'MODIS/MAIAC AOD (MCD19A2)', loai: 'uoc_tinh', thang_mau: ['#4f9d69', '#a6c35a', '#efd25a', '#eb9a3f', '#d6533c', '#8e2f5a'], nguong_mau: [10, 20, 25, 35, 50, 75] },
    { ma: 'pm10', ten: 'PM10', don_vi: 'µg/m³', nguon: 'MODIS/MAIAC AOD (MCD19A2)', loai: 'uoc_tinh', thang_mau: ['#4f9d69', '#a6c35a', '#efd25a', '#eb9a3f', '#d6533c', '#8e2f5a'], nguong_mau: [20, 40, 50, 75, 100, 150] },
    { ma: 'no2', ten: 'NO₂', don_vi: 'µmol/m²', nguon: 'Sentinel-5P TROPOMI', loai: 'cot_khi', thang_mau: ['#199ce3', '#32d52d', '#e63732'], nguong_mau: [17.19, 51.77, 64.9, 106.87] },
    { ma: 'co', ten: 'CO', don_vi: 'mmol/m²', nguon: 'Sentinel-5P TROPOMI', loai: 'cot_khi', thang_mau: ['#fee8c8', '#fdbb84', '#b30000'], nguong_mau: [28.83, 33.8, 35.42, 38.26] },
    { ma: 'so2', ten: 'SO₂', don_vi: 'µmol/m²', nguon: 'Sentinel-5P TROPOMI', loai: 'cot_khi', thang_mau: ['#0000ff', '#ffff00', '#ff0000'], nguong_mau: [15.47, 56.8, 77.57, 147.63] },
    { ma: 'o3', ten: 'O₃', don_vi: 'mmol/m²', nguon: 'Sentinel-5P TROPOMI', loai: 'cot_khi', thang_mau: ['#efedf5', '#bcbddc', '#756bb1'], nguong_mau: [104.57, 116.29, 120.44, 128.93] }
  ];

  const DIVERGING = ['#2b5c8a', '#6f9cc1', '#bcd2e3', '#f1efe9', '#efc1a8', '#d27a5a', '#9e2f24'];

  function currentPage() {
    const p = location.pathname.split('/').pop();
    return p === '' ? 'index.html' : p;
  }

  function renderHeader() {
    const host = document.getElementById('site-header');
    if (!host) return;
    const cur = currentPage();
    host.className = 'site-header';
    host.innerHTML =
      '<div class="portal-mast"><a class="portal-brand" href="index.html"><img src="images/logo-hcmunre.png" alt="Logo Trường Đại học Tài nguyên và Môi trường TP.HCM"><span><small>ĐỒ ÁN TỐT NGHIỆP · VIỄN THÁM VÀ GIS</small><strong>HỆ THỐNG ĐÁNH GIÁ CHẤT LƯỢNG KHÔNG KHÍ TP. HỒ CHÍ MINH</strong></span></a></div><div class="site-header__bar">' +
      '<button class="nav-toggle" type="button" aria-label="Mở menu" aria-expanded="false"><i data-lucide="menu"></i></button>' +
      '<nav class="nav" aria-label="Điều hướng chính">' +
      NAV.map((n, i) => '<a href="' + n.href + '"' + (n.href === cur ? ' class="is-active" aria-current="page"' : '') + '><i data-lucide="' + ['house','map-pinned','search','chart-column','arrow-left-right','chart-no-axes-combined','layers','settings'][i] + '"></i>' + n.label + '</a>').join('') +
      '</nav></div><div class="scale-strip" aria-hidden="true">' +
      FALLBACK_PARAMS[0].thang_mau.map((c) => '<span style="background:' + c + '"></span>').join('') +
      '</div>';
    const btn = host.querySelector('.nav-toggle');
    const nav = host.querySelector('.nav');
    btn.addEventListener('click', () => {
      const open = nav.classList.toggle('is-open');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }

  function renderFooter() {
    const host = document.getElementById('site-footer');
    if (!host) return;
    host.className = 'site-footer';
    if (document.body.classList.contains('overview')) { host.innerHTML = '<div class="analysis-footer"><img src="images/logo-hcmunre.png" alt="Logo Trường Đại học Tài nguyên và Môi trường TP.HCM"><div><strong>HỆ THỐNG ĐÁNH GIÁ CHẤT LƯỢNG KHÔNG KHÍ TP. HỒ CHÍ MINH</strong><p>Đồ án tốt nghiệp · Viễn thám và GIS<br>Trường Đại học Tài nguyên và Môi trường TP.HCM</p></div><div class="analysis-footer-source">Giai đoạn nghiên cứu 2020–2025<br>Sentinel-5P · MODIS/MAIAC · Google Earth Engine · PostGIS</div></div>'; return; }
    host.innerHTML =
      '<div class="wrap"><span>Đồ án tốt nghiệp · Khoa Công nghệ thông tin, Trường ĐH Tài nguyên và Môi trường TP.HCM</span>' +
      '<span class="mono">Sentinel-5P · MODIS/MAIAC · Google Earth Engine · PostGIS</span></div>';
  }

  function icons() {
    if (window.lucide && window.lucide.createIcons) window.lucide.createIcons({ attrs: { 'stroke-width': 1.6 } });
  }

  let paramsPromise = null;
  function loadParams() {
    if (!paramsPromise) {
      paramsPromise = API.cached('/thong-so')
        .then((list) => {
          if (!Array.isArray(list) || !list.length) list = FALLBACK_PARAMS;
          return list.map((p) => {
            const fb = FALLBACK_PARAMS.find((f) => f.ma === p.ma) || {};
            const pm = PM_SCALES[p.ma];
            return Object.assign({}, fb, p, {
              thang_mau: pm ? pm.colors.slice() : (p.thang_mau && p.thang_mau.length) ? p.thang_mau : fb.thang_mau,
              nguong_mau: pm ? [pm.min, pm.p33, pm.p67, pm.max] : (p.nguong_mau && p.nguong_mau.length) ? p.nguong_mau : fb.nguong_mau
            });
          });
        })
        .catch(() => FALLBACK_PARAMS.map(p => {
          const pm = PM_SCALES[p.ma];
          return pm ? { ...p, thang_mau: pm.colors.slice(), nguong_mau: [pm.min, pm.p33, pm.p67, pm.max] } : p;
        }));
    }
    return paramsPromise;
  }

  function hexToRgb(h) {
    const s = h.replace('#', '');
    const f = s.length === 3 ? s.split('').map((c) => c + c).join('') : s;
    return [parseInt(f.slice(0, 2), 16), parseInt(f.slice(2, 4), 16), parseInt(f.slice(4, 6), 16)];
  }
  function rgbToHex(r) {
    return '#' + r.map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('');
  }
  function mix(a, b, t) {
    const A = hexToRgb(a);
    const B = hexToRgb(b);
    return rgbToHex([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]);
  }

  function makeScale(colors, stops) {
    // One more boundary than colors denotes discrete classes rather than interpolation.
    if (stops && stops.length === colors.length + 1) {
      const boundaries = stops.slice();
      const min = boundaries[0], max = boundaries[boundaries.length - 1];
      return {
        colors, stops: boundaries, min, max, discrete: true,
        color(value) {
          if (value === null || value === undefined || value === '' || !Number.isFinite(Number(value))) return null;
          const index = boundaries.slice(1, -1).findIndex(boundary => Number(value) <= boundary);
          return colors[index < 0 ? colors.length - 1 : index];
        },
        pos(value) {
          if (value === null || value === undefined || !Number.isFinite(Number(value))) return 0;
          const v = Number(value);
          if (v <= min) return 0;
          if (v >= max) return 1;
          const index = boundaries.slice(1).findIndex(boundary => v <= boundary);
          const width = boundaries[index + 1] - boundaries[index];
          return (index + (width ? (v - boundaries[index]) / width : 0)) / colors.length;
        },
        gradient() { return 'linear-gradient(to right,' + colors.map((color, i) => color + ' ' + i / colors.length * 100 + '%,' + color + ' ' + (i + 1) / colors.length * 100 + '%').join(',') + ')'; }
      };
    }
    let s = stops && stops.length === colors.length ? stops.slice() : null;
    if (!s) {
      const lo = stops && stops.length ? Math.min.apply(null, stops) : 0;
      const hi = stops && stops.length ? Math.max.apply(null, stops) : 1;
      s = colors.map((_, i) => lo + ((hi - lo) * i) / (colors.length - 1));
    }
    const min = s[0];
    const max = s[s.length - 1];
    function color(v) {
      if (v === null || v === undefined || v === '' || !Number.isFinite(Number(v))) return null;
      if (v <= min) return colors[0];
      if (v >= max) return colors[colors.length - 1];
      for (let i = 0; i < s.length - 1; i++) {
        if (v >= s[i] && v <= s[i + 1]) {
          const t = s[i + 1] === s[i] ? 0 : (v - s[i]) / (s[i + 1] - s[i]);
          return mix(colors[i], colors[i + 1], t);
        }
      }
      return colors[colors.length - 1];
    }
    function pos(v) { return max === min ? 0 : Math.max(0, Math.min(1, (v - min) / (max - min))); }
    function gradient() {
      return 'linear-gradient(to right,' + colors.map((c, i) => c + ' ' + (pos(s[i]) * 100).toFixed(2) + '%').join(',') + ')';
    }
    return { color, pos, gradient, stops: s, colors, min, max };
  }

  // Phân vị liên tục từ trung bình tháng của 24 quận/huyện, 2020–2025.
  // Cố định theo tập nghiên cứu, không tính lại khi thay đổi bộ lọc.
  const PM_SCALES = {
    pm25: { colors: ['#F5E9BD', '#DCA064', '#91434B'], min: 9.97, p33: 19.913333333333334, p67: 24.043333333333333, max: 46.55 },
    pm10: { colors: ['#F4E6C8', '#D4A36D', '#945D3D'], min: 16.65, p33: 38.156666666666666, p67: 46.27333333333333, max: 79.27 }
  };
  const PM_MISSING = '#B0B7BE';

  function paramScale(p) {
    const fixed = PM_SCALES[p.ma];
    if (fixed && fixed.p33 >= fixed.p67) throw new Error('Không thể tạo ba mức phân vị phân biệt cho ' + p.ma);
    const result = fixed ? makeScale(fixed.colors, [fixed.min, fixed.p33, fixed.p67, fixed.max]) : makeScale(p.thang_mau, p.nguong_mau);
    if (fixed) { result.classificationNote = 'Phân mức tương đối theo dữ liệu nghiên cứu giai đoạn 2020–2025, không phải AQI hoặc đánh giá mức độ ảnh hưởng sức khỏe.'; result.precision = 5; result.label = value => result.color(value) === null ? 'Thiếu dữ liệu' : Number(value) <= fixed.p33 ? 'Thấp' : Number(value) <= fixed.p67 ? 'Trung bình' : 'Cao'; }
    if (result.discrete && ['no2', 'so2', 'co', 'o3'].includes(p.ma)) result.classificationNote = 'Phân mức tương đối theo dữ liệu ' + p.ten + ' 2020–2025, không phải ngưỡng sức khỏe.';
    return result;
  }

  function pmReferenceScale(ma) {
    const threshold = { pm25: 25, pm10: 50 }[ma];
    if (!threshold) return null;
    const result = makeScale(['#66A876', '#CF6852'], [0, threshold * 2]);
    result.threshold = threshold;
    result.color = value => value === null || value === undefined || value === '' || !Number.isFinite(Number(value)) ? null : Number(value) <= threshold ? '#66A876' : '#CF6852';
    result.label = value => result.color(value) === null ? 'Thiếu dữ liệu' : Number(value) <= threshold ? 'Không vượt mốc năm' : 'Vượt mốc năm';
    result.gradient = () => 'linear-gradient(to right,#66A876 0%,#66A876 50%,#CF6852 50%,#CF6852 100%)';
    return result;
  }

  function divergingScale(maxAbs) {
    const m = maxAbs && maxAbs > 0 ? maxAbs : 1;
    const n = DIVERGING.length;
    const stops = DIVERGING.map((_, i) => -m + (2 * m * i) / (n - 1));
    return makeScale(DIVERGING, stops);
  }

  function niceTick(v) {
    const value = Number(v), magnitude = Math.abs(value);
    if (!Number.isFinite(value)) return '–';
    if (magnitude && magnitude < 1e-12) return value.toExponential(1).replace('.', ',');
    const digits = magnitude && magnitude < 0.05 ? Math.min(12, Math.ceil(-Math.log10(magnitude)) + 1) : 1;
    return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: digits, useGrouping: false }).format(value);
  }

  function legendHTML(scale, title, unit, opts = {}) {
    if (scale.threshold !== undefined) {
      const threshold = fmt.num(scale.threshold, 0);
      const explanation = 'Mốc tham chiếu năm ' + threshold + ' µg/m³. Không phải AQI hay đánh giá sức khỏe; không phải ngưỡng theo tháng.';
      return '<div class="legend" title="' + escapeHtml(explanation) + '">' +
        (title ? '<div class="legend__title"><b>' + escapeHtml(title) + '</b><span>' + escapeHtml(unit || '') + '</span></div>' : '') +
        '<div class="legend__bar legend__bar--classes" role="img" aria-label="Không vượt mốc: ≤ ' + threshold + '; vượt mốc: > ' + threshold + '">' +
        '<span style="background:' + scale.colors[0] + ';color:#173b28" title="Không vượt mốc tham chiếu">Không vượt mốc</span><span style="background:' + scale.colors[1] + ';color:#fff" title="Vượt mốc tham chiếu">Vượt mốc</span></div>' +
        '<div class="legend__ticks legend__ticks--binary"><span style="left:25%">≤ ' + threshold + '</span><span style="left:75%">> ' + threshold + '</span></div></div>';
    }
    if (scale.discrete) {
      const labels = scale.colors.length === 3 ? ['Thấp', 'Trung bình', 'Cao'] : scale.colors.map((_, i) => 'Mức ' + (i + 1));
      const number = niceTick;
      const ranges = scale.colors.map((color, i) => {
          const range = i === 0 ? '≤ ' + number(scale.stops[1]) : i === scale.colors.length - 1 ? '> ' + number(scale.stops[i]) : '> ' + number(scale.stops[i]) + ' – ≤ ' + number(scale.stops[i + 1]);
          return labels[i] + ': ' + range;
      });
      const ticks = scale.stops.map((value, i) => '<span style="left:' + i / scale.colors.length * 100 + '%">' + number(value) + '</span>').join('');
      const details = '<div class="legend__ticks">' + ticks + '</div>';
      return '<div class="legend" title="' + escapeHtml((scale.classificationNote || '') + (scale.precision ? ' Giá trị hiển thị được làm tròn; phân loại dùng ngưỡng đầy đủ.' : '')) + '">' +
        (title ? '<div class="legend__title"><b>' + escapeHtml(title) + '</b><span>' + escapeHtml(unit || '') + '</span></div>' : '') +
        '<div class="legend__bar legend__bar--classes" role="img" aria-label="' + escapeHtml(ranges.join('; ')) + '">' +
        scale.colors.map((color, i) => '<span style="background:' + color + ';color:' + (hexToRgb(color).reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0) > 150 ? '#173b28' : '#fff') + '" title="' + escapeHtml(ranges[i]) + '">' + escapeHtml(labels[i]) + '</span>').join('') + '</div>' +
        details + '</div>';
    }
    const ticks = (opts.ticks || scale.stops).map((v) => '<span style="left:' + (scale.pos(v) * 100).toFixed(2) + '%">' + (opts.tickFmt ? opts.tickFmt(v) : niceTick(v)) + '</span>').join('');
    return '<div class="legend" title="' + escapeHtml(scale.classificationNote || '') + '">' +
      (title ? '<div class="legend__title"><b>' + title + '</b><span>' + (unit || '') + '</span></div>' : '') +
      '<div class="legend__bar" style="background:' + scale.gradient() + '"></div>' +
      '<div class="legend__ticks">' + ticks + '</div>' +
      '</div>';
  }

  function toast(msg, type) {
    let stack = document.querySelector('.toast-stack');
    if (!stack) {
      stack = document.createElement('div');
      stack.className = 'toast-stack';
      stack.setAttribute('role', 'status');
      document.body.appendChild(stack);
    }
    const el = document.createElement('div');
    el.className = 'toast' + (type === 'error' ? ' toast--error' : '');
    el.textContent = msg;
    stack.appendChild(el);
    setTimeout(() => el.remove(), type === 'error' ? 6000 : 3500);
  }

  function confirmDialog({ title, message, okText = 'Xác nhận', danger = false }) {
    return new Promise((resolve) => {
      const back = document.createElement('div');
      back.className = 'dialog-backdrop';
      back.innerHTML =
        '<div class="dialog" role="dialog" aria-modal="true" aria-labelledby="dlg-t">' +
        '<h3 id="dlg-t"></h3><p class="muted"></p>' +
        '<div class="dialog__actions"><button type="button" class="btn btn--ghost" data-a="no">Hủy</button>' +
        '<button type="button" class="btn' + (danger ? ' btn--danger' : '') + '" data-a="yes"></button></div></div>';
      back.querySelector('h3').textContent = title;
      back.querySelector('p').textContent = message;
      back.querySelector('[data-a="yes"]').textContent = okText;
      function close(v) { document.removeEventListener('keydown', onKey); back.remove(); resolve(v); }
      function onKey(e) { if (e.key === 'Escape') close(false); }
      back.addEventListener('click', (e) => {
        if (e.target === back) close(false);
        const a = e.target.closest('[data-a]');
        if (a) close(a.dataset.a === 'yes');
      });
      document.addEventListener('keydown', onKey);
      document.body.appendChild(back);
      back.querySelector('[data-a="no"]').focus();
    });
  }

  const BASEMAPS = {
    positron: { ten: 'Nền xám sáng', url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', opt: { maxZoom: 19, maxNativeZoom: 16, attribution: 'Nền: Esri, HERE, Garmin, &copy; OpenStreetMap' }, nhan: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}' },
    imagery: { ten: 'Ảnh vệ tinh Esri', url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', opt: { maxZoom: 19, attribution: 'Ảnh: Esri, Maxar, Earthstar Geographics' } },
    osm: { ten: 'OpenStreetMap', url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', fallback: 'https://tile.openstreetmap.de/{z}/{x}/{y}.png', opt: { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>' } }
  };

  const TILE_REF = { referrerPolicy: 'strict-origin-when-cross-origin' };

  function tileLayer(url, options) {
    return L.tileLayer(url, options);
  }

  function ensureLabelPane(map) {
    if (!map.getPane('nhan')) {
      const p = map.createPane('nhan');
      p.style.zIndex = 450;
      p.style.pointerEvents = 'none';
    }
  }

  function basemapLayer(key, map) {
    const b = BASEMAPS[key];
    const base = tileLayer(b.url, Object.assign({}, TILE_REF, b.opt));
    if (b.fallback) {
      let errors = 0, usingFallback = false, primaryTimer = null, primaryLoaded = false, fallbackTimer = null, fallbackLoaded = false;
      base.on('tileload', () => {
        if (!usingFallback) { primaryLoaded = true; clearTimeout(primaryTimer); return; }
        fallbackLoaded = true;
        clearTimeout(fallbackTimer);
      });
      base.on('remove', () => { clearTimeout(primaryTimer); clearTimeout(fallbackTimer); });
      function useFallback() {
        if (usingFallback || !base._map) return;
        usingFallback = true;
        // Re-add the same layer instead of calling setUrl's redraw. Leaflet
        // 1.9 redraw uses the fractional map zoom directly in tile URLs.
        const activeMap = base._map;
        activeMap.removeLayer(base);
        // The DE server publishes tiles through zoom 18; preserve map zoom 19
        // by letting Leaflet scale the nearest available tiles.
        base.options.maxNativeZoom = 18;
        base.options.attribution = b.opt.attribution + ' · Tiles: <a href="https://www.openstreetmap.de/">OpenStreetMap Deutschland</a>';
        base.setUrl(b.fallback, true);
        base.addTo(activeMap);
        base.bringToBack();
        fallbackTimer = setTimeout(() => {
          if (base._map !== activeMap || fallbackLoaded) return;
          // If both OSM hosts are unreachable, keep the map usable and make
          // the temporary provider explicit in both the control and attribution.
          activeMap.removeLayer(base);
          base.options.maxNativeZoom = undefined;
          base.options.attribution = 'Nền đường dự phòng: &copy; <a href="https://www.esri.com/">Esri</a>, HERE, Garmin, &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>';
          base.setUrl('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', true);
          base.addTo(activeMap);
          base.bringToBack();
          const choice = activeMap.getContainer().querySelector('.basemap-ctl input[value="osm"]')?.parentElement;
          if (choice && !choice.querySelector('.basemap-fallback-status')) {
            const status = document.createElement('small');
            status.className = 'basemap-fallback-status';
            status.textContent = ' · Esri tạm thời';
            choice.appendChild(status);
          }
          toast('Không tải được OpenStreetMap; đang dùng tạm nền đường Esri.', 'error');
        }, 12000);
      }
      base.on('add', () => {
        if (!usingFallback) primaryTimer = setTimeout(() => { if (!primaryLoaded) useFallback(); }, 8000);
      });
      base.on('tileerror', () => { if (!usingFallback && ++errors >= 3) useFallback(); });
    }
    if (!b.nhan || !map) return base;
    ensureLabelPane(map);
    const labels = tileLayer(b.nhan, Object.assign({}, TILE_REF, { maxZoom: 19, maxNativeZoom: 16, pane: 'nhan', opacity: 0.85 }));
    const g = L.layerGroup([base, labels]);
    g.bringToBack = () => { base.bringToBack(); return g; };
    return g;
  }

  function lightTiles() {
    return basemapLayer('positron');
  }

  function addBasemapControl(map, initial = 'positron', position = 'topright') {
    let current = basemapLayer(initial, map).addTo(map);
    current.bringToBack();
    const Ctl = L.Control.extend({
      onAdd() {
        const div = L.DomUtil.create('div', 'map-ctl basemap-ctl');
        div.innerHTML = '<div class="basemap-ctl__head" role="button" tabindex="0"><i data-lucide="layers"></i>Nền bản đồ</div>' +
          Object.keys(BASEMAPS).map((k) => '<label><input type="radio" name="bm-' + map._leaflet_id + '" value="' + k + '"' + (k === initial ? ' checked' : '') + '>' + BASEMAPS[k].ten + '</label>').join('');
        L.DomEvent.disableClickPropagation(div);
        L.DomEvent.disableScrollPropagation(div);
        div.querySelector('.basemap-ctl__head').addEventListener('click', () => div.classList.toggle('is-collapsed'));
        div.addEventListener('change', (e) => {
          if (e.target.name && e.target.name.indexOf('bm-') === 0) {
            div.querySelector('.basemap-fallback-status')?.remove();
            map.removeLayer(current);
            current = basemapLayer(e.target.value, map).addTo(map);
            current.bringToBack();
          }
        });
        if (window.innerWidth < 640) div.classList.add('is-collapsed');
        return div;
      }
    });
    map.addControl(new Ctl({ position }));
    icons();
  }

  const HCM_CENTER = [10.78, 106.70];
  const HCM_BOUNDS = [[10.35, 106.35], [11.17, 107.03]];

  function setupCharts() {
    if (!window.Chart) return;
    const C = window.Chart;
    if (document.fonts) document.fonts.ready.then(() => { Object.values(C.instances || {}).forEach(chart => chart.update('none')); });
    C.defaults.font.family = '"Roboto", system-ui, sans-serif';
    C.defaults.font.size = 13;
    C.defaults.color = '#44484c';
    C.defaults.borderColor = '#e2ddd2';
    C.defaults.animation.duration = 350;
    C.defaults.maintainAspectRatio = false;
    C.defaults.plugins.legend.labels.boxWidth = 12;
    C.defaults.plugins.legend.labels.boxHeight = 2;
    C.defaults.plugins.legend.labels.font = { size: 12 };
    C.defaults.plugins.legend.align = 'start';
    C.defaults.plugins.tooltip.backgroundColor = '#1a1c1e';
    C.defaults.plugins.tooltip.titleFont = { family: '"Roboto", sans-serif', size: 12.5, weight: '600' };
    C.defaults.plugins.tooltip.bodyFont = { family: '"Roboto", sans-serif', size: 13 };
    C.defaults.plugins.tooltip.cornerRadius = 2;
    C.defaults.plugins.tooltip.padding = 9;
    C.defaults.plugins.tooltip.boxPadding = 4;
    C.defaults.elements.line.borderWidth = 1.6;
    C.defaults.elements.point.radius = 0;
    C.defaults.elements.point.hoverRadius = 4;
    C.defaults.elements.bar.borderRadius = 0;
    C.register({
      id: 'refLines',
      afterDatasetsDraw(chart, args, opts) {
        const lines = opts && opts.lines;
        if (!lines || !lines.length) return;
        const y = chart.scales.y;
        const area = chart.chartArea;
        const ctx = chart.ctx;
        lines.forEach((ln) => {
          if (ln.value === null || ln.value === undefined) return;
          const py = y.getPixelForValue(ln.value);
          if (py < area.top - 1 || py > area.bottom + 1) return;
          ctx.save();
          ctx.strokeStyle = ln.color || '#9b2c22';
          ctx.lineWidth = 1;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.moveTo(area.left, py);
          ctx.lineTo(area.right, py);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.font = '600 12px "Roboto", sans-serif';
          const tw = ctx.measureText(ln.label).width;
          const tx = area.left + 6;
          const ty = py - 5;
          ctx.fillStyle = 'rgba(246,244,239,0.92)';
          ctx.fillRect(tx - 3, ty - 10, tw + 6, 13);
          ctx.fillStyle = ln.color || '#9b2c22';
          ctx.textAlign = 'left';
          ctx.fillText(ln.label, tx, ty);
          ctx.restore();
        });
      }
    });
  }

  function monoTicks(extra) {
    return Object.assign({ font: { family: '"Roboto", sans-serif', size: 12 }, color: '#5d6064' }, extra || {});
  }

  function paramWarning(p) {
    if (!p) return '';
    if (p.loai === 'thu_nghiem' || p.ma === 'pm10') {
      return '<strong>PM10 là giá trị ước tính.</strong> PM10 = 323,29 × AOD₅₅₀ từ MODIS/MAIAC. Mô hình cần được kiểm định tại TP.HCM.';
    }
    if (p.loai === 'cot_khi') {
      return '<strong>' + p.ten + ' là mật độ cột khí</strong> (' + p.don_vi + ') từ Sentinel-5P, không phải nồng độ tại mặt đất.';
    }
    return '';
  }

  function fillYearSelect(sel, selected) {
    sel.innerHTML = YEARS.map((y) => '<option value="' + y + '"' + (String(y) === String(selected) ? ' selected' : '') + '>' + y + '</option>').join('');
  }
  function fillMonthSelect(sel, selected, allLabel) {
    sel.innerHTML = (allLabel ? '<option value="">' + allLabel + '</option>' : '') +
      Array.from({ length: 12 }, (_, i) => i + 1).map((m) => '<option value="' + m + '"' + (String(m) === String(selected) ? ' selected' : '') + '>Tháng ' + m + '</option>').join('');
  }
  function fillParamSelect(sel, params, selected) {
    sel.innerHTML = params.map((p) => '<option value="' + p.ma + '"' + (p.ma === selected ? ' selected' : '') + '>' + p.ten + ' (' + p.don_vi + ')</option>').join('');
  }

  function escapeHtml(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function qs(name) { return new URLSearchParams(location.search).get(name); }

  function loaiLabel(loai) {
    return { uoc_tinh: 'ước tính', thu_nghiem: 'thử nghiệm', cot_khi: 'cột khí' }[loai] || loai || '';
  }

  window.App = {
    YEARS,
    NAV,
    loadParams,
    makeScale,
    paramScale,
    pmReferenceScale,
    PM_SCALES,
    PM_MISSING,
    divergingScale,
    legendHTML,
    legendNumber: niceTick,
    toast,
    confirmDialog,
    addBasemapControl,
    lightTiles,
    HCM_CENTER,
    HCM_BOUNDS,
    icons,
    monoTicks,
    paramWarning,
    fillYearSelect,
    fillMonthSelect,
    fillParamSelect,
    escapeHtml,
    qs,
    loaiLabel,
    mix
  };

  renderHeader();
  renderFooter();
  const backTop = document.createElement('button'); backTop.className = 'back-to-top'; backTop.type = 'button'; backTop.setAttribute('aria-label', 'Trở về đầu trang'); backTop.textContent = '↑'; document.body.appendChild(backTop); const updateTop = () => backTop.classList.toggle('is-visible', window.scrollY > 500); window.addEventListener('scroll', updateTop, { passive: true }); backTop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })); updateTop();
  if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) { const observer = new IntersectionObserver(entries => entries.forEach(entry => { if (entry.isIntersecting) { entry.target.classList.add('is-revealed'); observer.unobserve(entry.target); } }), { threshold: 0.08 }); document.querySelectorAll('.portal-content > *, .methods, .editorial-feature, .editorial-trend, .editorial-trend-main').forEach(el => { el.classList.add('reveal-ready'); observer.observe(el); }); window.addEventListener('pagehide', () => observer.disconnect(), { once: true }); }
  loadParams().then((ps) => {
    const pm = ps.find((p) => p.ma === 'pm25') || ps[0];
    const strip = document.querySelector('.scale-strip');
    if (strip && pm) strip.innerHTML = pm.thang_mau.map((col) => '<span style="background:' + col + '"></span>').join('');
  });
  setupCharts();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', icons);
  else icons();
})();
