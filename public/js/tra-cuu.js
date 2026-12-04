(function () {
  const el = id => document.getElementById(id);
  const esc = App.escapeHtml;
  let parameters = [], districts = [], requestId = 0;
  let chart = null;
  let locationRequest = 0;
  let stopLocationWatch = null;
  const normalize = text => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().trim();

  function chooseLocation() {
    locationRequest++;
    if (stopLocationWatch) stopLocationWatch();
    el('location-current').disabled = false;
    const query = normalize(el('location-input').value);
    if (!query) { el('location-hint').textContent = 'Nhập tên quận, huyện để tìm.'; return; }
    const exact = districts.filter(d => normalize(d.ten) === query || normalize(d.ma) === query);
    const matches = exact.length ? exact : districts.filter(d => normalize(d.ten).includes(query));
    if (matches.length !== 1) {
      el('location-hint').textContent = matches.length ? 'Có nhiều khu vực phù hợp. Hãy nhập rõ tên quận, huyện.' : 'Không tìm thấy quận, huyện. Hãy chọn tên từ danh sách gợi ý.';
      return;
    }
    el('lookup-area').value = matches[0].ma;
    el('location-input').value = matches[0].ten;
    el('location-hint').textContent = 'Đã chọn ' + matches[0].ten + '.';
    search();
  }

  function locate() {
    if (!navigator.geolocation) { el('location-hint').textContent = 'Trình duyệt không hỗ trợ xác định vị trí. Hãy chọn quận, huyện.'; return; }
    el('location-current').disabled = true;
    const seq = ++locationRequest;
    el('location-hint').textContent = 'Đang lấy vị trí mới, vui lòng chờ…';
    let best = null, watchId = null, timer = null, finished = false;
    const finish = async (error, cancelled = false) => {
      if (finished) return;
      finished = true;
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
      if (timer !== null) clearTimeout(timer);
      stopLocationWatch = null;
      if (cancelled || seq !== locationRequest) return;
      const position = best;
      if (!position) {
        el('location-current').disabled = false;
        el('location-hint').textContent = error?.code === 1 ? 'Bạn chưa cho phép truy cập vị trí. Hãy chọn quận, huyện bên dưới.' : 'Không lấy được vị trí. Hãy thử lại hoặc chọn quận, huyện.';
        return;
      }
      if (seq !== locationRequest) return;
      try {
        const data = await API.get('/tra-cuu', { lat: position.coords.latitude, lng: position.coords.longitude, nam: el('lookup-year').value });
        if (seq !== locationRequest) return;
        if (!data.quan || !districts.some(d => d.ma === data.quan.ma)) { el('location-hint').textContent = 'Vị trí nằm ngoài khu vực dữ liệu. Hãy chọn quận, huyện.'; return; }
        el('lookup-area').value = data.quan.ma;
        el('location-input').value = data.quan.ten;
        const accuracy = Number.isFinite(position.coords.accuracy) ? Math.round(position.coords.accuracy) : null;
        const coordinates = position.coords.latitude.toFixed(5) + ', ' + position.coords.longitude.toFixed(5);
        el('location-hint').textContent = 'Tọa độ thiết bị: ' + coordinates + (accuracy !== null ? ' · Sai số ước tính: ' + fmt.int(accuracy) + ' m' : '') + ' · Quận/huyện gần đúng: ' + data.quan.ten + '. ' + (accuracy !== null && accuracy > 500 ? 'Sai số lớn: hãy bật vị trí chính xác trên thiết bị hoặc chọn lại khu vực. ' : '') + 'Số liệu là trung bình theo quận/huyện.';
        await search();
      } catch (error) { if (seq === locationRequest) el('location-hint').textContent = 'Không xác định được khu vực: ' + error.message; }
      finally { if (seq === locationRequest) el('location-current').disabled = false; }
    };
    stopLocationWatch = () => finish(null, true);
    watchId = navigator.geolocation.watchPosition(position => {
      if (seq !== locationRequest || finished) return;
      if (!best || position.coords.accuracy < best.coords.accuracy) best = position;
      if (best.coords.accuracy <= 100) { finish(); return; }
      el('location-hint').textContent = 'Đang cải thiện vị trí (sai số tốt nhất khoảng ' + fmt.int(Math.round(best.coords.accuracy)) + ' m)…';
      if (timer === null) timer = setTimeout(() => finish(), 10000);
    }, error => { if (error.code === 1 || !best) finish(error); }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  }

  async function search(event) {
    if (event) event.preventDefault();
    const seq = ++requestId;
    const ma = el('lookup-param').value, area = el('lookup-area').value, year = Number(el('lookup-year').value), month = Number(el('lookup-month').value) || null;
    const parameter = parameters.find(p => p.ma === ma), district = districts.find(d => d.ma === area);
    if (!parameter || !district) return;
    el('lookup-results').hidden = true;
    el('lookup-status').textContent = 'Đang tải dữ liệu…';
    const submit = el('lookup-form').querySelector('[type="submit"]'); submit.disabled = true; submit.textContent = 'Đang tra cứu…';
    try {
      const query = { thong_so: ma, nam: year };
      if (month) query.thang = month;
      const [maps, series, previous] = await Promise.all([
        Promise.all(parameters.map(p => API.get('/ban-do/khu-vuc', { ...query, thong_so: p.ma }))),
        API.get('/thong-ke/chuoi-thoi-gian', { thong_so: ma, ma_quan: area, tu: year + '-01', den: year + '-12' }),
        year > App.YEARS[0] ? Promise.all(parameters.map(p => API.get('/ban-do/khu-vuc', { ...query, nam: year - 1, thong_so: p.ma }).catch(() => null))) : Promise.resolve([])
      ]);
      if (seq !== requestId) return;
      const feature = maps[parameters.findIndex(p => p.ma === ma)].features.find(f => f.properties.ma === area);
      const data = feature && feature.properties;
      const rows = month ? series.filter(r => r.thang === month) : series;
      if (!data || data.gia_tri == null) {
        el('lookup-status').textContent = 'Không có dữ liệu trung bình cho lựa chọn này.';
        return;
      }
      el('lookup-title').textContent = district.ten + ' · ' + parameter.ten;
      el('lookup-period').textContent = month ? 'Tháng ' + month + '/' + year : 'Trung bình năm ' + year;
      el('all-period').textContent = month ? 'Tháng ' + month + '/' + year : 'Năm ' + year;
      el('all-values').innerHTML = parameters.map((p, i) => {
        const item = maps[i].features.find(f => f.properties.ma === area);
        const value = item?.properties?.gia_tri;
        const before = previous[i]?.features.find(f => f.properties.ma === area)?.properties?.gia_tri;
        const diff = value != null && before != null && before !== 0 ? (value - before) / Math.abs(before) * 100 : null;
        const available = maps[i].features.map(f => f.properties).filter(f => typeof f.gia_tri === 'number').sort((a,b) => b.gia_tri-a.gia_tri);
        const scale = (!month && App.pmReferenceScale(p.ma)) || App.paramScale(p);
        const selectedColor = !month && App.pmReferenceScale(p.ma) ? scale.color(value) : '#087c39';
        return '<button type="button" class="pollutant-card" data-param="' + esc(p.ma) + '" aria-pressed="' + (p.ma === ma) + '"><span class="pollutant-head"><b>' + esc(p.ten) + '</b><small>' + (p.loai === 'cot_khi' ? 'cột khí' : 'ước tính') + '</small></span><span class="pollutant-reading"><strong style="color:' + (selectedColor || '#087c39') + '">' + (value == null ? '–' : esc(fmt.num(value))) + '</strong> ' + esc(p.don_vi) + '</span><span class="pollutant-change">' + (diff == null ? 'Không có dữ liệu so sánh' : (diff > 0 ? '↑ +' : diff < 0 ? '↓ ' : '') + esc(fmt.num(diff, 1)) + '% so với ' + (year - 1)) + '</span><span class="pollutant-scale" style="background:' + esc(scale.gradient()) + '">' + (value == null ? '' : '<i style="left:' + (scale.pos(value) * 100) + '%"></i>') + '</span><span class="pollutant-detail"><span>Cao nhất <b>' + esc(available[0]?.ten || '–') + '</b></span><span>Thấp nhất <b>' + esc(available[available.length-1]?.ten || '–') + '</b></span><span>Bao phủ <b>' + (item?.properties?.ty_le_bao_phu == null ? '–' : esc(fmt.num(item.properties.ty_le_bao_phu, 1)) + '%') + '</b></span></span></button>';
      }).join('');
      el('trend-note').textContent = parameter.ten + ' · ' + parameter.don_vi + ' · ' + district.ten + ' · ' + year;
      if (chart) chart.destroy();
      const monthly = new Map(series.map(r => [r.thang, r.tb]));
      const chartScale = (!month && App.pmReferenceScale(parameter.ma)) || App.paramScale(parameter);
      el('trend-scale-note').textContent = chartScale.threshold !== undefined ? 'Màu theo thang tham chiếu năm đang hiển thị; không dùng để đánh giá mức vượt chuẩn theo tháng.' : 'Màu cột theo thang màu của thông số phía trên.';
      chart = new Chart(el('lookup-chart'), { type:'bar', data:{ labels:Array.from({length:12},(_,i) => 'T' + (i+1)), datasets:[{ data:Array.from({length:12},(_,i) => monthly.get(i+1) ?? null), backgroundColor:Array.from({length:12},(_,i) => chartScale.color(monthly.get(i+1)) || '#d9d4c8'), borderColor:Array.from({length:12},(_,i) => month === i+1 ? '#203e2b' : 'transparent'), borderWidth:Array.from({length:12},(_,i) => month === i+1 ? 2 : 0), borderRadius:2 }] }, options:{ responsive:true, maintainAspectRatio:false, animation:false, layout:{padding:{top:20,bottom:12}}, plugins:{ legend:{display:false}, tooltip:{ callbacks:{ label:c => 'Trung bình: ' + fmt.num(c.parsed.y) + ' ' + parameter.don_vi } } }, scales:{ x:{ grid:{display:false} }, y:{ grid:{color:'#e5eee7'}, ticks:{maxTicksLimit:5} } } }, plugins:[{ id:'lookupValues', afterDatasetsDraw(instance) { const ctx=instance.ctx, dataset=instance.data.datasets[0]; ctx.save(); ctx.font='11px Roboto, sans-serif'; ctx.fillStyle='#344a3a'; ctx.textAlign='center'; ctx.textBaseline='bottom'; instance.getDatasetMeta(0).data.forEach((bar,i) => { const value=dataset.data[i]; if (typeof value !== 'number') return; if (value < 0) { ctx.textBaseline='top'; ctx.fillText(fmt.num(value),bar.x,bar.y+4); ctx.textBaseline='bottom'; } else ctx.fillText(fmt.num(value),bar.x,bar.y-4); }); ctx.restore(); } }] });
      el('lookup-detail-note').textContent = month ? 'Dữ liệu của tháng được chọn.' : 'Dữ liệu của từng tháng trong năm ' + year + '.';
      const number = v => v == null ? '–' : esc(fmt.num(v));
      const valid = rows.filter(r => typeof r.tb === 'number');
      const highest = valid.reduce((a, b) => !a || b.tb > a.tb ? b : a, null);
      const lowest = valid.reduce((a, b) => !a || b.tb < a.tb ? b : a, null);
      el('lookup-table-unit').textContent = parameter.ten + ' · ' + parameter.don_vi;
      el('lookup-rows').innerHTML = rows.map(r => '<tr><td><strong>Tháng ' + r.thang + '</strong>' + (!month && highest && r.thang === highest.thang ? ' <span class="lookup-row-tag">Cao nhất</span>' : !month && lowest && r.thang === lowest.thang ? ' <span class="lookup-row-tag low">Thấp nhất</span>' : '') + '</td><td class="lookup-mean">' + number(r.tb) + '</td><td>' + number(r.min) + '</td><td>' + number(r.max) + '</td><td>' + (r.so_ngay_hop_le == null ? '–' : esc(fmt.int(r.so_ngay_hop_le))) + '</td><td>' + (r.ty_le_bao_phu == null ? '–' : esc(fmt.num(r.ty_le_bao_phu, 1)) + '%') + '</td></tr>').join('') || '<tr><td colspan="6">Không có dữ liệu chi tiết.</td></tr>';
      const url = new URLSearchParams({ thong_so: ma, nam: String(year), quan: area });
      if (month) url.set('thang', String(month));
      el('lookup-map').href = 'ban-do.html?' + url.toString();
      el('lookup-status').textContent = '';
      el('lookup-results').hidden = false;
      chart.resize();
    } catch (error) {
      if (seq === requestId) el('lookup-status').textContent = 'Không tải được kết quả: ' + error.message;
    } finally {
      if (seq === requestId) { submit.disabled = false; submit.textContent = 'Tra cứu'; }
    }
  }

  async function init() {
    el('lookup-status').textContent = 'Đang tải danh mục…';
    try {
      const [p, boundary] = await Promise.all([API.get('/thong-so'), API.get('/ranh-gioi')]);
      parameters = p; districts = boundary.features.map(f => f.properties);
      el('lookup-area').innerHTML = '<option value="">Chọn quận, huyện</option>' + districts.map(d => '<option value="' + esc(d.ma) + '">' + esc(d.ten) + '</option>').join('');
      el('location-list').innerHTML = districts.map(d => '<option value="' + esc(d.ten) + '"></option>').join('');
      el('lookup-param').innerHTML = parameters.map(p => '<option value="' + esc(p.ma) + '">' + esc(p.ten) + '</option>').join('');
      App.fillYearSelect(el('lookup-year'), App.YEARS[App.YEARS.length - 1]);
      App.fillMonthSelect(el('lookup-month'), null, 'Cả năm');
      el('lookup-form').addEventListener('submit', search);
      el('lookup-reset').addEventListener('click', () => { requestId++; locationRequest++; if (stopLocationWatch) stopLocationWatch(); el('lookup-area').value = ''; el('lookup-param').selectedIndex = 0; el('lookup-year').value = String(App.YEARS[App.YEARS.length - 1]); el('lookup-month').value = ''; el('location-input').value = ''; el('location-hint').textContent = ''; el('lookup-results').hidden = true; el('lookup-status').textContent = ''; const submit = el('lookup-form').querySelector('[type="submit"]'); submit.disabled = false; submit.textContent = 'Tra cứu'; });
      el('location-find').addEventListener('click', chooseLocation);
      el('location-input').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); chooseLocation(); } });
      el('location-current').addEventListener('click', locate);
      el('lookup-area').addEventListener('change', () => { locationRequest++; if (stopLocationWatch) stopLocationWatch(); el('location-current').disabled = false; const district = districts.find(d => d.ma === el('lookup-area').value); if (district) { el('location-input').value = district.ten; el('location-hint').textContent = ''; } });
      el('all-values').addEventListener('click', e => { const button = e.target.closest('[data-param]'); if (!button) return; el('lookup-param').value = button.dataset.param; search(); });
      el('lookup-status').textContent = '';
    } catch (error) { el('lookup-status').textContent = 'Không tải được danh mục: ' + error.message; }
  }
  init();
})();

