(function () {
  const el = (id) => document.getElementById(id);
  const esc = App.escapeHtml;
  let layers = [];
  let params = [];
  let editingId = null;
  let editingParam = null;
  let records = [], districts = [], recordPage = 1, recordTotal = 0, recordEditing = false, recordRequest = 0;
  let selectedRecords = new Set();
  let file = null;
  let trendChart, districtChart;
  let dashboardYear;

  function showLogin() {
    document.body.classList.add('login-page');
    el('view-login').classList.remove('hidden');
    el('view-admin').classList.add('hidden');
    setTimeout(() => el('u').focus(), 0);
  }

  function showAdmin() {
    document.body.classList.remove('login-page');
    el('view-login').classList.add('hidden');
    el('view-admin').classList.remove('hidden');
    el('who').textContent = API.token.name() || 'quản trị viên';
    showAdminSection(location.hash);
    loadSystem();
    loadLayers();
    loadParams();
    initRecords();
  }

  async function initRecords() {
    try {
      const geo = await API.get('/ranh-gioi');
      districts = geo.features.map(f => f.properties);
      const options = (items, value, label) => items.map(x => '<option value="' + esc(value(x)) + '">' + esc(label(x)) + '</option>').join('');
      const districtOptions = options(districts, x => x.ma, x => x.ten);
      el('record-districts').innerHTML = districts.map(x => '<option value="' + esc(x.ten) + '"></option>').join('');
      el('record-quan').innerHTML = '<option value="">Tất cả quận/huyện</option>' + districtOptions;
      el('r-quan').innerHTML = districtOptions;
      const p = await API.get('/thong-so');
      const paramOptions = options(p, x => x.ma, x => x.ten);
      el('record-param').innerHTML = '<option value="">Tất cả thông số</option>' + paramOptions;
      el('r-param').innerHTML = paramOptions;
      const years = App.YEARS.map(y => '<option value="' + y + '">' + y + '</option>').join('');
      const months = Array.from({length:12}, (_,i) => '<option value="' + (i+1) + '">' + (i+1) + '</option>').join('');
      el('record-year').innerHTML = '<option value="">Tất cả năm</option>' + years;
      el('r-year').innerHTML = years;
      el('record-month').innerHTML = '<option value="">Tất cả tháng</option>' + months;
      el('r-month').innerHTML = months;
      recordPage = 1; await loadRecords();
    } catch (e) { if (!handleAuthError(e)) el('record-count').textContent = e.message; }
  }

  async function loadRecords() {
    const seq = ++recordRequest;
    selectedRecords.clear(); updateRecordSelection();
    const filters = { ma_quan: el('record-quan').value, thong_so: el('record-param').value, nam: el('record-year').value, thang: el('record-month').value, trang: recordPage };
    el('record-count').textContent = 'Đang tải…';
    try {
      const result = await API.authGet('/quan-tri/thong-ke', filters);
      if (seq !== recordRequest) return;
      records = result.dong; recordTotal = result.tong;
      if (!records.length && recordPage > 1) { recordPage--; return loadRecords(); }
      const display = v => v == null ? '–' : esc(v);
      el('record-table').querySelector('tbody').innerHTML = records.map((r, i) => '<tr><td><input type="checkbox" data-record-select="' + i + '" aria-label="Chọn ' + esc(r.ma_quan + ' ' + r.thong_so + ' ' + r.thang + '/' + r.nam) + '"></td><td>' + esc((districts.find(d => d.ma === r.ma_quan) || {}).ten || r.ma_quan) + '</td><td>' + esc(paramName(r.thong_so)) + '</td><td>' + r.thang + '/' + r.nam + '</td><td>' + display(r.tb) + '</td><td>' + display(r.min) + '</td><td>' + display(r.max) + '</td><td>' + display(r.so_ngay_hop_le) + '</td><td>' + display(r.ty_le_bao_phu) + '</td><td><button type="button" class="btn btn--ghost btn--sm" data-record-edit="' + i + '">Sửa</button> <button type="button" class="btn btn--ghost btn--sm" data-record-delete="' + i + '">Xóa</button></td></tr>').join('') || '<tr><td colspan="10">Không có bản ghi phù hợp. Hãy thử thay đổi bộ lọc.</td></tr>';
      el('record-count').textContent = recordTotal ? 'Hiển thị ' + ((recordPage - 1) * 25 + 1) + '–' + ((recordPage - 1) * 25 + records.length) + ' / ' + fmt.int(recordTotal) + ' bản ghi' : '0 bản ghi';
      const pages = Math.max(1, Math.ceil(recordTotal / 25));
      el('record-page').textContent = '/ ' + pages;
      el('record-page-input').value = recordPage;
      el('record-page-input').max = pages;
      el('record-prev').disabled = recordPage <= 1;
      el('record-next').disabled = recordPage * 25 >= recordTotal;
    } catch (e) { if (seq === recordRequest && !handleAuthError(e)) { records = []; el('record-table').querySelector('tbody').innerHTML = '<tr><td colspan="10">Không tải được dữ liệu. Hãy thử lại.</td></tr>'; el('record-count').textContent = e.message; } }
  }

  function updateRecordSelection() {
    el('record-selection').textContent = selectedRecords.size ? 'Đã chọn ' + selectedRecords.size + ' bản ghi trên trang này' : 'Chọn bản ghi để thực hiện thao tác';
    el('record-bulk-delete').disabled = selectedRecords.size === 0;
    el('record-select-page').checked = records.length > 0 && selectedRecords.size === records.length;
    el('record-select-page').indeterminate = selectedRecords.size > 0 && selectedRecords.size < records.length;
  }

  function openRecord(row) {
    recordEditing = !!row;
    const form = el('record-form'); form.reset();
    for (const k of ['ma_quan','thong_so','nam','thang','tb','min','max','so_ngay_hop_le','ty_le_bao_phu']) {
      form.elements[k].disabled = recordEditing && ['ma_quan','thong_so','nam','thang'].includes(k);
      if (row) form.elements[k].value = row[k] ?? '';
    }
    if (!row) { form.elements.nam.value = el('record-year').value || String(App.YEARS[App.YEARS.length - 1]); if (el('record-quan').value) form.elements.ma_quan.value = el('record-quan').value; if (el('record-param').value) form.elements.thong_so.value = el('record-param').value; if (el('record-month').value) form.elements.thang.value = el('record-month').value; form.elements.so_ngay_hop_le.value = '0'; }
    el('record-dialog-title').textContent = row ? 'Sửa bản ghi thống kê' : 'Thêm bản ghi thống kê';
    el('record-hint').textContent = row ? 'Khóa quận, thông số, năm và tháng được giữ nguyên.' : 'Mỗi quận, thông số, năm và tháng chỉ có một bản ghi.';
    el('record-error').textContent = ''; el('record-dialog').showModal();
  }

  async function loadParams() {
    try {
      params = await API.get('/thong-so');
      el('param-table').querySelector('tbody').innerHTML = params.map(p => '<tr><td><strong>' + esc(p.ten) + '</strong><span class="param-code">' + esc(p.ma) + '</span></td><td>' + esc(p.don_vi) + '</td><td>' + esc(p.nguon || '–') + '</td><td>' + esc(p.ve_tinh || '–') + '</td><td><button class="btn btn--ghost btn--sm" type="button" data-param="' + esc(p.ma) + '">Chỉnh sửa</button></td></tr>').join('');
      el('l-ts').innerHTML = '<option value="">Ranh giới</option>' + params.map(p => '<option value="' + esc(p.ma) + '">' + esc(p.ten) + '</option>').join('');
      loadLayers();
    } catch (e) {
      if (!handleAuthError(e)) el('param-table').querySelector('tbody').innerHTML = '<tr><td colspan="5">' + esc(e.message) + '</td></tr>';
    }
  }

  function handleAuthError(e) {
    if (e && e.status === 401) {
      API.token.clear();
      App.toast('Phiên đăng nhập đã hết hạn. Đăng nhập lại để tiếp tục.', 'error');
      showLogin();
      return true;
    }
    return false;
  }

  function duration(s) {
    if (s === undefined || s === null) return '–';
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return h ? h + ' giờ ' + m + ' phút' : m + ' phút';
  }

  async function loadSystem() {
    try {
      const d = await API.authGet('/he-thong');
      const ok = d.che_do === 'postgis';
      dashboardYear = d.giai_doan?.den;
      el('connection-status').textContent = ok ? 'PostgreSQL/PostGIS · Đã kết nối' : 'Dữ liệu tệp · Đã kết nối';
      el('connection-status').classList.add('is-connected');
      const ct = d.chi_tiet || {};
      el('sysinfo').innerHTML =
        kpi('wind', 'Thông số ô nhiễm', fmt.int(ct.thong_so), 'Thông số đang quản lý') +
        kpi('layers', 'Khu vực quản lý', fmt.int(ct.ranh_gioi), 'Quận, huyện và thành phố') +
        kpi('calendar-days', 'Dữ liệu lịch sử', d.giai_doan?.tu != null ? d.giai_doan.tu + ' – ' + d.giai_doan.den : '–', 'Giai đoạn thống kê') +
        kpi('database', 'Bản ghi thống kê', fmt.int(d.so_ban_ghi), fmt.int(d.so_ban_ghi_khong_co_gia_tri) + ' bản ghi thiếu giá trị');
      el('sys-extra').innerHTML = '<div><span><i data-lucide="circle-check"></i>Máy chủ API</span><b>Đang phản hồi</b></div><div><span><i data-lucide="database"></i>Nguồn dữ liệu</span><b>' + (ok ? 'PostgreSQL/PostGIS' : 'Tệp JSON') + '</b></div><div><span><i data-lucide="clock-3"></i>Thời gian hoạt động</span><b>' + esc(duration(d.thoi_gian_hoat_dong_giay)) + '</b></div><div><span><i data-lucide="grid-2x2"></i>Ô lưới dữ liệu</span><b>' + fmt.int(ct.o_luoi) + '</b></div>';
      App.icons();
      await loadDashboardCharts(d.giai_doan?.den);
    } catch (e) {
      if (!handleAuthError(e)) { el('connection-status').textContent = 'Không xác định được kết nối'; el('connection-status').classList.remove('is-connected'); el('sysinfo').textContent = 'Không tải được dữ liệu hệ thống: ' + e.message; el('sys-extra').textContent = 'Không xác định được trạng thái.'; }
    }
  }

  function kpi(icon, label, value, detail) {
    return '<div class="dashboard-kpi"><span class="kpi-icon"><i data-lucide="' + icon + '"></i></span><div><span>' + esc(label) + '</span><strong>' + esc(value) + '</strong><small>' + esc(detail) + '</small></div></div>';
  }

  async function loadDashboardCharts(year) {
    const select = el('dashboard-param');
    try {
      const list = await API.get('/thong-so');
      const selected = select.value;
      select.innerHTML = list.map(p => '<option value="' + esc(p.ma) + '">' + esc(p.ten) + '</option>').join('');
      if (list.some(p => p.ma === selected)) select.value = selected;
      if (!list.length || !year) throw new Error('Chưa có dữ liệu thống kê.');
      const parameter = list.find(p => p.ma === select.value);
      const [annual, district] = await Promise.all([
        API.get('/thong-ke/theo-nam', { thong_so: select.value }),
        API.get('/thong-ke/xep-hang', { thong_so: select.value, nam: year })
      ]);
      if (trendChart) trendChart.destroy();
      if (districtChart) districtChart.destroy();
      const common = { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { display: false }, tooltip: { backgroundColor: '#124e3b', padding: 12, cornerRadius: 8, displayColors: false, callbacks: { label: context => fmt.num(context.parsed[context.chart.options.indexAxis === 'y' ? 'x' : 'y']) + ' ' + (parameter.don_vi || '') } } } };
      trendChart = new Chart(el('dashboard-trend'), { type: 'line', data: { labels: annual.map(x => x.nam), datasets: [{ label: parameter.ten, data: annual.map(x => x.tb), borderColor: '#20a45c', backgroundColor: '#d9f3e1', fill: true, tension: .3, pointRadius: 3, spanGaps: false }] }, options: { ...common, scales: { y: { title: { display: true, text: parameter.don_vi || '' }, beginAtZero: true }, x: { grid: { display: false } } } } });
      const top = district.slice(0, 6);
      districtChart = new Chart(el('dashboard-district'), { type: 'bar', data: { labels: top.map(x => x.ten), datasets: [{ label: parameter.ten, data: top.map(x => x.gia_tri), backgroundColor: '#43b878', borderRadius: 4 }] }, options: { ...common, indexAxis: 'y', scales: { x: { beginAtZero: true, title: { display: true, text: parameter.don_vi || '' } }, y: { grid: { display: false } } } } });
      el('trend-note').textContent = 'Giá trị trung bình theo năm · ' + (parameter.don_vi || '');
      el('district-note').textContent = '6 khu vực có giá trị cao nhất · ' + year + ' · ' + parameter.ten;
    } catch (e) { el('trend-note').textContent = 'Không tải được biểu đồ: ' + e.message; el('district-note').textContent = 'Không có dữ liệu để hiển thị.'; }
  }

  function showAdminSection(hash) {
    const names = { 'admin-system': ['Tổng quan', 'Tổng quan hệ thống'], 'admin-records': ['Dữ liệu thống kê', 'Dữ liệu thống kê'], 'admin-params': ['Thông số', 'Thông số ô nhiễm'], 'admin-layers': ['Lớp dữ liệu', 'Lớp dữ liệu GIS'], 'admin-import': ['Nhập dữ liệu', 'Nhập dữ liệu CSV'] };
    const id = String(hash || '').replace(/^#/, '');
    const active = names[id] ? id : 'admin-system';
    const system = el('admin-system');
    system.hidden = active !== 'admin-system' && active !== 'admin-records';
    for (const other of ['admin-layers', 'admin-params', 'admin-import']) el(other).hidden = active !== other;
    for (const element of system.querySelectorAll('.dashboard-kpis, .dashboard-grid')) element.hidden = active !== 'admin-system';
    el('admin-records').hidden = false;
    el('admin-current').textContent = names[active][0];
    document.querySelectorAll('.admin-nav a[href^="#"]').forEach(a => { const selected = a.getAttribute('href') === '#' + active; a.classList.toggle('is-active', selected); if (selected) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    if (active === 'admin-system') { trendChart?.resize(); districtChart?.resize(); }
  }

  function dateText(s) {
    if (!s) return '–';
    const d = String(s).slice(0, 10).split('-');
    return d.length === 3 ? d[2] + '/' + d[1] + '/' + d[0] : esc(s);
  }

  function paramName(ma) {
    if (ma === null || ma === undefined || ma === '') return 'Ranh giới';
    const p = params.find((x) => x.ma === ma);
    return p ? p.ten : (ma || '–');
  }

  async function loadLayers() {
    const tbody = el('layer-table').querySelector('tbody');
    try {
      layers = await API.get('/lop-du-lieu');
      tbody.innerHTML = layers.map((r) => {
        const st = String(r.trang_thai || '').toLowerCase();
        const cls = /đã|hoàn/.test(st) ? 'tag--ok' : /thử|đang/.test(st) ? 'tag--warn' : '';
        return '<tr><td><b style="font-weight:600">' + esc(r.ten) + '</b></td><td>' + esc(paramName(r.thong_so)) + '</td><td>' + esc(r.ve_tinh) + '</td>' +
          '<td class="code">' + esc(r.san_pham_gee) + '</td><td class="mono small" style="white-space:nowrap">' + dateText(r.tu_ngay) + ' – ' + dateText(r.den_ngay) + '</td>' +
          '<td class="num">' + fmt.int(r.so_anh) + '</td><td>' + (st.trim() === 'dữ liệu mô phỏng' ? '–' : '<span class="tag ' + cls + '">' + esc(r.trang_thai || '–') + '</span>') + '</td>' +
          '<td style="text-align:right;white-space:nowrap"><button class="btn btn--ghost btn--sm btn--icon" data-edit="' + r.id + '" aria-label="Sửa ' + esc(r.ten) + '" title="Sửa"><i data-lucide="pencil"></i></button> ' +
          '<button class="btn btn--ghost btn--sm btn--icon" data-del="' + r.id + '" aria-label="Xóa ' + esc(r.ten) + '" title="Xóa"><i data-lucide="trash-2"></i></button></td></tr>';
      }).join('') || '<tr><td colspan="8" class="muted">Chưa có lớp dữ liệu. Bấm "Thêm lớp" để tạo.</td></tr>';
      App.icons();
      filterLayers();
    } catch (e) {
      tbody.innerHTML = '<tr><td colspan="8" class="muted">' + esc(e.message) + '</td></tr>';
    }
  }

  function openDrawer(row) {
    editingId = row ? row.id : null;
    el('drawer-title').textContent = row ? 'Sửa lớp dữ liệu' : 'Thêm lớp dữ liệu';
    el('layer-save').textContent = row ? 'Lưu thay đổi' : 'Thêm lớp';
    el('layer-err').textContent = '';
    const f = el('layer-form');
    f.reset();
    if (row) {
      ['ten', 'thong_so', 've_tinh', 'san_pham_gee', 'do_phan_giai', 'so_anh', 'trang_thai', 'mo_ta'].forEach((k) => { if (f.elements[k] && row[k] !== undefined && row[k] !== null) f.elements[k].value = row[k]; });
      f.elements.tu_ngay.value = row.tu_ngay ? String(row.tu_ngay).slice(0, 10) : '';
      f.elements.den_ngay.value = row.den_ngay ? String(row.den_ngay).slice(0, 10) : '';
    }
    el('drawer').classList.add('is-open');
    el('drawer').setAttribute('aria-hidden', 'false');
    setTimeout(() => f.elements.ten.focus(), 120);
  }

  function filterLayers() {
    const normalize = value => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
    const query = normalize(el('layer-search').value.trim());
    const rows = [...el('layer-table').querySelectorAll('tbody tr')];
    let count = 0;
    rows.forEach(row => {
      if (!row.querySelector('[data-edit]')) return;
      const match = normalize(row.textContent).includes(query);
      row.hidden = !match;
      if (match) count++;
    });
    el('layer-count').textContent = count + ' / ' + layers.length + ' lớp' + (query && count === 0 ? ' · Không có kết quả phù hợp' : '');
  }

  function closeDrawer() {
    el('drawer').classList.remove('is-open');
    el('drawer').setAttribute('aria-hidden', 'true');
  }

  async function saveLayer(e) {
    e.preventDefault();
    const f = el('layer-form');
    const body = {};
    ['ten', 'thong_so', 've_tinh', 'san_pham_gee', 'do_phan_giai', 'tu_ngay', 'den_ngay', 'trang_thai', 'mo_ta'].forEach((k) => { body[k] = f.elements[k].value.trim(); });
    if (body.thong_so === '') body.thong_so = null;
    body.so_anh = f.elements.so_anh.value === '' ? null : Number(f.elements.so_anh.value);
    if (!body.ten) { el('layer-err').textContent = 'Nhập tên lớp dữ liệu.'; f.elements.ten.focus(); return; }
    if (body.tu_ngay && body.den_ngay && body.tu_ngay > body.den_ngay) { el('layer-err').textContent = 'Ngày bắt đầu phải trước ngày kết thúc.'; return; }
    el('layer-save').disabled = true;
    try {
      if (editingId) await API.put('/lop-du-lieu/' + editingId, body);
      else await API.post('/lop-du-lieu', body);
      closeDrawer();
      App.toast(editingId ? 'Đã lưu thay đổi lớp "' + body.ten + '".' : 'Đã thêm lớp "' + body.ten + '".');
      loadLayers();
      loadSystem();
    } catch (err) {
      if (!handleAuthError(err)) el('layer-err').textContent = err.message;
    } finally {
      el('layer-save').disabled = false;
    }
  }

  async function deleteLayer(id) {
    const row = layers.find((r) => String(r.id) === String(id));
    const ok = await App.confirmDialog({ title: 'Xóa lớp dữ liệu?', message: 'Lớp "' + (row ? row.ten : id) + '" sẽ bị xóa khỏi danh mục. Thao tác này không hoàn tác được.', okText: 'Xóa lớp', danger: true });
    if (!ok) return;
    try {
      await API.del('/lop-du-lieu/' + id);
      App.toast('Đã xóa lớp "' + (row ? row.ten : id) + '".');
      loadLayers();
      loadSystem();
      loadRecords();
    } catch (e) {
      if (!handleAuthError(e)) App.toast(e.message, 'error');
    }
  }

  function setFile(f) {
    file = f || null;
    el('drop-text').innerHTML = file ? '<b>' + esc(file.name) + '</b> · ' + fmt.num(file.size / 1024, 1) + ' KB' : 'Kéo thả tệp CSV vào đây hoặc bấm để chọn';
    el('upload-btn').disabled = !file;
    el('clear-file').disabled = !file;
  }

  async function upload() {
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    el('upload-btn').disabled = true;
    el('upload-result').innerHTML = '<div class="loading-line"></div>';
    try {
      const r = await API.upload('/nhap-du-lieu', fd);
      el('upload-result').innerHTML = '<div class="note note--info"><strong>Đã nhập ' + esc(r.ten_tep || file.name) + '.</strong><br>' +
        '<span class="mono">' + fmt.int(r.so_dong) + '</span> dòng đọc được · <span class="mono">' + fmt.int(r.them_moi) + '</span> thêm mới · <span class="mono">' + fmt.int(r.cap_nhat) + '</span> cập nhật.</div>';
      setFile(null);
      el('csv-file').value = '';
      loadSystem();
    } catch (e) {
      if (!handleAuthError(e)) el('upload-result').innerHTML = '<div class="note"><strong>Chưa nhập được.</strong> ' + esc(e.message) + '</div>';
      el('upload-btn').disabled = !file;
    }
  }

  function bind() {
    const bottom = document.createElement('div');
    bottom.className = 'dashboard-bottom';
    el('admin-system').appendChild(bottom);
    bottom.append(el('admin-records'), document.querySelector('.quick-actions'));
    window.addEventListener('hashchange', () => showAdminSection(location.hash));
    el('admin-nav-toggle').addEventListener('click', () => { const collapsed = el('view-admin').classList.toggle('nav-collapsed'); el('admin-nav-toggle').setAttribute('aria-expanded', String(!collapsed)); el('admin-nav-toggle').setAttribute('aria-label', collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'); });
    el('dashboard-param').addEventListener('change', () => loadDashboardCharts(dashboardYear));
    el('record-search').addEventListener('change', () => { const q = el('record-search').value.trim().toLocaleLowerCase('vi'); const matches = districts.filter(d => d.ten.toLocaleLowerCase('vi').includes(q)); if (!q) el('record-quan').value = ''; else if (matches.length === 1) el('record-quan').value = matches[0].ma; else { App.toast(matches.length ? 'Hãy chọn một khu vực cụ thể.' : 'Không tìm thấy khu vực.', 'error'); return; } recordPage = 1; loadRecords(); });
    el('record-reset').addEventListener('click', () => { el('record-search').value = ''; ['record-quan','record-param','record-year','record-month'].forEach(id => { el(id).value = ''; }); recordPage = 1; loadRecords(); });
    el('record-select-page').addEventListener('change', e => { selectedRecords = new Set(e.target.checked ? records.map((_, i) => i) : []); el('record-table').querySelectorAll('[data-record-select]').forEach(c => { c.checked = e.target.checked; }); updateRecordSelection(); });
    el('record-table').addEventListener('change', e => { if (!e.target.matches('[data-record-select]')) return; const i = Number(e.target.dataset.recordSelect); if (e.target.checked) selectedRecords.add(i); else selectedRecords.delete(i); updateRecordSelection(); });
    el('record-bulk-delete').addEventListener('click', async () => {
      const chosen = [...selectedRecords].map(i => records[i]).filter(Boolean);
      if (!chosen.length) return;
      const ok = await App.confirmDialog({ title: 'Xóa các bản ghi đã chọn?', message: 'Bạn sắp xóa ' + chosen.length + ' bản ghi trên trang này. Thao tác không thể hoàn tác.', okText: 'Xóa ' + chosen.length + ' bản ghi', danger: true });
      if (!ok) return;
      el('record-bulk-delete').disabled = true;
      try { const result = await API.post('/quan-tri/thong-ke/xoa-nhieu', { ban_ghi: chosen }); App.toast('Đã xóa ' + result.da_xoa + ' bản ghi.'); await loadRecords(); loadSystem(); }
      catch (err) { if (!handleAuthError(err)) App.toast(err.message, 'error'); updateRecordSelection(); }
    });
    ['record-quan','record-param','record-year','record-month'].forEach(id => el(id).addEventListener('change', () => { recordPage = 1; loadRecords(); }));
    el('record-prev').addEventListener('click', () => { if (recordPage > 1) { recordPage--; loadRecords(); } });
    el('record-next').addEventListener('click', () => { if (recordPage * 25 < recordTotal) { recordPage++; loadRecords(); } });
    const goToRecordPage = () => {
      const pages = Math.max(1, Math.ceil(recordTotal / 25));
      const page = Number(el('record-page-input').value);
      if (!Number.isInteger(page) || page < 1 || page > pages) { el('record-page-input').value = recordPage; App.toast('Nhập số trang từ 1 đến ' + pages + '.', 'error'); return; }
      if (page !== recordPage) { recordPage = page; loadRecords(); }
    };
    el('record-go').addEventListener('click', goToRecordPage);
    el('record-page-input').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); goToRecordPage(); } });
    el('record-add').addEventListener('click', () => openRecord(null));
    el('record-close').addEventListener('click', () => el('record-dialog').close());
    el('record-cancel').addEventListener('click', () => el('record-dialog').close());
    el('record-table').addEventListener('click', async e => {
      const edit = e.target.closest('[data-record-edit]'), del = e.target.closest('[data-record-delete]');
      if (edit) return openRecord(records[Number(edit.dataset.recordEdit)]);
      if (!del) return;
      const row = records[Number(del.dataset.recordDelete)];
      if (!row) return;
      const ok = await App.confirmDialog({ title: 'Xóa bản ghi?', message: 'Xóa ' + paramName(row.thong_so) + ' · ' + row.ma_quan + ' · tháng ' + row.thang + '/' + row.nam + '?', okText: 'Xóa bản ghi', danger: true });
      if (!ok) return;
      try { await API.post('/quan-tri/thong-ke/xoa', row); App.toast('Đã xóa bản ghi.'); loadRecords(); loadSystem(); }
      catch (err) { if (!handleAuthError(err)) App.toast(err.message, 'error'); }
    });
    el('record-form').addEventListener('submit', async e => {
      e.preventDefault(); const form = el('record-form'), body = {};
      for (const k of ['ma_quan','thong_so','nam','thang','tb','min','max','so_ngay_hop_le','ty_le_bao_phu']) body[k] = form.elements[k].value;
      el('record-error').textContent = ''; el('record-save').disabled = true;
      try { await API.post('/quan-tri/thong-ke/' + (recordEditing ? 'sua' : 'them'), body); el('record-dialog').close(); App.toast('Đã lưu bản ghi.'); loadRecords(); loadSystem(); }
      catch (err) { if (!handleAuthError(err)) el('record-error').textContent = err.message; }
      finally { el('record-save').disabled = false; }
    });
    el('param-table').addEventListener('click', e => {
      const button = e.target.closest('[data-param]');
      if (!button) return;
      editingParam = params.find(p => p.ma === button.dataset.param);
      if (!editingParam) return;
      const form = el('param-form');
      ['ten', 'don_vi', 'nguon', 've_tinh', 'do_phan_giai', 'mo_ta', 'cong_thuc'].forEach(k => { form.elements[k].value = editingParam[k] || ''; });
      el('param-code').textContent = editingParam.ma.toUpperCase();
      el('param-err').textContent = '';
      el('param-dialog').showModal();
    });
    el('param-close').addEventListener('click', () => el('param-dialog').close());
    el('param-cancel').addEventListener('click', () => el('param-dialog').close());
    el('param-form').addEventListener('submit', async e => {
      e.preventDefault();
      if (!editingParam) return;
      const form = el('param-form'), body = {};
      ['ten', 'don_vi', 'nguon', 've_tinh', 'do_phan_giai', 'mo_ta', 'cong_thuc'].forEach(k => { body[k] = form.elements[k].value.trim(); });
      el('param-save').disabled = true;
      el('param-err').textContent = '';
      try {
        await API.put('/quan-tri/thong-so/' + encodeURIComponent(editingParam.ma), body);
        el('param-dialog').close();
        App.toast('Đã cập nhật thông số ' + body.ten + '.');
        await loadParams();
      } catch (err) { if (!handleAuthError(err)) el('param-err').textContent = err.message; }
      finally { el('param-save').disabled = false; }
    });
    el('layer-search').addEventListener('input', filterLayers);
    el('toggle-password').addEventListener('click', () => {
      const visible = el('p').type === 'password';
      el('p').type = visible ? 'text' : 'password';
      el('toggle-password').setAttribute('aria-label', visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu');
      el('toggle-password').setAttribute('aria-pressed', String(visible));
      el('toggle-password').innerHTML = '<i data-lucide="' + (visible ? 'eye-off' : 'eye') + '"></i>';
      App.icons();
    });
    el('login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const u = el('u').value.trim();
      const p = el('p').value;
      if (!u || !p) { el('login-err').textContent = 'Nhập tên đăng nhập và mật khẩu.'; return; }
      el('login-btn').disabled = true;
      el('login-err').textContent = '';
      try {
        const r = await API.post('/auth/dang-nhap', { ten_dang_nhap: u, mat_khau: p }, false);
        API.token.set(r.token, r.ho_ten);
        el('p').value = '';
        el('p').type = 'password';
        el('toggle-password').setAttribute('aria-label', 'Hiện mật khẩu');
        el('toggle-password').setAttribute('aria-pressed', 'false');
        el('toggle-password').innerHTML = '<i data-lucide="eye"></i>';
        App.icons();
        showAdmin();
      } catch (err) {
        el('login-err').textContent = err.status === 401 ? 'Tên đăng nhập hoặc mật khẩu không đúng.' : err.message;
      } finally {
        el('login-btn').disabled = false;
      }
    });
    el('logout').addEventListener('click', () => { API.token.clear(); App.toast('Đã đăng xuất.'); showLogin(); });
    el('sys-reload').addEventListener('click', loadSystem);
    el('add-layer').addEventListener('click', () => openDrawer(null));
    el('drawer-close').addEventListener('click', closeDrawer);
    el('drawer-cancel').addEventListener('click', closeDrawer);
    el('layer-form').addEventListener('submit', saveLayer);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && el('drawer').classList.contains('is-open') && !document.querySelector('.dialog-backdrop')) closeDrawer(); });
    el('layer-table').addEventListener('click', (e) => {
      const ed = e.target.closest('[data-edit]');
      const dl = e.target.closest('[data-del]');
      if (ed) openDrawer(layers.find((r) => String(r.id) === ed.dataset.edit));
      if (dl) deleteLayer(dl.dataset.del);
    });
    const drop = el('drop');
    el('csv-file').addEventListener('change', (e) => setFile(e.target.files[0]));
    ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('is-over'); }));
    ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('is-over'); }));
    drop.addEventListener('drop', (e) => { const f = e.dataTransfer.files[0]; if (f) setFile(f); });
    el('clear-file').addEventListener('click', () => { setFile(null); el('csv-file').value = ''; });
    el('upload-btn').addEventListener('click', upload);
  }

  async function init() {
    bind();
    const authenticated = Boolean(API.token.get());
    if (!authenticated) showLogin();
    params = await App.loadParams();
    el('l-ts').innerHTML = '<option value="">Ranh giới</option>' + params.map((p) => '<option value="' + p.ma + '">' + p.ten + '</option>').join('');
    if (authenticated && API.token.get()) showAdmin();
  }

  init();
})();
