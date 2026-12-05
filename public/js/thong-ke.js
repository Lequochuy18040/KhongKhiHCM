(function () {
  const el = (id) => document.getElementById(id);
  let params = [];
  let param;
  let scale;
  const charts = {};
  const districts = [];
  let loadVersion = 0;
  let availableYears = [];
  const current = s => s.version === loadVersion;

  function state() {
    return { ma: el('f-param').value, quan: el('f-quan').value, nam: Number(el('f-year').value), thang: el('f-month').value ? Number(el('f-month').value) : null };
  }

  function areaName(s) {
    if (!s.quan) return 'Toàn thành phố';
    const d = districts.find((x) => x.ma === s.quan);
    return d ? d.ten : s.quan;
  }

  function draw(id, config) {
    config.options = config.options || {};
    config.options.maintainAspectRatio = false;
    config.options.animation = false;
    if (charts[id]) charts[id].destroy();
    if (config.type === 'bar') {
      config.plugins = [...(config.plugins || []), barValues];
      config.options.layout = { padding: { top: 18, bottom: 8 } };
    }
    charts[id] = new Chart(el(id), config);
  }

  const barValues = {
    id: 'barValues',
    afterDatasetsDraw(chart) {
      const { ctx, chartArea } = chart;
      ctx.save();
      ctx.font = '500 11px "Roboto", sans-serif';
      ctx.textAlign = 'center';
      chart.data.datasets.forEach((dataset, datasetIndex) => {
        const meta = chart.getDatasetMeta(datasetIndex);
        if (meta.type !== 'bar' || !chart.isDatasetVisible(datasetIndex)) return;
        let lastRight = -Infinity;
        meta.data.forEach((bar, index) => {
          const value = dataset.data[index];
          if (typeof value !== 'number' || !Number.isFinite(value) || bar.skip) return;
          const label = fmt.num(value, 1);
          const width = ctx.measureText(label).width;
          const x = Math.max(chartArea.left + width / 2, Math.min(chartArea.right - width / 2, bar.x));
          if (x - width / 2 < lastRight + 4) return;
          const negative = value < 0;
          const y = negative ? Math.min(chartArea.bottom - 12, bar.y + 6) : Math.max(chartArea.top + 2, bar.y - 6);
          ctx.textBaseline = negative ? 'top' : 'bottom';
          ctx.lineWidth = 3;
          ctx.strokeStyle = '#fff';
          ctx.strokeText(label, x, y);
          ctx.fillStyle = '#35533e';
          ctx.fillText(label, x, y);
          lastRight = x + width / 2;
        });
      });
      ctx.restore();
    }
  };

  function refLines() { return []; }

  function yAxis(extra) {
    return Object.assign({ grid: { color: '#edf0ec' }, border: { display: false }, ticks: App.monoTicks({ maxTicksLimit: 6, callback: (v) => fmt.num(v, Number.isInteger(v) ? 0 : 1) }) }, extra || {});
  }

  async function loadSeries(s) {
    el('monthly-body').innerHTML = '<tr><td colspan="6">Đang tải số liệu…</td></tr>';
    const rows = await API.cached('/thong-ke/chuoi-thoi-gian', { thong_so: s.ma, ma_quan: s.quan });
    if (!current(s)) return [];
    const number = (v) => typeof v === 'number' && Number.isFinite(v) ? fmt.num(v, 2) : '—';
    const monthly = Array.from({ length: 12 }, (_, i) => rows.find((r) => Number(r.nam) === s.nam && Number(r.thang) === i + 1) || null);
    el('month-chart-sub').textContent = areaName(s) + ' · ' + s.nam + ' · ' + param.don_vi;
    draw('c-month', {
      type: 'bar',
      data: {
        labels: monthly.map((_, i) => 'T' + (i + 1)),
        datasets: [{ label: 'Trung bình tháng', data: monthly.map((r) => r && r.tb != null ? r.tb : null), backgroundColor: monthly.map((r) => r && r.tb != null ? (App.paramScale(param).color(r.tb) || '#8bcfa0') : 'transparent'), borderColor: '#244b34', borderWidth: monthly.map((_, i) => s.thang === i + 1 ? 2 : 0), barPercentage: 0.72 }]
      },
      options: {
        plugins: { legend: { display: false }, tooltip: { callbacks: { title: (items) => 'Tháng ' + (items[0].dataIndex + 1) + '/' + s.nam, label: (item) => ' Trung bình: ' + fmt.num(item.parsed.y) + ' ' + param.don_vi } } },
        scales: { x: { grid: { display: false }, ticks: App.monoTicks() }, y: yAxis({ beginAtZero: true, title: { display: true, text: param.ten + ' (' + param.don_vi + ')' } }) }
      }
    });
    el('monthly-title').textContent = 'Số liệu 12 tháng · ' + s.nam + ' · ' + areaName(s);
    el('monthly-unit').textContent = 'Đơn vị nồng độ / mật độ cột: ' + param.don_vi;
    el('monthly-body').innerHTML = Array.from({ length: 12 }, (_, i) => {
      const r = rows.find((r) => Number(r.nam) === s.nam && Number(r.thang) === i + 1) || {};
      return '<tr><th scope="row">Tháng ' + (i + 1) + '</th><td class="num monthly-mean">' + number(r.tb) + '</td><td class="num">' + number(r.min) + '</td><td class="num">' + number(r.max) + '</td><td class="num">' + number(r.so_ngay_hop_le) + '</td><td class="num">' + (typeof r.ty_le_bao_phu === 'number' ? fmt.pct(r.ty_le_bao_phu, 1) : '—') + '</td></tr>';
    }).join('');
    el('ts-sub').textContent = areaName(s) + ' · ' + param.don_vi;
    const dryShade = rows.map((r) => (r.thang === 12 || r.thang <= 4 ? 1 : 0));
    draw('c-ts', {
      type: 'line',
      data: {
        labels: rows.map((r) => fmt.ym(r.nam, r.thang)),
        datasets: [
          { label: 'Cao nhất', data: rows.map((r) => r.max), borderWidth: 0, pointRadius: 0, fill: '+1', backgroundColor: 'rgba(25,156,78,0.17)', spanGaps: false },
          { label: 'Thấp nhất', data: rows.map((r) => r.min), borderWidth: 0, pointRadius: 0, fill: false, spanGaps: false },
          { label: 'Trung bình tháng', data: rows.map((r) => r.tb), borderColor: App.PM_SCALES[param.ma]?.colors[1] || '#128542', backgroundColor: App.PM_SCALES[param.ma]?.colors[1] || '#128542', spanGaps: false, borderWidth: 2, pointRadius: 0, pointHitRadius: 12, pointHoverRadius: 4 }
        ]
      },
      options: {
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            itemSort: (a, b) => b.datasetIndex - a.datasetIndex,
            callbacks: {
              label: (c) => ' ' + c.dataset.label + ': ' + fmt.num(c.parsed.y) + ' ' + param.don_vi,
              afterBody: (items) => {
                const r = rows[items[0].dataIndex];
                return r ? ['Ngày hợp lệ: ' + fmt.int(r.so_ngay_hop_le), 'Bao phủ: ' + fmt.pct(r.ty_le_bao_phu, 0)] : [];
              }
            }
          },
          refLines: { lines: refLines() }
        },
        scales: {
          x: { grid: { display: false }, ticks: App.monoTicks({ maxRotation: 0, autoSkip: false, callback: (v, i) => (rows[i] && rows[i].thang === 1 ? rows[i].nam : '') }) },
          y: yAxis({ title: { display: true, text: param.ten + ' (' + param.don_vi + ')', font: { size: 12 } } })
        }
      },
      plugins: [shadePlugin(dryShade)]
    });
    const missing = rows.filter((r) => r.tb === null || r.tb === undefined).length;
    el('ts-cap').innerHTML = '<span class="fig-num">' + rows.length + ' tháng</span>, ' + (missing ? missing + ' tháng không có quan sát hợp lệ (đường bị ngắt). ' : 'không thiếu tháng nào. ') +
      'Vùng màu thể hiện khoảng thấp nhất – cao nhất trong thống kê; nền nhạt đánh dấu mùa khô.';
    return rows;
  }

  function shadePlugin(flags) {
    return {
      id: 'shade',
      beforeDatasetsDraw(chart) {
        const x = chart.scales.x;
        const a = chart.chartArea;
        const ctx = chart.ctx;
        const step = flags.length > 1 ? x.getPixelForValue(1) - x.getPixelForValue(0) : a.right - a.left;
        ctx.save();
        ctx.fillStyle = 'rgba(150,156,117,0.045)';
        flags.forEach((f, i) => {
          if (!f) return;
          const cx = x.getPixelForValue(i);
          ctx.fillRect(Math.max(a.left, cx - step / 2), a.top, step, a.bottom - a.top);
        });
        ctx.restore();
      }
    };
  }

  async function loadYearly(s) {
    const rows = await API.cached('/thong-ke/theo-nam', { thong_so: s.ma, ma_quan: s.quan });
    if (!current(s)) return [];
    el('yr-sub').textContent = areaName(s);
    draw('c-year', {
      type: 'bar',
      data: {
        labels: rows.map((r) => String(r.nam)),
        datasets: [
          { label: 'Min–max', data: rows.map((r) => (r.min === null || r.max === null ? null : [r.min, r.max])), backgroundColor: '#5b5f63', barPercentage: 0.025, categoryPercentage: 1, grouped: false, order: 1 },
          { label: 'Trung bình', data: rows.map((r) => r.tb), backgroundColor: rows.map((r) => ((App.pmReferenceScale(param.ma) || App.paramScale(param)).color(r.tb) || '#d9e1db')), borderColor: '#244b34', borderWidth: rows.map((r) => r.nam === s.nam ? 2 : 0), barPercentage: 0.62, categoryPercentage: 1, grouped: false, order: 2 }
        ]
      },
      options: {
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (c) => {
                if (c.datasetIndex === 0) { const r = rows[c.dataIndex]; return ' Min–max: ' + fmt.num(r.min) + ' – ' + fmt.num(r.max); }
                return ' Trung bình: ' + fmt.num(c.parsed.y) + ' ' + param.don_vi;
              },
              afterBody: (items) => { const r = rows[items[0].dataIndex]; return r ? ['Số tháng có dữ liệu: ' + r.so_thang_co_du_lieu] : []; }
            }
          },
          refLines: { lines: refLines() }
        },
        scales: {
          x: { grid: { display: false }, ticks: App.monoTicks() },
          y: yAxis({ beginAtZero: param.loai !== 'cot_khi' })
        }
      }
    });
    return rows;
  }

  async function loadSeason(s) {
    const rows = await API.cached('/thong-ke/mua-vu', { thong_so: s.ma, ma_quan: s.quan });
    if (!current(s)) return [];
    const flags = rows.map((r) => (r.thang === 12 || r.thang <= 4 ? 1 : 0));
    draw('c-season', {
      type: 'bar',
      data: {
        labels: rows.map((r) => 'T' + r.thang),
        datasets: [{ label: 'Trung bình', data: rows.map((r) => r.tb), backgroundColor: rows.map((r) => App.paramScale(param).color(r.tb) || '#ccc'), borderColor: 'rgba(26,28,30,0.35)', borderWidth: { top: 1, left: 0, right: 0, bottom: 0 }, barPercentage: 0.72, categoryPercentage: 1 }]
      },
      options: {
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { title: (it) => 'Tháng ' + rows[it[0].dataIndex].thang, label: (c) => ' ' + fmt.num(c.parsed.y) + ' ' + param.don_vi } },
          refLines: { lines: refLines() }
        },
        scales: {
          x: { grid: { display: false }, ticks: App.monoTicks() },
          y: yAxis({ beginAtZero: param.loai !== 'cot_khi' })
        }
      },
      plugins: [shadePlugin(flags)]
    });
    return rows;
  }

  async function loadCoverage(s) {
    const series = await API.cached('/thong-ke/chuoi-thoi-gian', { thong_so: s.ma, ma_quan: s.quan });
    if (!current(s)) return;
    const rows = Array.from({ length: 12 }, (_, i) => {
      const row = series.find(r => Number(r.nam) === s.nam && Number(r.thang) === i + 1);
      return { thang: i + 1, ty_le_bao_phu_tb: row ? row.ty_le_bao_phu : null, so_ngay_hop_le_tb: row ? row.so_ngay_hop_le : null };
    });
    el('bp-sub').textContent = areaName(s) + ' · ' + s.nam;
    draw('c-cover', {
      type: 'bar',
      data: {
        labels: rows.map((r) => 'T' + r.thang),
        datasets: [
          { type: 'line', label: 'Tỷ lệ bao phủ (%)', data: rows.map((r) => r.ty_le_bao_phu_tb), borderColor: '#a76b21', backgroundColor: '#a76b21', yAxisID: 'y2', pointRadius: 2.2, borderWidth: 1.4, order: 1 },
          { label: 'Số ngày hợp lệ TB', data: rows.map((r) => r.so_ngay_hop_le_tb), backgroundColor: '#8bcfa0', yAxisID: 'y', barPercentage: 0.7, categoryPercentage: 1, order: 2 }
        ]
      },
      options: {
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: true, labels: { usePointStyle: false } },
          tooltip: { callbacks: { label: (c) => ' ' + c.dataset.label + ': ' + (c.datasetIndex === 0 ? fmt.pct(c.parsed.y, 0) : fmt.num(c.parsed.y, 1)) } }
        },
        scales: {
          x: { grid: { display: false }, ticks: App.monoTicks() },
          y: yAxis({ beginAtZero: true, title: { display: true, text: 'ngày', font: { size: 11 }, color: '#74777a' } }),
          y2: { position: 'right', min: 0, max: 100, grid: { display: false }, border: { display: false }, ticks: App.monoTicks({ callback: (v) => v + '%', maxTicksLimit: 6 }) }
        }
      }
    });
  }

  function slope(rows) {
    const pts = rows.filter((r) => r.tb !== null && r.tb !== undefined);
    if (pts.length < 2) return null;
    const n = pts.length;
    const mx = pts.reduce((a, r) => a + r.nam, 0) / n;
    const my = pts.reduce((a, r) => a + r.tb, 0) / n;
    let num = 0;
    let den = 0;
    pts.forEach((r) => { num += (r.nam - mx) * (r.tb - my); den += (r.nam - mx) * (r.nam - mx); });
    return den ? num / den : null;
  }

  function renderSummary(s, series, yearly, season) {
    el('sum-sub').textContent = areaName(s);
    const valid = series.filter((r) => r.tb !== null && r.tb !== undefined);
    const mean = valid.length ? valid.reduce((a, r) => a + r.tb, 0) / valid.length : null;
    const hi = valid.reduce((m, r) => (!m || r.tb > m.tb ? r : m), null);
    const lo = valid.reduce((m, r) => (!m || r.tb < m.tb ? r : m), null);
    const sl = slope(yearly);
    const sHi = season.reduce((m, r) => (r.tb !== null && (!m || r.tb > m.tb) ? r : m), null);
    const sLo = season.reduce((m, r) => (r.tb !== null && (!m || r.tb < m.tb) ? r : m), null);
    const u = ' ' + param.don_vi;
    const years = [...new Set(series.map(row => row.nam))].sort((a, b) => a - b);
    const period = years.length ? years[0] + '–' + years[years.length - 1] : 'chưa có dữ liệu';
    el('season-sub').textContent = 'Gộp ' + period;
    el('summary').innerHTML =
      '<dt>Trung bình ' + period + '</dt><dd>' + fmt.num(mean) + u + '</dd>' +
      '<dt>Tháng cao nhất</dt><dd>' + (hi ? fmt.num(hi.tb) + ' · ' + fmt.ym(hi.nam, hi.thang) : '–') + '</dd>' +
      '<dt>Tháng thấp nhất</dt><dd>' + (lo ? fmt.num(lo.tb) + ' · ' + fmt.ym(lo.nam, lo.thang) : '–') + '</dd>' +
      '<dt>Xu hướng tuyến tính</dt><dd>' + (sl === null ? '–' : fmt.signed(sl) + u + '/năm') + '</dd>' +
      '<dt>Đỉnh mùa / đáy mùa</dt><dd>' + (sHi && sLo ? 'T' + sHi.thang + ' / T' + sLo.thang : '–') + '</dd>' +
      '<dt>Tháng thiếu dữ liệu</dt><dd>' + (series.length - valid.length) + ' / ' + series.length + '</dd>';
  }

  async function loadRanking(s) {
    const tbody = el('rank-table').querySelector('tbody');
    tbody.innerHTML = '<tr><td colspan="5"><div class="loading-line"></div></td></tr>';
    el('rank-sub').textContent = param.ten + ' · ' + (s.thang ? 'tháng ' + s.thang + '/' : 'năm ') + s.nam;
    try {
      const rows = await API.get('/thong-ke/xep-hang', { thong_so: s.ma, nam: s.nam, thang: s.thang || undefined });
      if (!current(s)) return;
      const vals = rows.filter((r) => r.gia_tri !== null && r.gia_tri !== undefined);
      const max = Math.max.apply(null, vals.map((r) => r.gia_tri).concat([scale.max]));
      const min = param.loai === 'cot_khi' ? Math.min.apply(null, vals.map((r) => r.gia_tri)) * 0.97 : 0;
      const mean = vals.length ? vals.reduce((a, r) => a + r.gia_tri, 0) / vals.length : null;
      tbody.innerHTML = rows.map((r, i) => {
        const has = r.gia_tri !== null && r.gia_tri !== undefined;
        const w = has ? Math.max(1, Math.min(100, max === min ? 100 : ((r.gia_tri - min) / (max - min)) * 100)) : 0;
        const d = has && mean ? ((r.gia_tri - mean) / mean) * 100 : null;
        const sel = s.quan && r.ma === s.quan;
        return '<tr' + (sel ? ' style="background:var(--accent-wash)"' : '') + '><td class="num muted">' + (has ? i + 1 : '–') + '</td><td>' + App.escapeHtml(r.ten) + '</td>' +
          '<td><div class="bar-cell"><div class="bar-cell__track"><div class="bar-cell__fill" style="width:' + w.toFixed(1) + '%;background:' + (scale.color(r.gia_tri) || 'transparent') + '"></div></div><span class="bar-cell__val">' + fmt.num(r.gia_tri) + '</span></div></td>' +
          '<td class="num">' + (r.so_ngay_hop_le === null || r.so_ngay_hop_le === undefined ? '–' : fmt.int(r.so_ngay_hop_le)) + '</td>' +
          '<td class="num" style="color:' + (d === null ? 'inherit' : d > 0 ? 'var(--bad)' : 'var(--good)') + '">' + fmt.pct(d, 1, true) + '</td></tr>';
      }).join('') || '<tr><td colspan="5" class="muted">Không có dữ liệu.</td></tr>';
    } catch (e) {
      if (!current(s)) return;
      tbody.innerHTML = '<tr><td colspan="5" class="muted">' + App.escapeHtml(e.message) + '</td></tr>';
    }
  }

  function updateHeader(s) {
    param = params.find((p) => p.ma === s.ma);
    scale = (!s.thang && App.pmReferenceScale(param.ma)) || App.paramScale(param);
    el('page-title').textContent = 'Thống kê ' + param.ten + ' · ' + areaName(s);
    const w = App.paramWarning(param);
    el('param-note').innerHTML = w;
    el('param-note').classList.toggle('hidden', !w);
    el('rank-unit').textContent = 'Giá trị (' + param.don_vi + ')';
    el('f-csv').href = API.url('/xuat', { thong_so: s.ma, ma_quan: s.quan });
    el('f-csv').setAttribute('download', 'thong-ke-' + s.ma + (s.quan ? '-' + s.quan : '') + '.csv');
    const u = new URL(location.href);
    u.searchParams.set('thong_so', s.ma);
    if (s.quan) u.searchParams.set('ma_quan', s.quan); else u.searchParams.delete('ma_quan');
    u.searchParams.set('nam', s.nam);
    if (s.thang) u.searchParams.set('thang', s.thang); else u.searchParams.delete('thang');
    history.replaceState(null, '', u);
  }

  async function loadAll() {
    const s = { ...state(), version: ++loadVersion };
    updateHeader(s);
    loadCoverage(s).catch((e) => { if (current(s)) App.toast('Không tải được độ bao phủ: ' + e.message, 'error'); });
    loadRanking(s);
    try {
      const [series, yearly, season] = await Promise.all([loadSeries(s), loadYearly(s), loadSeason(s)]);
      if (!current(s)) return;
      renderSummary(s, series, yearly, season);
    } catch (e) {
      if (!current(s)) return;
      el('monthly-body').innerHTML = '<tr><td colspan="6">Không tải được số liệu. Vui lòng thử lại.</td></tr>';
      App.toast('Không tải được thống kê: ' + e.message, 'error');
    }
  }

  async function init() {
    params = await App.loadParams();
    const qMa = App.qs('thong_so');
    App.fillParamSelect(el('f-param'), params, params.find((p) => p.ma === qMa) ? qMa : 'pm25');
    try {
      const rows = await API.cached('/thong-ke/theo-nam', { thong_so: el('f-param').value });
      availableYears = rows.map(row => Number(row.nam)).sort((a, b) => a - b);
    } catch (e) { availableYears = App.YEARS.slice(); }
    el('f-year').innerHTML = availableYears.map(year => '<option value="' + year + '">' + year + '</option>').join('');
    const requestedYear = Number(App.qs('nam'));
    if (availableYears.length) el('f-year').value = availableYears.includes(requestedYear) ? requestedYear : availableYears[availableYears.length - 1];
    const requestedMonth = Number(App.qs('thang'));
    App.fillMonthSelect(el('f-month'), requestedMonth >= 1 && requestedMonth <= 12 ? requestedMonth : '', 'Cả năm');
    try {
      const gj = await API.cached('/ranh-gioi');
      gj.features.map((f) => f.properties).sort((a, b) => a.ten.localeCompare(b.ten, 'vi', { numeric: true })).forEach((p) => districts.push(p));
      el('f-quan').innerHTML = '<option value="">Toàn thành phố</option>' + districts.map((d) => '<option value="' + d.ma + '">' + App.escapeHtml(d.ten) + '</option>').join('');
      const qq = App.qs('ma_quan');
      if (districts.some(d => d.ma === qq)) el('f-quan').value = qq;
    } catch (e) {
      App.toast('Không tải được danh sách quận: ' + e.message, 'error');
    }
    el('f-param').addEventListener('change', loadAll);
    el('f-quan').addEventListener('change', loadAll);
    el('f-year').addEventListener('change', loadAll);
    el('f-month').addEventListener('change', loadAll);
    loadAll();
  }

  init();
})();
