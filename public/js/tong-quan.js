(function () {
  const selYear = document.getElementById('sel-year');
  const indHost = document.getElementById('indicators');
  let params = [];
  let map;
  let geoLayer;
  let chart;
  document.getElementById('year-slot').appendChild(selYear);
  document.getElementById('portal-indicators').appendChild(document.querySelector('.editorial-indicators'));
  const slides = [
    ['Theo dõi chất lượng không khí thành phố', 'Khám phá kết quả nghiên cứu từ dữ liệu viễn thám và bản đồ phân bố theo quận, huyện.', 'thong-ke.html', 'images/air-home/hcmc-skyline.webp'],
    ['Dữ liệu viễn thám giai đoạn 2020–2025', 'Tìm hiểu các thông số khí quyển từ Sentinel-5P và bụi mịn từ MODIS/MAIAC.', 'phuong-phap.html', 'images/air-home/earth-observation.webp'],
    ['Khám phá bản đồ chất lượng không khí', 'So sánh sự phân bố các thông số giữa các khu vực và thời điểm.', 'ban-do.html', 'images/air-home/can-gio-mangrove.webp']
  ];
  let slideIndex = 0, timer, activeLayer = 0, paused = false, indicatorRequest = 0, mapRequest = 0;
  const slideBox = document.querySelector('.portal-slide'), dots = document.querySelector('.slide-dots');
  const layers = [...slideBox.querySelectorAll('.slide-image')], progress = slideBox.querySelector('.slide-progress span'), reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function showSlide(index, keepImage) { slideIndex = (index + slides.length) % slides.length; const s = slides[slideIndex]; if (!keepImage) { const next = 1 - activeLayer; layers[next].style.backgroundImage = 'linear-gradient(90deg,#002f26b5,#002f2622),url("' + s[3] + '")'; layers[next].classList.add('is-visible'); layers[activeLayer].classList.remove('is-visible'); activeLayer = next; slideBox.classList.remove('copy-enter'); void slideBox.offsetWidth; slideBox.classList.add('copy-enter'); } document.getElementById('slide-title').textContent = s[0]; document.getElementById('slide-description').textContent = s[1]; document.getElementById('slide-link').href = s[2]; dots.innerHTML = slides.map((_, i) => '<button aria-label="Trang ' + (i + 1) + '" aria-current="' + (i === slideIndex ? 'true' : 'false') + '" class="' + (i === slideIndex ? 'active' : '') + '" data-slide="' + i + '"></button>').join(''); }
  function startSlides() { clearTimeout(timer); progress.classList.remove('running'); void progress.offsetWidth; if (paused || document.hidden || reduced.matches) return; progress.classList.add('running'); timer = setTimeout(() => { showSlide(slideIndex + 1); startSlides(); }, 6000); }
  function pauseSlides() { paused = true; clearTimeout(timer); progress.classList.remove('running'); }
  function resumeSlides() { paused = slideBox.matches(':hover') || slideBox.contains(document.activeElement); startSlides(); }
  document.querySelector('.slide-prev').onclick = () => { showSlide(slideIndex - 1); startSlides(); }; document.querySelector('.slide-next').onclick = () => { showSlide(slideIndex + 1); startSlides(); }; dots.onclick = e => { if (e.target.dataset.slide !== undefined) { showSlide(Number(e.target.dataset.slide)); startSlides(); } }; slideBox.addEventListener('mouseenter', pauseSlides); slideBox.addEventListener('mouseleave', resumeSlides); slideBox.addEventListener('focusin', pauseSlides); slideBox.addEventListener('focusout', () => setTimeout(resumeSlides, 0)); document.addEventListener('visibilitychange', startSlides); let touchStart; slideBox.addEventListener('touchstart', e => { touchStart = e.changedTouches[0].clientX; pauseSlides(); }, { passive: true }); slideBox.addEventListener('touchend', e => { const dx = e.changedTouches[0].clientX - touchStart; if (Math.abs(dx) > 50) showSlide(slideIndex + (dx < 0 ? 1 : -1)); paused = false; startSlides(); }, { passive: true }); window.addEventListener('pagehide', () => clearTimeout(timer)); showSlide(0); startSlides();

  const previousValues = {};
  const animationTokens = new WeakMap();
  function animateNumber(el, from, to, duration) { const token = {}; animationTokens.set(el, token); if (!Number.isFinite(to)) { el.textContent = '—'; return; } if (reduced.matches) { el.textContent = fmt.num(to, 1); return; } const start = performance.now(); const tick = now => { if (!el.isConnected || animationTokens.get(el) !== token) return; const t = Math.min(1, (now - start) / duration); el.textContent = fmt.num(from + (to - from) * (1 - Math.pow(1 - t, 3)), 1); if (t < 1) requestAnimationFrame(tick); }; requestAnimationFrame(tick); }

  function initMap() {
    map = L.map('home-map', { zoomControl: true, scrollWheelZoom: false, attributionControl: true, zoomSnap: 0.1 }).setView(App.HCM_CENTER, 9);
    App.lightTiles(false).addTo(map);
    L.control.scale({ imperial: false, position: 'bottomright' }).addTo(map);
  }

  function indicatorHTML(p, d) {
    const scale = App.pmReferenceScale(p.ma) || App.paramScale(p);
    const tag = p.loai === 'thu_nghiem' ? '<span class="ind__tag ind__tag--warn">thử nghiệm</span>' : '<span class="ind__tag">' + App.loaiLabel(p.loai) + '</span>';
    if (!d || d.tb === null || d.tb === undefined) {
      return '<div class="ind"><div class="ind__head"><span class="ind__name">' + p.ten + '</span>' + tag + '</div><div class="ind__value">–</div><div class="muted small">Chưa có dữ liệu năm này</div></div>';
    }
    const ch = d.chenh_lech_pct;
    let delta = '<div class="ind__delta flat">Không đủ dữ liệu để so sánh</div>';
    if (ch !== null && ch !== undefined && Number.isFinite(Number(ch)) && d.tb_nam_truoc != null && Number(d.tb_nam_truoc) !== 0) {
      const cls = Math.abs(ch) < 0.5 ? 'flat' : ch > 0 ? 'up' : 'down';
      const ic = cls === 'flat' ? 'minus' : cls === 'up' ? 'arrow-up-right' : 'arrow-down-right';
      delta = '<div class="ind__delta ' + cls + '"><i data-lucide="' + ic + '"></i>' + fmt.pct(ch, 1, true) + ' so với ' + (Number(selYear.value) - 1) + '</div>';
    }
    const ruler = '<div class="ind__ruler" title="Vị trí trên thang màu"><div class="ind__ruler-bar" style="background:' + scale.gradient() + '"></div><div class="ind__ruler-mark" style="left:' + (scale.pos(d.tb) * 100).toFixed(1) + '%"></div></div>';
    const hi = d.quan_cao_nhat || {};
    const lo = d.quan_thap_nhat || {};
    return '<div class="ind">' +
      '<div class="ind__head"><i class="ind-icon" data-lucide="' + ({pm25:'cloud',pm10:'wind',no2:'factory',co:'cloud-fog',so2:'cloud-drizzle',o3:'cloud-sun'}[p.ma] || 'cloud') + '"></i><span class="ind__name">' + p.ten + '</span>' + tag + '</div>' +
      '<div class="ind__value"><span class="ind-number">' + fmt.num(d.tb, 1) + '</span><span class="ind__unit">' + p.don_vi + '</span></div><span class="ind-year">Năm ' + App.escapeHtml(selYear.value) + '</span>' +
      delta + ruler +
      '<div class="ind__rows">' +
      '<div><span>Cao nhất</span><span title="' + App.escapeHtml(hi.ten) + '">' + App.escapeHtml(hi.ten || '–') + '</span></div>' +
      '<div><span>Thấp nhất</span><span title="' + App.escapeHtml(lo.ten) + '">' + App.escapeHtml(lo.ten || '–') + '</span></div>' +
      '<div><span>Bao phủ</span><span class="mono">' + fmt.pct(d.ty_le_bao_phu, 0) + '</span></div>' +
      '</div></div>';
  }

  async function loadIndicators(year) {
    const seq = ++indicatorRequest;
    document.getElementById('indicator-period').textContent = 'Toàn thành phố · Năm ' + year;
    document.getElementById('gauge-status').textContent = 'Đang tải dữ liệu…';
    document.getElementById('highlight-change').textContent = 'Đang tải dữ liệu…';
    animateNumber(document.getElementById('gauge-value'), 0, null, 0);
    indHost.setAttribute('aria-busy', 'true');
    indHost.innerHTML = '<div class="indicator-loading" role="status">Đang tải dữ liệu năm ' + App.escapeHtml(year) + '…</div>';
    try {
      const data = await API.get('/thong-ke/tong-quan', { nam: year });
      if (seq !== indicatorRequest || Number(year) !== Number(selYear.value)) return;
      const byMa = {};
      (data || []).forEach((d) => { byMa[d.thong_so] = d; });
      const pm = byMa.pm25, value = pm && pm.tb != null && Number.isFinite(Number(pm.tb)) ? Number(pm.tb) : null; const status = document.getElementById('gauge-status'); status.textContent = value === null ? 'Chưa có dữ liệu' : value > 25 ? 'Vượt mốc tham chiếu năm' : 'Không vượt mốc tham chiếu năm'; status.className = value === null ? '' : value > 25 ? 'above-reference' : 'below-reference'; document.querySelector('.gauge-needle').style.transform = 'rotate(' + (value === null ? -90 : Math.max(-90, Math.min(90, value / 50 * 180 - 90))) + 'deg)'; animateNumber(document.getElementById('gauge-value'), previousValues.gauge ?? value, value, 1000); previousValues.gauge = value;
      document.getElementById('highlight-change').textContent = pm && pm.chenh_lech_pct != null && pm.tb_nam_truoc != null && Number(pm.tb_nam_truoc) !== 0 ? fmt.pct(pm.chenh_lech_pct,1,true) + ' so với năm ' + (Number(year)-1) : 'Không đủ dữ liệu để so sánh';
      slides[0][0] = pm && pm.chenh_lech_pct != null && pm.tb_nam_truoc != null && Number(pm.tb_nam_truoc) !== 0 ? 'PM2.5 trung bình toàn thành phố ' + (pm.chenh_lech_pct >= 0 ? 'tăng ' : 'giảm ') + fmt.num(Math.abs(pm.chenh_lech_pct), 1) + '% so với năm ' + (Number(year) - 1) : 'Theo dõi chất lượng không khí thành phố'; if (slideIndex === 0) showSlide(0, true);
      indHost.innerHTML = params.map((p) => indicatorHTML(p, byMa[p.ma])).join('');
      indHost.removeAttribute('aria-busy'); indHost.querySelectorAll('.ind').forEach((el, i) => { const v = byMa[params[i].ma]?.tb; const n = el.querySelector('.ind-number'); if (n && v != null && Number.isFinite(Number(v))) { animateNumber(n, previousValues[params[i].ma] ?? Number(v), Number(v), 1000); previousValues[params[i].ma] = Number(v); } el.style.setProperty('--card-index', i); });
      indHost.querySelectorAll('.ind').forEach((el, i) => { el.setAttribute('role', 'link'); el.tabIndex = 0; el.title = params[i].mo_ta || (params[i].ten + ' · ' + (params[i].loai === 'cot_khi' ? 'mật độ cột khí' : 'nồng độ ước tính')); const go = () => { location.href = 'thong-ke.html?thong_so=' + encodeURIComponent(params[i].ma) + '&nam=' + encodeURIComponent(year); }; el.onclick = go; el.onkeydown = e => { if (e.key === 'Enter') go(); }; });
      App.icons();
    } catch (e) {
      if (seq !== indicatorRequest) return; indHost.removeAttribute('aria-busy'); document.getElementById('gauge-status').textContent = 'Không tải được dữ liệu'; indHost.innerHTML = '<div class="ind" style="grid-column:1/-1"><div class="empty">Không tải được dữ liệu. <button type="button" id="retry-indicators">Thử lại</button></div></div>'; document.getElementById('retry-indicators').onclick = () => loadIndicators(selYear.value);
    }
  }

  async function loadMap(year) {
    const seq = ++mapRequest;
    document.getElementById('home-map').setAttribute('aria-busy', 'true');
    const p = params.find((x) => x.ma === 'pm25') || params[0];
    const scale = App.pmReferenceScale(p.ma) || App.paramScale(p);
    if (scale.threshold !== undefined) { scale.colors = ['#23865A', '#CB4A45']; scale.color = value => value === null || value === undefined || value === '' || !Number.isFinite(Number(value)) ? null : Number(value) <= scale.threshold ? scale.colors[0] : scale.colors[1]; }
    document.getElementById('map-year').textContent = 'Năm ' + year + ' · ' + p.don_vi;
    document.getElementById('home-legend').innerHTML = App.legendHTML(scale, p.ten, p.don_vi);
    try {
      const gj = await API.get('/ban-do/khu-vuc', { thong_so: p.ma, nam: year });
      if (seq !== mapRequest || Number(year) !== Number(selYear.value)) return;
      if (geoLayer) map.removeLayer(geoLayer);
      geoLayer = L.geoJSON(gj, {
        style: (f) => {
          const c = scale.color(f.properties.gia_tri);
          return { color: '#3b3d40', weight: 0.7, fillColor: c || '#e4e0d6', fillOpacity: c ? 0.82 : 0.5 };
        },
        onEachFeature: (f, layer) => {
          const pr = f.properties;
          layer.bindTooltip('<b>' + App.escapeHtml(pr.ten) + '</b><br><span class="num">' + fmt.num(pr.gia_tri) + '</span> ' + p.don_vi, { className: 'map-tip', sticky: true, direction: 'top', offset: [0, -6] });
          layer.on('mouseover', () => layer.setStyle({ weight: 2, color: '#1a1c1e' }));
          layer.on('mouseout', () => geoLayer.resetStyle(layer));
          layer.on('click', () => { location.href = 'ban-do.html?thong_so=' + p.ma + '&nam=' + year + '&quan=' + encodeURIComponent(pr.ma); });
        }
      }).addTo(map);
      map.invalidateSize({ pan: false });
      if (geoLayer.getBounds().isValid()) map.fitBounds(geoLayer.getBounds(), { padding: [22, 22], animate: false });
      document.getElementById('home-map').removeAttribute('aria-busy');
    } catch (e) {
      if (seq === mapRequest) { if (geoLayer) { map.removeLayer(geoLayer); geoLayer = null; } document.getElementById('home-map').removeAttribute('aria-busy'); App.toast('Không tải được bản đồ: ' + e.message, 'error'); }
    }
  }

  async function loadChart() {
    const p = params.find((x) => x.ma === 'pm25') || params[0];
    try {
      const rows = await API.cached('/thong-ke/chuoi-thoi-gian', { thong_so: p.ma });
      if (rows.length) document.getElementById('overview-chart-period').textContent = rows[0].nam + '–' + rows[rows.length - 1].nam + ' · Theo tháng · ' + p.don_vi;
      const labels = rows.map((r) => fmt.ym(r.nam, r.thang));
      const ctx = document.getElementById('ts-chart');
      if (chart) chart.destroy();
      chart = new Chart(ctx, {
        type: 'line',
        data: {
          labels,
          datasets: [
            { label: 'Cao nhất', data: rows.map((r) => r.max), borderWidth: 0, pointRadius: 0, fill: '+1', backgroundColor: 'rgba(35,134,90,0.16)', spanGaps: false },
            { label: 'Thấp nhất', data: rows.map((r) => r.min), borderWidth: 0, pointRadius: 0, fill: false, spanGaps: false },
            { label: 'Trung bình tháng', data: rows.map((r) => r.tb), borderColor: '#23865A', backgroundColor: '#23865A', borderWidth: 2, pointRadius: 0, pointHoverRadius: 4, spanGaps: false }
          ]
        },
        options: {
          maintainAspectRatio: false,
          animation: reduced.matches ? false : { duration: 900, easing: 'easeOutQuart' },
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: (c) => ' ' + c.dataset.label + ': ' + fmt.num(c.parsed.y, 2) + ' µg/m³'
              },
              itemSort: (a, b) => b.datasetIndex - a.datasetIndex
            },
            refLines: { lines: [] }
          },
          scales: {
            x: { grid: { display: false }, ticks: App.monoTicks({ font: { family: 'Roboto', size: 13 }, maxRotation: 0, autoSkip: false, callback: (v, i) => (rows[i] && rows[i].thang === 1 ? rows[i].nam : '') }) },
            y: { beginAtZero: true, title: { display: true, text: 'PM2.5 (µg/m³)', font: { size: 12 } }, grid: { color: '#edf2ed' }, border: { display: false }, ticks: App.monoTicks({ font: { family: 'Roboto', size: 13 }, callback: (v) => fmt.num(v, 0) }) }
          }
        }
      });
    } catch (e) {
      App.toast('Không tải được chuỗi thời gian: ' + e.message, 'error');
    }
  }

  let annualChart;
  let seasonalChart;
  let annualRows = [], ascendingYears = true;
  const annualNumber = value => typeof value === 'number' && Number.isFinite(value) ? fmt.num(value, 2) : '—';
  function renderAnnualTable() {
    const rows = [...annualRows].sort((a,b) => (ascendingYears ? 1 : -1) * (a.nam-b.nam));
    const bounds = rows.flatMap(r => [r.min, r.max]).filter(v => typeof v === 'number' && Number.isFinite(v));
    const low = bounds.length ? Math.min(...bounds) : 0, high = bounds.length ? Math.max(...bounds) : 1, span = high-low || 1;
    const pct = value => Math.max(0,Math.min(100,(value-low)/span*100));
    document.getElementById('overview-annual-body').innerHTML = rows.map(r => { const valid = [r.min,r.max,r.tb].every(v => typeof v === 'number' && Number.isFinite(v)) && r.min <= r.max; const months = Number.isFinite(r.so_thang_co_du_lieu) ? Math.max(0,Math.min(12,r.so_thang_co_du_lieu)) : null; const range = valid ? '<div class="annual-range" role="img" aria-label="Thấp nhất '+annualNumber(r.min)+', trung bình '+annualNumber(r.tb)+', cao nhất '+annualNumber(r.max)+' µg/m³"><span style="left:'+pct(r.min)+'%;width:'+(pct(r.max)-pct(r.min))+'%"></span><i style="left:'+pct(r.tb)+'%"></i></div>' : '—'; return '<tr data-year="'+Number(r.nam)+'" tabindex="0" aria-label="Chọn năm '+Number(r.nam)+'" class="'+(Number(r.nam)===Number(selYear.value)?'selected':'')+'"><th scope="row">'+Number(r.nam)+'</th><td class="num annual-mean">'+annualNumber(r.tb)+'</td><td class="num">'+annualNumber(r.min)+'</td><td class="num">'+annualNumber(r.max)+'</td><td>'+range+'</td><td><span class="annual-coverage"><span>'+ (months === null ? '—' : months+' / 12') +'</span>'+(months === null ? '' : '<i><b style="width:'+(months/12*100)+'%"></b></i>')+'</span></td></tr>'; }).join('') || '<tr><td colspan="6">Chưa có dữ liệu.</td></tr>';
  }
  function renderHighlights() {
    const selected = annualRows.find(r => Number(r.nam) === Number(selYear.value));
    const eligible = annualRows.filter(r => typeof r.tb === 'number' && Number.isFinite(r.tb));
    const min = eligible.reduce((a,b)=>!a || b.tb<a.tb?b:a,null);
    const counted = annualRows.filter(r => Number.isFinite(r.so_thang_co_du_lieu));
    document.getElementById('highlight-current-label').textContent = 'PM2.5 trung bình năm '+selYear.value;
    document.getElementById('highlight-current').textContent = annualNumber(selected?.tb);
    document.getElementById('highlight-min').textContent = annualNumber(min?.tb);
    document.getElementById('highlight-min-year').textContent = min ? 'Năm '+min.nam+' · giai đoạn nghiên cứu' : 'Chưa có dữ liệu';
    document.getElementById('highlight-months').textContent = counted.length ? counted.reduce((n,r)=>n+r.so_thang_co_du_lieu,0)+' / '+(annualRows.length*12) : '—';
  }
  document.getElementById('annual-sort').addEventListener('click', e => { ascendingYears = !ascendingYears; e.currentTarget.textContent = ascendingYears ? 'Năm ↑' : 'Năm ↓'; e.currentTarget.setAttribute('aria-label', ascendingYears ? 'Sắp xếp năm giảm dần' : 'Sắp xếp năm tăng dần'); renderAnnualTable(); });
  document.getElementById('overview-annual-body').addEventListener('click', e => { const row=e.target.closest('tr[data-year]'); if(row){selYear.value=row.dataset.year;selYear.dispatchEvent(new Event('change'));} });
  document.getElementById('overview-annual-body').addEventListener('keydown', e => { if(e.key==='Enter'||e.key===' '){const row=e.target.closest('tr[data-year]'); if(row){e.preventDefault();row.click();}} });
  document.getElementById('annual-export').addEventListener('click', () => { const lines=[['Năm','Trung bình (µg/m³)','Thấp nhất (µg/m³)','Cao nhất (µg/m³)','Tháng có dữ liệu'], ...[...annualRows].sort((a,b)=>(ascendingYears?1:-1)*(a.nam-b.nam)).map(r=>[r.nam,r.tb,r.min,r.max,r.so_thang_co_du_lieu])]; const csv='\uFEFF'+lines.map(row=>row.map(v=>'"'+String(v ?? '').replace(/"/g,'""')+'"').join(',')).join('\r\n'); const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})); const a=document.createElement('a'); a.href=url;a.download='pm25-theo-nam.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000); });
  const guides={pm25:['PM2.5 · Bụi mịn ước tính','PM2.5 được ước tính từ độ dày quang học sol khí (AOD) ở hai bước sóng 0,47 và 0,55 µm theo mô hình đã công bố cho TP.HCM. Đây là nồng độ ước tính gần mặt đất, không thay cho số đo trạm.','pm25-city-aerial.webp'],pm10:['PM10 · Bụi ước tính','PM10 ước tính từ AOD MODIS/MAIAC ở bước sóng 0,55 µm: PM10 = 323,29 × AOD₅₅₀. Mô hình cần được kiểm định tại TP.HCM.','pm10-satellite.webp'],gas:['Các thông số khí · Mật độ cột','NO₂, CO, SO₂ và O₃ là mật độ cột khí (lượng khí trên một đơn vị diện tích trong cả cột khí quyển), không phải nồng độ tại mặt đất. Các giá trị này dùng để so sánh giữa nơi và thời điểm, không so với quy chuẩn.','earth-observation.webp']};
  const tabs=[...document.querySelectorAll('.guide-tabs [role=tab]')]; function selectGuide(tab){const g=guides[tab.dataset.guide];tabs.forEach(t=>{const selected=t===tab;t.setAttribute('aria-selected',String(selected));t.tabIndex=selected?0:-1});const panel=document.getElementById('guide-panel');panel.setAttribute('aria-labelledby',tab.id);document.getElementById('guide-title').textContent=g[0];document.getElementById('guide-text').textContent=g[1];document.getElementById('guide-image').src='images/air-home/'+g[2];document.getElementById('guide-image').alt='Hình minh họa '+g[0];panel.classList.remove('guide-fade');void panel.offsetWidth;panel.classList.add('guide-fade');} tabs.forEach((tab,i)=>{tab.addEventListener('click',()=>selectGuide(tab));tab.addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();const next=tabs[(i+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length];next.focus();selectGuide(next)}})});
  const valueLabels = {
    id: 'overviewValueLabels',
    afterDatasetsDraw(chart) {
      const { ctx, chartArea } = chart;
      ctx.save();
      ctx.font = '500 11px "Roboto", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      const meta = chart.getDatasetMeta(0);
      let rightEdge = -Infinity;
      meta.data.forEach((point, index) => {
        const value = chart.data.datasets[0].data[index];
        if (typeof value !== 'number' || !Number.isFinite(value) || point.skip) return;
        const label = fmt.num(value, 1);
        const width = ctx.measureText(label).width;
        const x = Math.max(chartArea.left + width / 2, Math.min(chartArea.right - width / 2, point.x));
        if (x - width / 2 < rightEdge + 3) return;
        const y = Math.max(chartArea.top + 12, point.y - 8);
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#fff';
        ctx.strokeText(label, x, y);
        ctx.fillStyle = '#205d35';
        ctx.fillText(label, x, y);
        rightEdge = x + width / 2;
      });
      ctx.restore();
    }
  };
  async function loadExtraCharts() {
    const options = () => ({
      animation: reduced.matches ? false : { duration: 900, easing: 'easeOutQuart' },
      layout: { padding: { top: 18 } },
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => fmt.num(c.parsed.y, 2) + ' µg/m³' } } },
      scales: {
        x: { grid: { display: false }, ticks: App.monoTicks({ maxRotation: 0 }) },
        y: { beginAtZero: true, grace: '12%', title: { display: true, text: 'µg/m³' }, grid: { color: '#edf2ed' }, border: { display: false }, ticks: App.monoTicks({ maxTicksLimit: 5 }) }
      }
    });
    const jobs = [
      (async () => {
        const rows = await API.cached('/thong-ke/theo-nam', { thong_so: 'pm25' });
        annualRows = rows; renderAnnualTable(); renderHighlights();
        if (annualChart) annualChart.destroy();
        annualChart = new Chart(document.getElementById('overview-year'), {
          plugins: [valueLabels],
          type: 'bar', data: { labels: rows.map(r => r.nam), datasets: [{ label: 'PM2.5', data: rows.map(r => r.tb), backgroundColor: rows.map(r => r.tb == null ? 'transparent' : r.tb <= 25 ? '#23865A' : '#CB4A45'), borderColor: '#234e30', borderWidth: rows.map(r => Number(r.nam) === Number(selYear.value) ? 2 : 0), maxBarThickness: 44 }] }, options: options()
        });
      })(),
      (async () => {
        const rows = await API.cached('/thong-ke/mua-vu', { thong_so: 'pm25' });
        if (seasonalChart) seasonalChart.destroy();
        seasonalChart = new Chart(document.getElementById('overview-season'), {
          plugins: [valueLabels],
          type: 'line', data: { labels: rows.map(r => 'T' + r.thang), datasets: [{ label: 'PM2.5', data: rows.map(r => r.tb), borderColor: '#23865A', backgroundColor: 'rgba(35,134,90,.15)', fill: true, borderWidth: 2, pointRadius: 3, pointHoverRadius: 5, spanGaps: false }] }, options: options()
        });
      })()
    ];
    const results = await Promise.allSettled(jobs);
    results.forEach((r, i) => {
      if (r.status === 'rejected') {
        if (i === 0) document.getElementById('overview-annual-body').innerHTML = '<tr><td colspan="6">Không tải được số liệu. Vui lòng tải lại trang.</td></tr>';
        const canvas = document.getElementById(i === 0 ? 'overview-year' : 'overview-season');
        canvas.parentElement.textContent = 'Không tải được biểu đồ. Tải lại trang để thử lại.';
      }
    });
  }

  async function init() {
    params = await App.loadParams();
    const qYear = App.qs('nam');
    const [annual, boundaries] = await Promise.allSettled([
      API.cached('/thong-ke/theo-nam', { thong_so: 'pm25' }), API.get('/ranh-gioi')
    ]);
    const years = annual.status === 'fulfilled' ? annual.value.map(row => Number(row.nam)).sort((a, b) => a - b) : App.YEARS;
    const selected = years.includes(Number(qYear)) ? Number(qYear) : years[years.length - 1];
    selYear.innerHTML = years.map(year => '<option value="' + year + '">' + year + '</option>').join('');
    if (selected) selYear.value = selected;
    const period = years.length ? years[0] + '–' + years[years.length - 1] : 'Chưa có dữ liệu';
    document.getElementById('analysis-period').textContent = period + (boundaries.status === 'fulfilled' ? ' · ' + boundaries.value.features.length + ' quận, huyện' : '');
    document.getElementById('overview-period').textContent = period;
    document.getElementById('overview-data-period').textContent = period + ' · Theo tháng';
    if (boundaries.status === 'fulfilled') {
      const count = boundaries.value.features.length;
      document.getElementById('overview-district-count').textContent = count + ' quận/huyện · GAUL 2015';
      document.getElementById('overview-scope').textContent = 'Theo dõi PM2.5, PM10 và bốn thông số khí trên ' + count + ' quận/huyện qua dữ liệu thống kê theo tháng.';
    } else document.getElementById('overview-district-count').textContent = 'Chưa tải được ranh giới';
    initMap();
    const y = selYear.value;
    loadIndicators(y);
    loadMap(y);
    loadChart();
    loadExtraCharts();
    selYear.addEventListener('change', () => {
      renderAnnualTable(); renderHighlights();
      loadIndicators(selYear.value);
      loadMap(selYear.value);
      if (annualChart) {
        annualChart.data.datasets[0].borderWidth = annualChart.data.labels.map(y => Number(y) === Number(selYear.value) ? 2 : 0);
        annualChart.update();
      }
    });
  }

  init();
})();
