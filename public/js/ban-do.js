(function () {
  const YEARS = App.YEARS;
  const state = { ma: 'pm25', nam: 2025, thang: null, mode: 'khu-vuc', opacity: 0.75, quan: null, point: null, playing: false };
  let params = [];
  let param;
  let scale;
  let map;
  let layer = null;
  let layerMode = null;
  let renderer;
  let marker = null;
  let monthlyChart = null;
  let monthlyChartSeq = 0;
  let lastRanking = [];
  let requestSeq = 0;
  let playTimer = null;
  let playGeneration = 0;
  let searchFeatures = [];
  let searchItems = [], searchActive = -1, searchVersion = 0, searchPlace = '';
  let locationAccuracy = null, stopLocationWatch = null;
  let printView = null;
  let renderedPrint = null;
  let printing = false;
  let measureMode = null, measurePoints = [], measureGroup = null, analysisPolygon = null, analysisSeq = 0;

  const el = (id) => document.getElementById(id);
  const selYear = el('sel-year');
  const selMonth = el('sel-month');
  const range = el('time-range');

  function readUrl() {
    const ma = App.qs('thong_so');
    const nam = App.qs('nam');
    const thang = App.qs('thang');
    if (ma) state.ma = ma;
    if (nam && YEARS.indexOf(Number(nam)) >= 0) state.nam = Number(nam);
    if (thang) state.thang = Number(thang);
    if (App.qs('che_do') === 'luoi') state.mode = 'luoi';
    state.initialQuan = App.qs('quan');
  }

  function renderParamList() {
    el('param-list').innerHTML = params.map((p) =>
      '<label class="param-opt' + (p.ma === state.ma ? ' is-on' : '') + '">' +
      '<input type="radio" name="param" value="' + p.ma + '"' + (p.ma === state.ma ? ' checked' : '') + '>' +
      '<span class="param-opt__name">' + p.ten + '</span>' +
      '<span class="param-opt__meta">' + p.don_vi + ' · ' + App.loaiLabel(p.loai) + '</span></label>'
    ).join('');
  }

  function setParam(ma) {
    state.ma = ma;
    param = params.find((p) => p.ma === ma) || params[0];
    scale = App.paramScale(param);
    el('param-list').querySelectorAll('.param-opt').forEach((n) => n.classList.toggle('is-on', n.querySelector('input').value === ma));
    const w = App.paramWarning(param);
    el('param-note').innerHTML = w;
    el('param-note').classList.toggle('hidden', !w);
    renderLegend();
  }

  function periodText() {
    if (!state.thang) return 'Trung bình năm ' + state.nam;
    return 'Tháng ' + state.thang + '/' + state.nam;
  }

  const PM_REFERENCES = { pm25: 25, pm10: 50 };

  function renderLegend() {
    const threshold = PM_REFERENCES[state.ma];
    if (threshold && !state.thang) {
      scale = pmReferenceScale(state.ma);
      el('legend').innerHTML = App.legendHTML(scale, param.ten + ' · ' + periodText(), param.don_vi);
      el('color-note').textContent = 'Đối chiếu mốc tham chiếu năm; không phải AQI.';
      return;
    }
    scale = App.paramScale(param);
    el('legend').innerHTML = App.legendHTML(scale, param.ten + ' · ' + periodText(), param.don_vi);
    el('color-note').textContent = PM_REFERENCES[state.ma] ? 'Ba mức phân vị cố định theo dữ liệu tháng 2020–2025; không phải AQI.' : 'Thang màu mô tả giá trị dữ liệu, không phân loại chất lượng không khí hay đánh giá sức khỏe.';
  }

  function pmReferenceScale(ma) { return App.pmReferenceScale(ma); }

  function timelineIsYears() { return !state.thang; }

  function tickPos(i, max) {
    const f = max ? i / max : 0;
    return 'calc(' + (f * 100).toFixed(3) + '% + ' + (5 - f * 10).toFixed(2) + 'px)';
  }

  function syncTimeline() {
    if (timelineIsYears()) {
      range.max = YEARS.length - 1;
      range.value = YEARS.indexOf(state.nam);
      el('time-ticks').innerHTML = YEARS.map((y, i) => '<span style="left:' + tickPos(i, YEARS.length - 1) + '">' + y + '</span>').join('');
    } else {
      range.max = YEARS.length * 12 - 1;
      range.value = YEARS.indexOf(state.nam) * 12 + (state.thang - 1);
      el('time-ticks').innerHTML = YEARS.map((y, i) => '<span style="left:' + tickPos(i * 12, YEARS.length * 12 - 1) + '">' + y + '</span>').join('');
    }
    el('time-label').textContent = timelineIsYears() ? String(state.nam) : String(state.thang).padStart(2, '0') + '/' + state.nam;
    selYear.value = state.nam;
    selMonth.value = state.thang || '';
  }

  function fromRange() {
    const v = Number(range.value);
    if (timelineIsYears()) {
      state.nam = YEARS[v];
    } else {
      state.nam = YEARS[Math.floor(v / 12)];
      state.thang = (v % 12) + 1;
    }
  }

  function updateCsv() {
    const q = { thong_so: state.ma, nam: state.nam };
    if (state.quan) q.ma_quan = state.quan.ma;
    el('btn-csv').href = API.url('/xuat', q);
    el('btn-csv').setAttribute('download', 'khong-khi-' + state.ma + '-' + state.nam + (state.quan ? '-' + state.quan.ma : '') + '.csv');
    el('csv-hint').textContent = (state.quan ? state.quan.ten : 'Toàn bộ quận, huyện') + ', ' + param.ten + ', năm ' + state.nam + '. CSV gồm tất cả tháng của năm; bộ lọc tháng trên bản đồ không áp dụng cho tệp này.';
  }

  function styleFor(feature, selection = state, palette = scale) {
    const v = feature.properties.gia_tri;
    const c = palette.color(v);
    const missingColor = App.PM_SCALES[selection.ma] ? App.PM_MISSING : '#d9d4c8';
    const selected = selection.quan && selection.mode === 'khu-vuc' && feature.properties.ma === selection.quan.ma;
    if (selection.mode === 'luoi') {
      return { stroke: true, color: '#414141', weight: 0.8, opacity: 0.8, fillColor: c || missingColor, fillOpacity: c ? selection.opacity : selection.opacity * 0.75 };
    }
    return {
      color: selected ? '#1a1c1e' : '#3b3d40',
      weight: selected ? 2.6 : 0.8,
      opacity: 0.9,
      fillColor: c || missingColor,
      fillOpacity: c ? selection.opacity : selection.opacity * 0.75
    };
  }

  function tooltipFor(f) {
    const pr = f.properties;
    const name = state.mode === 'luoi' ? 'Ô lưới ' + pr.id + (pr.ma_quan ? ' · ' + pr.ma_quan : '') : pr.ten;
    let s = '<b>' + App.escapeHtml(name) + '</b><br><span class="num">' + fmt.num(pr.gia_tri) + '</span> ' + param.don_vi;
    if (App.PM_SCALES[state.ma]) s += '<br>' + App.escapeHtml(scale.label(pr.gia_tri)) + ' · ' + App.escapeHtml(periodText());
    if (state.mode === 'khu-vuc' && pr.ty_le_bao_phu !== undefined && pr.ty_le_bao_phu !== null) s += '<br><span style="opacity:.75">Bao phủ ' + fmt.pct(pr.ty_le_bao_phu, 0) + '</span>';
    return s;
  }

  function buildLayer(gj) {
    if (layer) map.removeLayer(layer);
    layer = L.geoJSON(gj, {
      renderer,
      style: styleFor,
      onEachFeature: (f, lyr) => {
        lyr.bindTooltip(() => tooltipFor(f), { className: 'map-tip', sticky: true, direction: 'top', offset: [0, -8] });
        lyr.on('mouseover', () => {
          if (state.mode === 'luoi') lyr.setStyle({ stroke: true, color: '#1a1c1e', weight: 1.4 });
          else { lyr.setStyle({ weight: 2.4, color: '#1a1c1e' }); lyr.bringToFront(); }
        });
        lyr.on('mouseout', () => lyr.setStyle(styleFor(f)));
        lyr.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          if (measureMode) { addMeasurePoint(e.latlng); return; }
          searchPlace='';
          const ma = state.mode === 'luoi' ? f.properties.ma_quan : f.properties.ma;
          handleClick(e.latlng, ma);
        });
      }
    }).addTo(map);
    layerMode = state.mode;
  }

  function mergeValues(gj) {
    const key = state.mode === 'luoi' ? 'id' : 'ma';
    const idx = new Map();
    gj.features.forEach((f) => idx.set(String(f.properties[key]), f.properties));
    let ok = true;
    let count = 0;
    layer.eachLayer((lyr) => {
      const p = idx.get(String(lyr.feature.properties[key]));
      if (!p) { ok = false; return; }
      lyr.feature.properties = p;
      count++;
    });
    if (count !== gj.features.length) ok = false;
    if (ok) layer.setStyle(styleFor);
    return ok;
  }

  function districtProps(ma) {
    if (!layer || state.mode !== 'khu-vuc') return null;
    let found = null;
    layer.eachLayer((l) => { if (l.feature.properties.ma === ma) found = l.feature.properties; });
    return found;
  }

  async function refresh(opts = {}) {
    const seq = ++requestSeq;
    document.dispatchEvent(new Event('airhcm-bo-loc-thay-doi'));
    analysisSeq++; if (analysisPolygon) el('analysis-result').textContent = 'Bộ lọc đã đổi. Nhấn Thống kê ô lưới để cập nhật.';
    lookupSeq++; monthlyChartSeq++; if (!el('detail').classList.contains('hidden') && state.point && opts.lookup !== false) el('d-point-body').innerHTML = '<div class="loading-line"></div>';
    el('map-load-status').textContent = 'Đang tải lớp dữ liệu…'; el('map').setAttribute('aria-busy', 'true');
    syncTimeline();
    renderLegend();
    updateCsv();
    const q = { thong_so: state.ma, nam: state.nam };
    let path = '/ban-do/khu-vuc';
    if (state.mode === 'luoi') path = '/ban-do/luoi';
    if (state.thang) q.thang = state.thang;
    try {
      const gj = await API.get(path, q);
      if (seq !== requestSeq) return;
      el('map-load-status').textContent = gj.features.length ? '' : 'Không có dữ liệu cho lựa chọn này.'; el('map').removeAttribute('aria-busy');
      if (!layer || layerMode !== state.mode || !mergeValues(gj)) {
        buildLayer(gj);
        if (opts.fit !== false && !opts.keepView && layer.getBounds().isValid()) map.fitBounds(layer.getBounds(), { padding: [48, 48] });
      }
      renderedPrint = {
        ma: state.ma, nam: state.nam, thang: state.thang, mode: state.mode,
        subtitle: param.ten + ' · ' + param.don_vi + ' · ' + periodText() + ' · ' + (state.mode === 'luoi' ? 'Lưới GEE: khung bao gần đúng; giá trị mẫu theo quận tại tâm ô' : 'Theo quận, huyện'),
        legend: el('legend').innerHTML,
        note: PM_REFERENCES[state.ma] && !state.thang
          ? 'Màu sắc đối chiếu với mốc tham chiếu năm ' + PM_REFERENCES[state.ma] + ' µg/m³; không phải AQI hay đánh giá sức khỏe.'
          : (PM_REFERENCES[state.ma] ? 'Phân mức tương đối theo dữ liệu nghiên cứu giai đoạn 2020–2025, không phải AQI hoặc đánh giá mức độ ảnh hưởng sức khỏe.' : 'Giá trị khí là mật độ cột, không phải nồng độ không khí tại mặt đất.'),
        count: gj.features.length
      };
      const printSelection = { ...state };
      const printScale = scale;
      renderedPrint.style = feature => styleFor(feature, printSelection, printScale);
      el('print-map').disabled = printing;
      lastRanking = state.mode === 'khu-vuc'
        ? gj.features.map((f) => f.properties).filter((p) => p.gia_tri !== null && p.gia_tri !== undefined).sort((a, b) => b.gia_tri - a.gia_tri)
        : [];
      if (state.mode === 'luoi') {
        try {
          const kv = await API.cached('/ban-do/khu-vuc', q);
          if (seq !== requestSeq) return false;
          lastRanking = kv.features.map((f) => f.properties).filter((p) => p.gia_tri !== null && p.gia_tri !== undefined).sort((a, b) => b.gia_tri - a.gia_tri);
          detailDistrictCache = kv;
        } catch (e) { lastRanking = []; }
      }
      updateDetail(opts.lookup !== false);
      return seq === requestSeq;
    } catch (e) {
      if (seq === requestSeq) { el('map').removeAttribute('aria-busy'); el('map-load-status').textContent = 'Không tải được lớp dữ liệu. Hãy thay đổi bộ lọc để thử lại.'; if (layer) { map.removeLayer(layer); layer = null; layerMode = null; }; App.toast('Không tải được lớp bản đồ: ' + e.message, 'error'); }
      return false;
    }
  }

  let detailDistrictCache = null;

  function districtValue(ma) {
    if (state.mode === 'khu-vuc') return districtProps(ma);
    if (detailDistrictCache) {
      const f = detailDistrictCache.features.find((x) => x.properties.ma === ma);
      return f ? f.properties : null;
    }
    return null;
  }

  function openDetail() {
    el('detail').classList.remove('hidden');
    el('detail-toggle').classList.remove('hidden'); el('detail').classList.remove('is-collapsed'); el('detail-toggle').setAttribute('aria-expanded','true');
  }

  function closeDetail() {
    monthlyChartSeq++;
    lookupSeq++;
    if (el('monthly-dialog').open) el('monthly-dialog').close();
    el('detail').classList.add('hidden');
    el('detail-toggle').classList.add('hidden');
    state.quan = null;
    state.point = null;
    if (marker) { map.removeLayer(marker); marker = null; }
    if (layer) layer.setStyle(styleFor);
    updateCsv();
  }

  async function handleClick(latlng, ma) {
    if (stopLocationWatch) stopLocationWatch();
    if (searchPlace !== 'Vị trí hiện tại') locationAccuracy = null;
    state.point = latlng;
    if (marker) marker.setLatLng(latlng);
    else marker = L.circleMarker(latlng, { radius: 5, color: '#1a1c1e', weight: 2, fillColor: '#f6f4ef', fillOpacity: 1, interactive: false }).addTo(map);
    if (ma) {
      const pr = districtValue(ma);
      state.quan = { ma, ten: pr ? pr.ten : ma, loai: pr ? pr.loai : '' };
    }
    if (layer) layer.setStyle(styleFor);
    openDetail();
    updateCsv();
    updateDetail(true);
  }

  async function updateDetail(doLookup) {
    if (el('detail').classList.contains('hidden')) return;
    const hasQuan = !!state.quan;
    el('d-district').classList.toggle('hidden', !hasQuan);
    el('d-monthly-section').classList.toggle('hidden', !hasQuan);
    if (hasQuan) {
      const pr = districtValue(state.quan.ma) || {};
      if (pr.ten) state.quan.ten = pr.ten;
      if (pr.loai) state.quan.loai = pr.loai;
      el('d-ten').textContent = state.quan.ten;
      el('d-loai').textContent = (state.quan.loai || 'Khu vực') + ' · ' + state.quan.ma;
      el('d-period').textContent = param.ten + ' · ' + periodText();
      const c = scale.color(pr.gia_tri);
      el('d-val').innerHTML = (c ? '<span class="swatch" style="background:' + c + ';width:14px;height:14px"></span>' : '') + fmt.num(pr.gia_tri) + '<small>' + param.don_vi + '</small>';
      el('d-ngay').textContent = pr.so_ngay_hop_le === undefined || pr.so_ngay_hop_le === null ? '–' : fmt.int(pr.so_ngay_hop_le);
      el('d-bp').textContent = fmt.pct(pr.ty_le_bao_phu, 0);
      const r = lastRanking.findIndex((x) => x.ma === state.quan.ma);
      el('d-rank').textContent = r >= 0 ? (r + 1) + ' / ' + lastRanking.length : '–';
      renderMonthlyChart();
    } else {
      monthlyChartSeq++;
      el('d-ten').textContent = 'Điểm tra cứu';
      el('d-loai').textContent = 'Ngoài ranh giới quận, huyện';
    }
    if (doLookup && state.point) lookupPoint();
  }

  async function renderMonthlyChart() {
    const seq = ++monthlyChartSeq;
    const district = state.quan.ma, year = state.nam, parameter = param;
    el('d-monthly-title').textContent = 'Trung bình theo tháng · ' + year;
    el('d-monthly-status').textContent = 'Đang tải dữ liệu…';
    if (monthlyChart) { monthlyChart.destroy(); monthlyChart = null; }
    try {
      const rows = await API.cached('/thong-ke/chuoi-thoi-gian', { thong_so: parameter.ma, ma_quan: district, tu: year + '-01', den: year + '-12' });
      if (seq !== monthlyChartSeq) return;
      const values = new Map(rows.map(row => [Number(row.thang), row.tb]));
      el('d-monthly-status').textContent = parameter.ten + '  /  ' + parameter.don_vi;
      const monthlyScale = App.paramScale(parameter);
      monthlyChart = new Chart(el('d-monthly-chart'), {
        type: 'bar',
        data: { labels: Array.from({ length: 12 }, (_, i) => String(i + 1)), datasets: [{ data: Array.from({ length: 12 }, (_, i) => values.get(i + 1) ?? null), backgroundColor: Array.from({ length: 12 }, (_, i) => monthlyScale.color(values.get(i + 1)) || '#d9d4c8'), borderColor: Array.from({ length: 12 }, (_, i) => state.thang === i + 1 ? '#263e32' : 'transparent'), borderWidth: 1, borderRadius: 1, maxBarThickness: 24 }] },
        options: { responsive: true, maintainAspectRatio: false, animation: false, layout: { padding: { top: 18 } }, plugins: { legend: { display: false }, tooltip: { callbacks: { title: items => 'Tháng ' + items[0].label + '/' + year, label: c => 'Trung bình: ' + fmt.num(c.parsed.y) + ' ' + parameter.don_vi } } }, scales: { x: { title: { display: true, text: 'Tháng' }, grid: { display: false } }, y: { grid: { color: '#e0ebe3' }, ticks: { maxTicksLimit: 5 } } } },
        plugins: [{ id: 'monthlyValues', afterDatasetsDraw(chart) {
          const ctx = chart.ctx;
          ctx.save(); ctx.fillStyle = '#344a3a'; ctx.font = chart.width < 400 ? '8px Roboto, sans-serif' : '11px Roboto, sans-serif'; ctx.textAlign = 'center';
          chart.getDatasetMeta(0).data.forEach((bar, i) => {
            const value = chart.data.datasets[0].data[i];
            if (typeof value !== 'number') return;
            ctx.fillText(fmt.num(value, 1), bar.x, value < 0 ? bar.y + 11 : bar.y - 5);
          });
          ctx.restore();
        } }]
      });
    } catch (e) {
      if (seq === monthlyChartSeq) el('d-monthly-status').textContent = 'Không tải được biểu đồ: ' + e.message;
    }
  }

  let lookupSeq = 0;
  async function lookupPoint() {
    const seq = ++lookupSeq;
    const ll = state.point;
    el('d-point-h').textContent = (searchPlace ? searchPlace + ' · ' : 'Tra cứu tại ') + fmt.coord(ll.lat) + ', ' + fmt.coord(ll.lng) + (locationAccuracy !== null ? ' · Sai số ước tính: ' + fmt.int(locationAccuracy) + ' m' : '') + ' · ' + (state.thang ? 'tháng ' + state.thang + '/' + state.nam : 'năm ' + state.nam);
    el('d-point-body').innerHTML = '<div class="loading-line"></div>';
    try {
      const q = { lat: ll.lat.toFixed(5), lng: ll.lng.toFixed(5), nam: state.nam };
      if (state.thang) q.thang = state.thang;
      const res = await API.get('/tra-cuu', q);
      if (seq !== lookupSeq) return;
      if (!state.quan && res.quan) {
        state.quan = { ma: res.quan.ma, ten: res.quan.ten, loai: res.quan.loai };
        if (layer) layer.setStyle(styleFor);
        updateCsv();
        updateDetail(false);
      }
      if (searchPlace && res.quan) el('d-point-h').textContent += ' · ' + res.quan.ten;
      const rows = (res.gia_tri || []).map((g) => {
        const p = params.find((x) => x.ma === g.thong_so) || { ten: g.thong_so, don_vi: '' };
        const sc = PM_REFERENCES[p.ma] && !state.thang ? pmReferenceScale(p.ma) : App.paramScale(p);
        const c = sc.color(g.gia_tri_o_luoi !== null && g.gia_tri_o_luoi !== undefined ? g.gia_tri_o_luoi : g.gia_tri_khu_vuc);
        const label = sc.label ? sc.label(g.gia_tri_o_luoi !== null && g.gia_tri_o_luoi !== undefined ? g.gia_tri_o_luoi : g.gia_tri_khu_vuc) : '';
        const source = g.gia_tri_o_luoi !== null && g.gia_tri_o_luoi !== undefined ? 'ô lưới' : 'trung bình quận';
        return '<tr' + (p.ma === state.ma ? ' class="point-row--active"' : '') + '><td class="point-param"><div class="point-param__name">' + (c ? '<span class="swatch" style="background:' + c + '"></span>' : '<span class="swatch"></span>') + App.escapeHtml(p.ten) + (p.loai === 'thu_nghiem' ? '<span class="muted">*</span>' : '') + '</div>' + (label ? '<span class="point-param__status" title="Phân mức theo ' + source + '">' + App.escapeHtml(label) + '</span>' : '') +
          '</td><td class="num">' + fmt.num(g.gia_tri_khu_vuc) + '</td><td class="num">' + fmt.num(g.gia_tri_o_luoi) + '</td><td class="point-unit">' + App.escapeHtml(p.don_vi) + '</td></tr>';
      }).join('');
      el('d-point-body').innerHTML = !res.quan ? '<p class="small muted">Địa điểm nằm ngoài phạm vi nghiên cứu, không có dữ liệu chất lượng không khí AIRHCM.</p>' : res.gia_tri && res.gia_tri.length
        ? '<table class="mini point-table"><colgroup><col><col><col><col></colgroup><thead><tr><th>Thông số</th><th class="num">TB quận</th><th class="num">Ô lưới</th><th>Đơn vị</th></tr></thead><tbody>' + rows + '</tbody></table><p class="small muted">Nguồn: dữ liệu nghiên cứu AIRHCM từ vệ tinh, tổng hợp theo quận/huyện hoặc ô lưới; không phải phép đo trực tiếp tại địa điểm.</p>'
        : '<p class="small muted">Điểm nằm ngoài vùng nghiên cứu, không có giá trị.</p>';
    } catch (e) {
      if (seq === lookupSeq) el('d-point-body').innerHTML = '<p class="small muted">' + App.escapeHtml(e.message) + '</p>';
    }
  }

  function setPlaying(on) {
    const generation = ++playGeneration;
    state.playing = on;
    el('btn-play').innerHTML = '<i data-lucide="' + (on ? 'pause' : 'play') + '"></i>';
    el('btn-play').setAttribute('aria-label', on ? 'Tạm dừng' : 'Phát theo thời gian');
    App.icons();
    if (playTimer) { clearTimeout(playTimer); playTimer = null; }
    if (on) tick(generation);
  }

  async function tick(generation) {
    if (!state.playing || generation !== playGeneration) return;
    let v = Number(range.value) + 1;
    if (v > Number(range.max)) {
      if (!el('time-loop').checked) { setPlaying(false); return; }
      v = 0;
    }
    range.value = v;
    fromRange();
    await refresh({ keepView: true });
    if (state.playing && generation === playGeneration) playTimer = setTimeout(() => tick(generation), Number(el('play-speed').value));
  }

  function initMap() {
    renderer = L.canvas({ padding: 0.3 });
    map = L.map('map', { zoomControl: false, preferCanvas: true, zoomSnap: 0.25, minZoom: 8, maxBounds: [[9.8, 105.8], [11.8, 107.6]] }).setView(App.HCM_CENTER, 10);
    L.control.zoom({ position: 'topright' }).addTo(map);
    const mapTools = document.querySelector('.map-tools');
    const toolsToggle = document.createElement('button');
    toolsToggle.type = 'button';
    toolsToggle.className = 'map-tools__toggle';
    toolsToggle.setAttribute('aria-expanded', 'true');
    toolsToggle.setAttribute('aria-label', 'Ẩn công cụ bản đồ');
    toolsToggle.title = 'Ẩn công cụ bản đồ';
    toolsToggle.textContent = '⋯';
    toolsToggle.addEventListener('click', () => {
      const collapsed = mapTools.classList.toggle('is-collapsed');
      toolsToggle.setAttribute('aria-expanded', String(!collapsed));
      toolsToggle.setAttribute('aria-label', collapsed ? 'Hiện công cụ bản đồ' : 'Ẩn công cụ bản đồ');
      toolsToggle.title = toolsToggle.getAttribute('aria-label');
    });
    mapTools.prepend(toolsToggle);
    if (matchMedia('(max-width: 700px)').matches) toolsToggle.click();
    mapTools.classList.add('leaflet-control');
    L.DomEvent.disableClickPropagation(mapTools);
    L.DomEvent.disableScrollPropagation(mapTools);
    map.getContainer().querySelector('.leaflet-top.leaflet-right').appendChild(mapTools);
    const locateButton = el('tool-locate');
    locateButton.addEventListener('click', () => {
      if (!navigator.geolocation || !window.isSecureContext) {
        App.toast('Trình duyệt không hỗ trợ định vị hoặc trang chưa dùng kết nối bảo mật.', 'error');
        return;
      }
      locateButton.disabled = true;
      locateButton.setAttribute('aria-busy', 'true');
      locateButton.title = 'Đang xác định vị trí…';
      App.toast('Đang lấy vị trí mới, vui lòng chờ…');
      let best = null, watchId = null, timer = null, finished = false;
      const finish = (error, cancelled = false) => {
        if (finished) return;
        finished = true;
        if (watchId !== null) navigator.geolocation.clearWatch(watchId);
        if (timer !== null) clearTimeout(timer);
        stopLocationWatch = null;
        locateButton.disabled = false;
        locateButton.removeAttribute('aria-busy');
        locateButton.title = 'Định vị vị trí hiện tại';
        if (cancelled) return;
        if (!best) {
          const message = error?.code === 1 ? 'Bạn chưa cấp quyền vị trí. Hãy cho phép vị trí trong trình duyệt và thử lại.' : error?.code === 3 ? 'Không lấy được vị trí kịp thời. Vui lòng thử lại.' : 'Không xác định được vị trí. Hãy kiểm tra GPS hoặc kết nối và thử lại.';
          App.toast(message, 'error');
          return;
        }
        const latlng = L.latLng(best.coords.latitude, best.coords.longitude);
        locationAccuracy = Number.isFinite(best.coords.accuracy) ? Math.round(best.coords.accuracy) : null;
        setPlaying(false);
        state.quan = null;
        searchPlace = 'Vị trí hiện tại';
        map.setMaxBounds(null);
        map.flyTo(latlng, 15, { animate: !matchMedia('(prefers-reduced-motion: reduce)').matches });
        handleClick(latlng, null);
        if (locationAccuracy !== null && locationAccuracy > 500) App.toast('Sai số vị trí lớn. Hãy bật vị trí chính xác trên thiết bị hoặc chọn lại khu vực.', 'error');
      };
      stopLocationWatch = () => finish(null, true);
      watchId = navigator.geolocation.watchPosition(position => {
        if (finished) return;
        if (!best || position.coords.accuracy < best.coords.accuracy) best = position;
        if (best.coords.accuracy <= 100) { finish(); return; }
        if (timer === null) timer = setTimeout(() => finish(), 10000);
      }, error => { if (error.code === 1 || !best) finish(error); }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
    });
    L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(map);
    App.addBasemapControl(map, 'osm', 'topleft');
    measureGroup = L.layerGroup().addTo(map);
    map.on('click', (e) => {
      if (window.vungDemDangMo) return;
      if (measureMode) { addMeasurePoint(e.latlng); return; }
      searchPlace='';
      state.quan = null;
      handleClick(e.latlng, null);
    });
  }

  function clearMeasure() { analysisSeq++; analysisPolygon=null; measureMode=null; measurePoints=[]; if(measureGroup) measureGroup.clearLayers(); el('measure-panel').classList.add('hidden'); el('analyze-grid').classList.add('hidden'); el('analysis-result').textContent=''; ['tool-distance','tool-area','tool-rectangle'].forEach(id=>el(id).setAttribute('aria-pressed','false')); if(map) map.getContainer().style.cursor=''; }
  function startMeasure(mode) { document.dispatchEvent(new Event('airhcm-dong-vung-dem')); if(measureMode===mode){clearMeasure();return;} clearMeasure(); measureMode=mode; el('tool-'+mode).setAttribute('aria-pressed','true'); el('measure-panel').classList.remove('hidden'); el('measure-message').textContent=mode==='distance'?'Chọn ít nhất 2 điểm trên bản đồ để đo khoảng cách.':mode==='rectangle'?'Chọn hai góc đối diện của hình chữ nhật.':'Chọn ít nhất 3 đỉnh để đo diện tích đa giác.'; el('measure-finish').disabled=true; map.getContainer().style.cursor='crosshair'; }
  function measureArea(points) { const rad=Math.PI/180,R=6371008.8; let sum=0; for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length]; sum+=(b.lng-a.lng)*rad*(2+Math.sin(a.lat*rad)+Math.sin(b.lat*rad));}return Math.abs(sum*R*R/2); }
  function isSimplePolygon(p) { const orient=(a,b,c)=>(b.lng-a.lng)*(c.lat-a.lat)-(b.lat-a.lat)*(c.lng-a.lng); for(let i=0;i<p.length;i++)for(let j=i+1;j<p.length;j++){if(j===i+1||(i===0&&j===p.length-1))continue;const a=p[i],b=p[(i+1)%p.length],c=p[j],d=p[(j+1)%p.length];if(orient(a,b,c)*orient(a,b,d)<=0&&orient(c,d,a)*orient(c,d,b)<=0)return false;}return true; }
  function addMeasurePoint(point) { measurePoints.push(point); measureGroup.clearLayers(); measurePoints.forEach(p=>L.circleMarker(p,{radius:4,color:'#145d3e',fillOpacity:1,interactive:false}).addTo(measureGroup)); if(measurePoints.length>1) L.polyline(measurePoints,{color:'#145d3e',weight:3,dashArray:'6 4',interactive:false}).addTo(measureGroup); const count=measurePoints.length; el('measure-finish').disabled=count<(measureMode==='area'?3:2); if(measureMode==='distance'){const metres=measurePoints.slice(1).reduce((sum,p,i)=>sum+measurePoints[i].distanceTo(p),0);el('measure-message').textContent='Khoảng cách: '+fmt.num(metres/1000,2)+' km · '+count+' điểm';}else if(measureMode==='rectangle' && count===2){const a=measurePoints[0],b=measurePoints[1]; measurePoints=[a,L.latLng(a.lat,b.lng),b,L.latLng(b.lat,a.lng)];if(measureArea(measurePoints)<1){el('measure-message').textContent='Hai góc phải tạo thành vùng có diện tích.';clearMeasure();return;} finishMeasure();}else if(measureMode==='area'){el('measure-message').textContent=count>=3?'Diện tích ước tính: '+fmt.num(measureArea(measurePoints)/1000000,2)+' km² · '+count+' đỉnh':'Chọn ít nhất 3 đỉnh để đo diện tích.';} }
  function renderEditablePolygon() {
    measureGroup.clearLayers();
    const shape = L.polygon(analysisPolygon,{color:'#145d3e',weight:2,fillOpacity:.12,interactive:false}).addTo(measureGroup);
    analysisPolygon.forEach((point, index) => {
      const handle = L.marker(point,{draggable:true, title:'Kéo để chỉnh sửa đỉnh vùng chọn', keyboard:true}).addTo(measureGroup);
      handle.on('drag', () => { const candidate=analysisPolygon.slice(); candidate[index]=handle.getLatLng(); shape.setLatLngs(candidate); });
      handle.on('dragend', () => {
        const candidate=analysisPolygon.slice(); candidate[index]=handle.getLatLng();
        if (measureArea(candidate)<1 || !isSimplePolygon(candidate)) {
          el('measure-message').textContent='Vùng chỉnh sửa không hợp lệ hoặc tự cắt; đã khôi phục đỉnh.';
          handle.setLatLng(analysisPolygon[index]); shape.setLatLngs(analysisPolygon); return;
        }
        analysisPolygon=candidate; analysisSeq++;
        el('measure-message').textContent='Diện tích ước tính: '+fmt.num(measureArea(analysisPolygon)/1000000,2)+' km² · Kéo đỉnh để chỉnh sửa';
        el('analysis-result').textContent='Vùng chọn đã thay đổi; đang cập nhật thống kê…';
        analyzeGrid();
      });
    });
  }
  function finishMeasure() { if(!measureMode || el('measure-finish').disabled)return; if(measureMode==='area'||measureMode==='rectangle'){if(measureArea(measurePoints)<1||!isSimplePolygon(measurePoints)){el('measure-message').textContent='Vùng chọn phải có diện tích và không tự cắt. Hãy xóa và vẽ lại.';return;}analysisPolygon=measurePoints.slice();renderEditablePolygon();el('measure-message').textContent='Diện tích ước tính: '+fmt.num(measureArea(analysisPolygon)/1000000,2)+' km² · Kéo đỉnh để chỉnh sửa';el('analyze-grid').classList.remove('hidden');} measureMode=null; ['tool-distance','tool-area','tool-rectangle'].forEach(id=>el(id).setAttribute('aria-pressed','false')); el('measure-finish').disabled=true; el('measure-message').textContent+=' · Phép đo hình học xấp xỉ'; map.getContainer().style.cursor=''; }
  function pointInPolygon(point, polygon) { let inside=false; for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){const a=polygon[i],b=polygon[j];if(((a.lat>point.lat)!==(b.lat>point.lat)) && point.lng<(b.lng-a.lng)*(point.lat-a.lat)/(b.lat-a.lat)+a.lng)inside=!inside;}return inside; }
  async function analyzeGrid(){if(!analysisPolygon)return;const seq=++analysisSeq, polygon=analysisPolygon.slice(), query={thong_so:state.ma,nam:state.nam};if(state.thang)query.thang=state.thang;el('analyze-grid').disabled=true;el('analysis-result').textContent='Đang tải giá trị ô lưới…';try{const fc=await API.get('/ban-do/luoi',query);if(seq!==analysisSeq)return;const selected=(fc.features||[]).filter(f=>{try{return pointInPolygon(L.geoJSON(f).getBounds().getCenter(),polygon);}catch{return false;}});const values=selected.map(f=>f.properties.gia_tri).filter(v=>typeof v==='number'&&Number.isFinite(v));const period=query.thang?'tháng '+query.thang+'/'+query.nam:'năm '+query.nam;el('analysis-result').textContent=selected.length ? (param.ten+' · '+period+' · diện tích xấp xỉ '+fmt.num(measureArea(polygon)/1000000,2)+' km²: '+selected.length+' ô có tâm trong vùng; '+values.length+' ô có giá trị hợp lệ (độ đầy đủ '+fmt.num(values.length/selected.length*100,1)+'%)'+(values.length?' · TB không trọng số '+fmt.num(values.reduce((a,b)=>a+b,0)/values.length,2)+' · thấp nhất '+fmt.num(Math.min(...values),2)+' · cao nhất '+fmt.num(Math.max(...values),2)+' '+param.don_vi:'')+'. Giá trị lấy nguyên từ API; lưới có thể là mẫu gán theo quận, không phải đo độc lập.') : 'Không có tâm ô lưới trong vùng đã chọn.';}catch(e){if(seq===analysisSeq)el('analysis-result').textContent='Không tải được dữ liệu lưới: '+e.message;}finally{el('analyze-grid').disabled=false;} }

  function preparePrint() {
    if (!map || !renderedPrint) return;
    setPlaying(false);
    if (printView) return;
    if (!printView) {
      printView = {
        center: map.getCenter(), zoom: map.getZoom(), zoomSnap: map.options.zoomSnap,
        maxBounds: map.options.maxBounds,
        legend: el('legend').innerHTML, title: document.title,
        scrollX: window.scrollX, scrollY: window.scrollY
      };
    }
    el('print-map-subtitle').textContent = renderedPrint.subtitle;
    el('print-map-date').textContent = 'Thời gian in: ' + new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
    el('print-map-note').textContent = (renderedPrint.count ? renderedPrint.note : 'Không có dữ liệu trong lớp và thời gian này.') + (window.ghiChuVungDem || '');
    const vd=window.banInVungDem;
    let report=el('vung-dem-ban-in');
    if(!report){report=document.createElement('section');report.id='vung-dem-ban-in';document.body.appendChild(report);}
    report.innerHTML=vd?'<h1>Phân tích vùng đệm</h1><p>Tâm: '+vd.data.tam.map(x=>fmt.num(x,6)).join(', ')+' · Bán kính: '+fmt.num(vd.data.ban_kinh_m/1000,2)+' km · '+App.escapeHtml(vd.data.thong_so.ten)+' · '+(vd.data.thang?'Tháng '+vd.data.thang+'/':'Năm ')+vd.data.nam+'</p><p>Diện tích vùng đệm: '+fmt.num(vd.data.dien_tich_vung_dem/1e6,2)+' km² · Trong phạm vi: '+fmt.num(vd.data.dien_tich_trong/1e6,2)+' km² · Dữ liệu hợp lệ: '+fmt.pct(vd.data.ti_le_du_lieu*100)+'</p><table><thead><tr><th>Quận/huyện</th><th>Giá trị</th><th>Giao cắt km²</th><th>Tỷ lệ</th></tr></thead><tbody>'+vd.rows.map(p=>'<tr><td>'+App.escapeHtml(p.ten)+'</td><td>'+fmt.num(p.gia_tri)+' '+App.escapeHtml(vd.data.thong_so.don_vi)+'</td><td>'+fmt.num(p.area/1e6,2)+'</td><td>'+fmt.pct(p.area/vd.data.dien_tich_trong*100)+'</td></tr>').join('')+'</tbody></table><h2>Nhận xét</h2>'+vd.remarks.map(s=>'<p>'+s+'</p>').join('')+'<h2>Nguồn và giới hạn</h2><p>'+App.escapeHtml(vd.data.canh_bao)+'</p><p>Nguồn: dữ liệu nghiên cứu AIRHCM và kết quả dự báo đã công bố; bản đồ nền theo ghi công trên bản đồ.</p>':'';
    el('legend').innerHTML = renderedPrint.count ? renderedPrint.legend : '';
    document.title = 'Ban-do-' + renderedPrint.ma + '-' + renderedPrint.nam + (renderedPrint.thang ? '-' + String(renderedPrint.thang).padStart(2, '0') : '');
    document.body.classList.add('print-layout');
    // Screen bounds can start an automatic pan during resize and undo the paper fit.
    map.setMaxBounds(null);
    map.stop();
    map.closePopup();
    if (layer) {
      layer.eachLayer(lyr => lyr.closeTooltip());
      layer.setStyle(renderedPrint.style);
    }
    map.invalidateSize({ pan: false, animate: false });
    // Paper should frame the data, not the potentially distant screen viewport.
    const bounds = vd ? L.geoJSON(vd.data.vung_dem).getBounds() : layer && layer.getBounds();
    if (bounds && bounds.isValid()) {
      map.options.zoomSnap = 0.1;
      map.fitBounds(bounds, { animate: false, reset: true, padding: [24, 24] });
    }
  }

  function restoreAfterPrint() {
    const previous = printView;
    printView = null;
    document.body.classList.remove('print-layout');
    if (previous) {
      map.options.zoomSnap = previous.zoomSnap;
      document.title = previous.title;
      el('legend').innerHTML = previous.legend;
      if (layer) layer.setStyle(styleFor);
      map.invalidateSize({ pan: false, animate: false });
      map.setView(previous.center, previous.zoom, { animate: false, reset: true });
      requestAnimationFrame(() => {
        if (printView) return;
        map.invalidateSize({ pan: false, animate: false });
        map.setView(previous.center, previous.zoom, { animate: false, reset: true });
        map.setMaxBounds(previous.maxBounds);
        window.scrollTo(previous.scrollX, previous.scrollY);
      });
    }
    printing = false;
    el('print-map').disabled = !renderedPrint;
    el('print-map').removeAttribute('aria-busy');
  }

  function waitForPrintTiles() {
    return new Promise(resolve => {
      const start = Date.now();
      const check = () => {
        const pending = [...el('map').querySelectorAll('img.leaflet-tile')].some(tile => !tile.complete);
        if (!pending || Date.now() - start >= 8000) {
          const failed = [...el('map').querySelectorAll('img.leaflet-tile')].some(tile => !tile.complete || tile.naturalWidth === 0);
          resolve(!failed);
        } else setTimeout(check, 100);
      };
      check();
    });
  }

  async function printMap() {
    if (printing) return;
    printing = true;
    el('print-map').disabled = true;
    el('print-map').setAttribute('aria-busy', 'true');
    setPlaying(false);
    try {
      // Refresh first so a recent filter change cannot print the previous layer.
      const ready = await refresh({ keepView: true, lookup: false });
      if (!ready || !renderedPrint || !renderedPrint.count) {
        App.toast(ready ? 'Lớp đang chọn chưa có dữ liệu để in.' : 'Chưa tải xong bản đồ đang chọn. Vui lòng thử lại.', 'error');
        return;
      }
      preparePrint();
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const complete = await waitForPrintTiles();
      if (!complete) {
        el('print-map-note').textContent += ' Một số ảnh nền chưa tải được; bản in có thể thiếu nền.';
      }
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      window.print();
    } catch (e) {
      App.toast('Không chuẩn bị được bản in: ' + e.message, 'error');
    } finally {
      restoreAfterPrint();
    }
  }

  function setupMapSearch() {
    const input=el('map-search'),list=el('map-search-options'),status=el('map-search-status'),clear=el('map-search-clear');
    const norm=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[đĐ]/g,'d').toLowerCase().replace(/\./g,'').replace(/\s+/g,' ').trim();
    function distance(a,b){let row=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){let next=[i];for(let j=1;j<=b.length;j++)next[j]=Math.min(next[j-1]+1,row[j]+1,row[j-1]+(a[i-1]===b[j-1]?0:1));row=next;}return row[b.length];}
    function districts(text){const q=norm(text),alias=q.replace(/^q\s*(\d+)$/,'quan $1').replace(/^h\s*(\S+)/,'huyen $1');if(!q)return [];return searchFeatures.map(f=>{const name=norm(f.properties.ten),code=norm(f.properties.ma),short=name.replace(/^(quan|huyen|thanh pho) /,'');let score=name===alias||code===q?0:short===alias?1:name.startsWith(alias)||short.startsWith(alias)?2:name.includes(alias)||short.includes(alias)?3:distance(short,alias)<=Math.max(1,Math.floor(alias.length/5))?4:99;return {feature:f,score,ten:f.properties.ten,dia_chi:'Quận/huyện · Ranh giới nghiên cứu AIRHCM'};}).filter(x=>x.score<99).sort((a,b)=>a.score-b.score||a.ten.localeCompare(b.ten,'vi')).slice(0,8);}
    function hide(){list.hidden=true;input.setAttribute('aria-expanded','false');searchActive=-1;input.removeAttribute('aria-activedescendant');}
    function mark(text,q){const normalized=norm(text),term=norm(q).replace(/^q\s*(\d+)$/,'quan $1');const index=normalized.indexOf(term);if(index<0||!term)return App.escapeHtml(text);return App.escapeHtml(text.slice(0,index))+'<mark>'+App.escapeHtml(text.slice(index,index+term.length))+'</mark>'+App.escapeHtml(text.slice(index+term.length));}
    function render(items,text,external=false){searchItems=items;searchActive=-1;list.innerHTML=items.map((x,i)=>'<button type="button" role="option" id="search-option-'+i+'" data-index="'+i+'"><span class="search-result-icon">'+(x.feature?'⌖':'📍')+'</span><span><strong>'+mark(x.ten,text)+'</strong><small>'+App.escapeHtml(x.dia_chi||'')+'</small></span></button>').join('')+(external?'<div class="search-credit">Địa điểm: © OpenStreetMap contributors</div>':'');list.hidden=!items.length;input.setAttribute('aria-expanded',String(!!items.length));}
    function select(item){if(!item)return;searchVersion++;hide();status.textContent='';setPlaying(false);state.quan=null;searchPlace=item.ten;input.value=item.ten;clear.hidden=false;map.setMaxBounds(null);if(item.feature){const bounds=L.geoJSON(item.feature).getBounds();map.fitBounds(bounds,{padding:[35,35],maxZoom:13});handleClick(bounds.getCenter(),item.feature.properties.ma);}else{const latlng=L.latLng(item.lat,item.lng);map.flyTo(latlng,15,{animate:!matchMedia('(prefers-reduced-motion: reduce)').matches});handleClick(latlng,null);}}
    input.addEventListener('input',()=>{searchVersion++;clear.hidden=!input.value;status.textContent='';const q=input.value.trim();if(!q){hide();return;}const items=districts(q);render(items,q);if(!items.length){hide();status.textContent='Nhấn Enter hoặc kính lúp để tìm địa chỉ, địa điểm.';}});
    input.addEventListener('keydown',e=>{if(e.key==='Escape'){hide();status.textContent='';return;}if((e.key==='ArrowDown'||e.key==='ArrowUp')&&!list.hidden&&searchItems.length){e.preventDefault();searchActive=(searchActive+(e.key==='ArrowDown'?1:-1)+searchItems.length)%searchItems.length;list.querySelectorAll('[role=option]').forEach((x,i)=>x.setAttribute('aria-selected',String(i===searchActive)));input.setAttribute('aria-activedescendant','search-option-'+searchActive);}else if(e.key==='Enter'&&searchActive>=0&&!list.hidden){e.preventDefault();select(searchItems[searchActive]);}});
    list.addEventListener('click',e=>{const option=e.target.closest('[data-index]');if(option)select(searchItems[Number(option.dataset.index)]);});document.addEventListener('click',e=>{if(!e.target.closest('.map-search-section'))hide();});
    clear.addEventListener('click',()=>{searchVersion++;input.value='';clear.hidden=true;status.textContent='';hide();input.focus();});
    el('map-search-form').addEventListener('submit',async e=>{e.preventDefault();const raw=input.value.trim(),v=++searchVersion;if(!raw){status.textContent='Nhập địa điểm, địa chỉ hoặc tọa độ.';hide();return;}const coord=raw.match(/^\s*(-?\d+(?:\.\d+)?)\s*[,;]\s*(-?\d+(?:\.\d+)?)\s*$/);if(coord){const lat=Number(coord[1]),lng=Number(coord[2]);if(Math.abs(lat)>90||Math.abs(lng)>180){hide();status.textContent='Tọa độ không hợp lệ. Nhập vĩ độ, kinh độ.';return;}select({ten:raw,lat,lng});return;}if(/^\s*[-\d.]+\s*[,;]/.test(raw)){hide();status.textContent='Tọa độ không hợp lệ. Nhập vĩ độ, kinh độ.';return;}const local=districts(raw);if(local.length&&local[0].score<=1){select(local[0]);return;}status.textContent='Đang tìm địa điểm…';hide();try{const places=await API.get('/ban-do/tim-dia-diem',{q:raw});if(v!==searchVersion)return;const combined=[...local,...places].slice(0,8);render(combined,raw,places.length>0);status.textContent=combined.length?'':'Không tìm thấy địa điểm phù hợp.';}catch(err){if(v!==searchVersion)return;render(local,raw);status.textContent='Không kết nối được dịch vụ địa điểm. Vui lòng thử lại.';}});
  }

  function bind() {
    el('color-mode').addEventListener('change', () => refresh({ keepView: true }));
    el('detail-toggle').addEventListener('click', () => { const collapsed=el('detail').classList.toggle('is-collapsed'); el('detail-toggle').setAttribute('aria-expanded',String(!collapsed)); el('detail-toggle').setAttribute('aria-label', collapsed ? 'Mở thông tin' : 'Thu gọn thông tin'); });
    el('tool-fullscreen').addEventListener('click', async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.querySelector('.app-map').requestFullscreen(); } catch(e) { App.toast('Không thể bật toàn màn hình: ' + e.message,'error'); } });
    document.addEventListener('fullscreenchange', () => { el('tool-fullscreen').setAttribute('aria-pressed',String(!!document.fullscreenElement)); setTimeout(()=>{ map.invalidateSize(); },100); });
    el('tool-distance').addEventListener('click', () => startMeasure('distance')); el('tool-area').addEventListener('click', () => startMeasure('area')); el('tool-rectangle').addEventListener('click', () => startMeasure('rectangle')); el('tool-clear').addEventListener('click', clearMeasure); el('measure-finish').addEventListener('click', finishMeasure); el('analyze-grid').addEventListener('click', analyzeGrid);
    el('reset-map').addEventListener('click', () => { setPlaying(false); if (layer && layer.getBounds().isValid()) map.fitBounds(layer.getBounds(), { padding: [48, 48], animate: !matchMedia('(prefers-reduced-motion: reduce)').matches }); else map.setView(App.HCM_CENTER, 10); });
    setupMapSearch();
    el('print-map').addEventListener('click', printMap);
    window.addEventListener('beforeprint', preparePrint);
    window.addEventListener('afterprint', restoreAfterPrint);
    el('toggle-filters').addEventListener('click', () => {
      const closed = document.querySelector('.app-map').classList.toggle('filters-collapsed');
      el('toggle-filters').setAttribute('aria-expanded', String(!closed));
      el('map-filters').inert = closed;
      requestAnimationFrame(() => map.invalidateSize({pan:false,animate:false}));
    });
    el('param-list').addEventListener('change', (e) => {
      if (e.target.name === 'param') {
        setParam(e.target.value);
        refresh({ keepView: true });
      }
    });
    selYear.addEventListener('change', () => { setPlaying(false); state.nam = Number(selYear.value); refresh({ keepView: true }); });
    selMonth.addEventListener('change', () => { setPlaying(false); state.thang = selMonth.value ? Number(selMonth.value) : null; refresh({ keepView: true }); });
    el('seg-mode').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-mode]');
      if (!b || b.dataset.mode === state.mode) return;
      state.mode = b.dataset.mode;
      el('seg-mode').querySelectorAll('button').forEach((x) => x.classList.toggle('is-on', x === b));
      refresh({ keepView: true });
    });
    el('opacity').addEventListener('input', (e) => {
      state.opacity = Number(e.target.value) / 100;
      el('opacity-val').textContent = e.target.value + '%';
      if (layer) layer.setStyle(styleFor);
    });
    range.addEventListener('input', () => { setPlaying(false); fromRange(); el('time-label').textContent = timelineIsYears() ? String(state.nam) : String(state.thang).padStart(2, '0') + '/' + state.nam; });
    range.addEventListener('change', () => { fromRange(); refresh({ keepView: true }); });
    ['time-prev', 'time-next'].forEach(id => el(id).addEventListener('click', () => {
      setPlaying(false);
      range.value = Math.max(0, Math.min(Number(range.max), Number(range.value) + (id === 'time-prev' ? -1 : 1)));
      fromRange();
      refresh({ keepView: true });
    }));
    el('btn-play').addEventListener('click', () => setPlaying(!state.playing));
    el('d-close').addEventListener('click', closeDetail);
    el('d-monthly-expand').addEventListener('click', () => {
      if (!monthlyChart) return;
      el('monthly-dialog-title').textContent = el('d-monthly-title').textContent + ' · ' + state.quan.ten;
      el('monthly-dialog-note').textContent = el('d-monthly-status').textContent;
      el('monthly-dialog-chart').appendChild(el('d-monthly-chart'));
      el('monthly-dialog').showModal();
      monthlyChart.resize();
    });
    el('d-monthly-download').addEventListener('click', () => {
      if (!monthlyChart) return;
      const source = monthlyChart.canvas;
      const output = document.createElement('canvas');
      output.width = source.width; output.height = source.height;
      const context = output.getContext('2d');
      context.fillStyle = '#fff'; context.fillRect(0, 0, output.width, output.height); context.drawImage(source, 0, 0);
      const link = document.createElement('a');
      link.download = 'bieu-do-' + state.ma + '-' + state.nam + '.png'; link.href = output.toDataURL('image/png'); link.click();
    });
    el('monthly-dialog-close').addEventListener('click', () => el('monthly-dialog').close());
    el('monthly-dialog').addEventListener('close', () => {
      el('d-monthly-home').appendChild(el('d-monthly-chart'));
      if (monthlyChart) monthlyChart.resize();
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !el('monthly-dialog').open && !el('detail').classList.contains('hidden')) closeDetail(); });
  }

  async function init() {
    readUrl();
    params = await App.loadParams();
    if (!params.find((p) => p.ma === state.ma)) state.ma = params[0].ma;
    renderParamList();
    setParam(state.ma);
    App.fillYearSelect(selYear, state.nam);
    App.fillMonthSelect(selMonth, state.thang, 'Cả năm');
    el('seg-mode').querySelectorAll('button').forEach((x) => x.classList.toggle('is-on', x.dataset.mode === state.mode));
    initMap();
    window.khoiTaoVungDem(map, () => ({ thong_so: state.ma, nam: state.nam, thang: state.thang }), clearMeasure);
    bind();
    if (matchMedia('(max-width: 700px)').matches) el('toggle-filters').click();
    API.cached('/ranh-gioi').then(data => {
      searchFeatures = data.features || [];
      el('map-search').disabled = false;
      el('map-search-btn').disabled = false;
    }).catch(() => { el('map-search-status').textContent = 'Không tải được danh mục tìm kiếm. Vui lòng tải lại trang.'; });
    await refresh();
    if (state.initialQuan && layer && state.mode === 'khu-vuc') {
      let target = null;
      layer.eachLayer((l) => { if (l.feature.properties.ma === state.initialQuan) target = l; });
      if (target) handleClick(target.getBounds().getCenter(), state.initialQuan);
    }
  }

  init();
})();
