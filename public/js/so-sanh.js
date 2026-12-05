(function () {
  const el = (id) => document.getElementById(id);
  let params = [];
  let param;
  let geo = null;
  const maps = [];
  const layers = [null, null, null];
  let rows = [];
  let sortKey = 'chenh_lech';
  let sortDir = -1;
  let barChart = null;
  let syncing = false;
  let requestVersion = 0;

  function kyValue(prefix) {
    const y = el(prefix + '-year').value;
    const m = el(prefix + '-month').value;
    return m ? y + '-' + String(m).padStart(2, '0') : y;
  }
  function kyLabel(k) {
    const [y, m] = String(k).split('-');
    return m ? 'Tháng ' + Number(m) + '/' + y : 'Năm ' + y;
  }

  function niceMax(v) {
    if (!v || v <= 0) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    const n = v / p;
    const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
    return step * p;
  }

  function initMaps() {
    ['map1', 'map2', 'map3'].forEach((id, i) => {
      const m = L.map(id, { zoomControl: i === 0, attributionControl: true, scrollWheelZoom: true, minZoom: 8, zoomSnap: 0.1 }).setView(App.HCM_CENTER, 9);
      App.lightTiles(false).addTo(m);
      maps.push(m);
    });
    maps.forEach((m, i) => {
      m.on('move zoom', () => {
        if (syncing) return;
        syncing = true;
        const c = m.getCenter();
        const z = m.getZoom();
        maps.forEach((o, j) => { if (j !== i) o.setView(c, z, { animate: false }); });
        syncing = false;
      });
    });
  }

  function drawLayer(i, valueOf, scale, tip) {
    if (layers[i]) maps[i].removeLayer(layers[i]);
    layers[i] = L.geoJSON(geo, {
      style: (f) => {
        const c = scale.color(valueOf(f.properties.ma));
        return { color: '#3b3d40', weight: 0.7, fillColor: c || (App.PM_SCALES[param.ma] && i !== 2 ? App.PM_MISSING : '#e6e2d8'), fillOpacity: c ? 0.75 : 0.5 };
      },
      onEachFeature: (f, lyr) => {
        lyr.bindTooltip(() => tip(f.properties), { className: 'map-tip', sticky: true, direction: 'top', offset: [0, -6] });
        lyr.on('mouseover', () => {
          layers.forEach((L2) => L2 && L2.eachLayer((x) => { if (x.feature.properties.ma === f.properties.ma) x.setStyle({ weight: 2.2, color: '#1a1c1e' }); }));
        });
        lyr.on('mouseout', () => {
          layers.forEach((L2) => L2 && L2.eachLayer((x) => { if (x.feature.properties.ma === f.properties.ma) L2.resetStyle(x); }));
        });
      }
    }).addTo(maps[i]);
  }

  function renderTable() {
    const sorted = rows.slice().sort((a, b) => {
      const va = a[sortKey];
      const vb = b[sortKey];
      if (sortKey === 'ten') return sortDir * String(va).localeCompare(String(vb), 'vi', { numeric: true });
      if ((va === null || va === undefined) && (vb === null || vb === undefined)) return 0;
      if (va === null || va === undefined) return 1;
      if (vb === null || vb === undefined) return -1;
      return sortDir * (va - vb);
    });
    el('diff-table').querySelectorAll('th.sortable').forEach((th) => {
      th.querySelector('.arrow').textContent = th.dataset.k === sortKey ? (sortDir > 0 ? '↑' : '↓') : '';
      th.setAttribute('aria-sort', th.dataset.k === sortKey ? (sortDir > 0 ? 'ascending' : 'descending') : 'none');
    });
    el('diff-table').querySelector('tbody').innerHTML = sorted.map((r) => {
      const d = r.chenh_lech;
      const col = d === null || d === undefined ? 'inherit' : d > 0 ? 'var(--bad)' : d < 0 ? 'var(--good)' : 'inherit';
      return '<tr><td>' + App.escapeHtml(r.ten) + '</td><td class="num">' + fmt.num(r.gia_tri_1) + '</td><td class="num">' + fmt.num(r.gia_tri_2) + '</td>' +
        '<td class="num" style="color:' + col + '">' + fmt.signed(d, 2) + '</td><td class="num" style="color:' + col + '">' + fmt.pct(r.chenh_lech_pct, 1, true) + '</td></tr>';
    }).join('') || '<tr><td colspan="5">Không có dữ liệu cho các tháng/năm đang chọn.</td></tr>';
  }

  function renderBar(res) {
    const ordered = rows.slice().sort((a, b) => {
      if (a.gia_tri_2 == null && b.gia_tri_2 == null) return 0;
      if (a.gia_tri_2 == null) return 1;
      if (b.gia_tri_2 == null) return -1;
      return b.gia_tri_2 - a.gia_tri_2;
    });
    el('bar-sub').textContent = param.don_vi;
    const scaleForPeriod = period => (!String(period).includes('-') && App.pmReferenceScale(param.ma)) || App.paramScale(param);
    const scale1 = scaleForPeriod(res.ky1), scale2 = scaleForPeriod(res.ky2);
    el('bar-box').style.height = Math.max(380, ordered.length * 26 + 60) + 'px';
    if (barChart) barChart.destroy();
    barChart = new Chart(el('c-bar'), {
      type: 'bar',
      data: {
        labels: ordered.map((r) => r.ten),
        datasets: [
          { label: kyLabel(res.ky1), data: ordered.map((r) => r.gia_tri_1), backgroundColor: ordered.map((r) => scale1.color(r.gia_tri_1) || '#d9ded9'), barPercentage: 0.82, categoryPercentage: 0.8 },
          { label: kyLabel(res.ky2), data: ordered.map((r) => r.gia_tri_2), backgroundColor: ordered.map((r) => scale2.color(r.gia_tri_2) || '#d9ded9'), borderColor: '#344f3e', borderWidth: 1, barPercentage: 0.82, categoryPercentage: 0.8 }
        ]
      },
      options: {
        maintainAspectRatio: false,
        animation: false,
        indexAxis: 'y',
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            position: 'top',
            labels: {
              generateLabels(chart) {
                return Chart.defaults.plugins.legend.labels.generateLabels(chart).map(item => ({
                  ...item,
                  text: item.text + (item.datasetIndex === 0 ? ' · thanh trên' : ' · thanh dưới'),
                  fillStyle: '#edf2ee', strokeStyle: item.datasetIndex === 0 ? '#a9b8ad' : '#344f3e', lineWidth: 1
                }));
              }
            }
          },
          tooltip: { callbacks: { label: (c) => ' ' + c.dataset.label + ': ' + fmt.num(c.parsed.x) + ' ' + param.don_vi } }
        },
        scales: {
          x: { position: 'top', grid: { color: '#e7efe8' }, border: { display: false }, beginAtZero: param.loai !== 'cot_khi', ticks: App.monoTicks({ maxTicksLimit: 6 }) },
          y: { grid: { display: false }, ticks: { font: { size: 11.5 }, color: '#44484c', autoSkip: false } }
        }
      }
    });
  }

  async function run() {
    const version = ++requestVersion;
    const button = el('cmp-form').querySelector('button[type="submit"]');
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    const ma = el('f-param').value;
    param = params.find((p) => p.ma === ma);
    const ky1 = kyValue('k1');
    const ky2 = kyValue('k2');
    const w = App.paramWarning(param);
    el('param-note').innerHTML = w;
    el('param-note').classList.toggle('hidden', !w);
    el('page-title').textContent = param.ten + ': ' + kyLabel(ky1).toLowerCase() + ' và ' + kyLabel(ky2).toLowerCase();
    const u = new URL(location.href);
    u.searchParams.set('thong_so', ma); u.searchParams.set('ky1', ky1); u.searchParams.set('ky2', ky2);
    history.replaceState(null, '', u);
    try {
      const [res, g] = await Promise.all([API.get('/so-sanh', { thong_so: ma, ky1, ky2 }), geo ? Promise.resolve(geo) : API.cached('/ranh-gioi')]);
      if (version !== requestVersion) return;
      geo = g;
      rows = res.ds || [];
      const by = new Map(rows.map((r) => [r.ma, r]));
      const scaleForPeriod = period => (!String(period).includes('-') && App.pmReferenceScale(param.ma)) || App.paramScale(param);
      const scale = scaleForPeriod(ky1), scale2 = scaleForPeriod(ky2);
      const maxAbs = niceMax(Math.max.apply(null, rows.map((r) => Math.abs(r.chenh_lech || 0)).concat([0])));
      const differenceColors = App.PM_SCALES[param.ma]
        ? ['#2b5c8a', '#f1efe9', '#9e2f24']
        : [scale.colors[0], scale.colors.length === 3 ? scale.colors[1] : '#f1efe9', scale.colors[scale.colors.length - 1]];
      const div = App.makeScale(differenceColors, [-maxAbs, 0, maxAbs]);
      const u2 = param.don_vi;
      el('h1').textContent = kyLabel(res.ky1 || ky1);
      el('h2').textContent = kyLabel(res.ky2 || ky2);
      el('m1').textContent = 'TB ' + fmt.num(res.tb_1) + ' ' + u2;
      el('m2').textContent = 'TB ' + fmt.num(res.tb_2) + ' ' + u2;
      const dTb = res.tb_1 !== null && res.tb_2 !== null ? res.tb_2 - res.tb_1 : null;
      el('m3').textContent = 'Thay đổi trung bình: ' + fmt.signed(dTb, 2) + ' ' + u2;
      el('compare-guide').textContent = 'Chênh lệch = ' + kyLabel(ky2) + ' − ' + kyLabel(ky1) + '. Giá trị dương là tăng, giá trị âm là giảm. Các khu vực thiếu dữ liệu có màu xám.';
      el('diff-table').querySelector('th[data-k="gia_tri_1"]').firstChild.nodeValue = kyLabel(ky1);
      el('diff-table').querySelector('th[data-k="gia_tri_2"]').firstChild.nodeValue = kyLabel(ky2);
      const tipName = (p) => '<b>' + App.escapeHtml(p.ten) + '</b><br>';
      drawLayer(0, (ma2) => (by.get(ma2) || {}).gia_tri_1, scale, (p) => tipName(p) + '<span class="num">' + fmt.num((by.get(p.ma) || {}).gia_tri_1) + '</span> ' + u2);
      drawLayer(1, (ma2) => (by.get(ma2) || {}).gia_tri_2, scale2, (p) => tipName(p) + '<span class="num">' + fmt.num((by.get(p.ma) || {}).gia_tri_2) + '</span> ' + u2);
      drawLayer(2, (ma2) => (by.get(ma2) || {}).chenh_lech, div, (p) => { const r = by.get(p.ma) || {}; return tipName(p) + '<span class="num">' + fmt.signed(r.chenh_lech, 2) + '</span> ' + u2 + ' (' + fmt.pct(r.chenh_lech_pct, 1, true) + ')'; });
      el('lg1').innerHTML = App.legendHTML(scale, kyLabel(ky1), u2, { noData: false });
      el('lg2').innerHTML = App.legendHTML(scale2, kyLabel(ky2), u2, { noData: false });
      el('lg3').innerHTML = App.legendHTML(div, 'Chênh lệch', u2, { noData: false, ticks: [-maxAbs, -maxAbs / 2, 0, maxAbs / 2, maxAbs], tickFmt: (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + App.legendNumber(Math.abs(v)) });
      const differenceBar = el('lg3').querySelector('.legend__bar');
      differenceBar.classList.add('difference-legend-bar');
      differenceBar.innerHTML = ['Giảm', 'Không đổi', 'Tăng'].map((label, index) => {
        const rgb = differenceColors[index].slice(1).match(/.{2}/g).map(value => parseInt(value, 16));
        const lightness = rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
        return '<span style="color:' + (lightness > 150 ? '#173b28' : '#fff') + '">' + label + '</span>';
      }).join('');
      differenceBar.setAttribute('role', 'img');
      differenceBar.setAttribute('aria-label', 'Chênh lệch ' + kyLabel(ky2) + ' trừ ' + kyLabel(ky1) + ': bên trái là giảm, giữa bằng 0, bên phải là tăng. Đơn vị ' + u2);
      if (!maps[0]._fitted && layers[0].getBounds().isValid()) {
        maps.forEach(map => map.invalidateSize({ pan: false }));
        maps[0].fitBounds(layers[0].getBounds(), { padding: [16, 16], animate: false });
        maps[0]._fitted = true;
      }
      el('table-unit').textContent = 'Đơn vị: ' + u2 + ' · ' + rows.length + ' quận/huyện';
      renderTable();
      renderBar(res);
    } catch (e) {
      if (version !== requestVersion) return;
      layers.forEach((layer, i) => { if (layer) maps[i].removeLayer(layer); layers[i] = null; });
      rows = [];
      renderTable();
      if (barChart) { barChart.destroy(); barChart = null; }
      ['lg1', 'lg2', 'lg3'].forEach(id => { el(id).innerHTML = ''; });
      ['m1', 'm2', 'm3'].forEach(id => { el(id).textContent = 'Chưa tải được dữ liệu'; });
      App.toast('Không so sánh được: ' + e.message, 'error');
    } finally {
      if (version === requestVersion) {
        button.disabled = false;
        button.removeAttribute('aria-busy');
      }
    }
  }

  async function init() {
    params = await App.loadParams();
    const qMa = App.qs('thong_so');
    App.fillParamSelect(el('f-param'), params, params.find((p) => p.ma === qMa) ? qMa : 'pm25');
    let years = App.YEARS.slice();
    try {
      const annual = await API.cached('/thong-ke/theo-nam', { thong_so: el('f-param').value });
      if (annual.length) years = annual.map(row => Number(row.nam)).sort((a, b) => a - b);
    } catch (e) { /* Existing year list remains available if metadata cannot load. */ }
    const parse = (k, dy) => {
      const v = App.qs(k);
      if (!v) return { y: dy, m: '' };
      const [y, m] = v.split('-');
      return { y: years.includes(Number(y)) ? Number(y) : dy, m: Number(m) >= 1 && Number(m) <= 12 ? Number(m) : '' };
    };
    const a = parse('ky1', years[0]);
    const b = parse('ky2', years[years.length - 1]);
    ['k1-year', 'k2-year'].forEach(id => { el(id).innerHTML = years.map(year => '<option value="' + year + '">' + year + '</option>').join(''); });
    el('k1-year').value = a.y;
    el('k2-year').value = b.y;
    App.fillMonthSelect(el('k1-month'), a.m, 'Cả năm');
    App.fillMonthSelect(el('k2-month'), b.m, 'Cả năm');
    initMaps();
    el('cmp-form').addEventListener('submit', (e) => { e.preventDefault(); run(); });
    el('f-param').addEventListener('change', run);
    el('diff-table').querySelector('thead').addEventListener('click', (e) => {
      const th = e.target.closest('th.sortable');
      if (!th) return;
      if (sortKey === th.dataset.k) sortDir = -sortDir;
      else { sortKey = th.dataset.k; sortDir = th.dataset.k === 'ten' ? 1 : -1; }
      renderTable();
    });
    el('diff-table').querySelectorAll('th.sortable').forEach(th => {
      th.tabIndex = 0;
      th.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); th.click(); }
      });
    });
    run();
  }

  init();
})();
