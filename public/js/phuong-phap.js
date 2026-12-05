(function () {
  const esc = App.escapeHtml;

  function dateText(s) {
    if (!s) return '–';
    const d = String(s).slice(0, 10).split('-');
    return d.length === 3 ? d[2] + '/' + d[1] + '/' + d[0] : esc(s);
  }

  function statusTag(t) {
    const s = String(t || '').toLowerCase();
    const cls = /đã|hoàn|xong|sẵn/.test(s) ? 'tag--ok' : /thử|đang|chờ|mô phỏng/.test(s) ? 'tag--warn' : '';
    return '<span class="tag ' + cls + '">' + esc(t || '–') + '</span>';
  }

  async function loadSources() {
    const tbody = document.querySelector('#src-table tbody');
    try {
      const list = await API.get('/lop-du-lieu');
      document.getElementById('src-count').textContent = list.length + ' lớp';
      tbody.innerHTML = list.map((r) =>
        '<tr><td><b style="font-weight:600">' + esc(r.ten) + '</b>' + (r.mo_ta ? '<div class="small muted">' + esc(r.mo_ta) + '</div>' : '') + '</td>' +
        '<td>' + esc(r.ve_tinh || (r.thong_so ? 'Chưa khai báo' : 'Ranh giới')) + '</td><td class="code">' + esc(r.san_pham_gee || '–') + '</td><td>' + esc(r.do_phan_giai || '–') + '</td>' +
        '<td class="mono small" style="white-space:nowrap">' + dateText(r.tu_ngay) + ' – ' + dateText(r.den_ngay) + '</td>' +
        '<td class="num">' + (Number(r.so_anh) > 0 ? fmt.int(r.so_anh) : r.thong_so ? 'Chưa khai báo' : '–') + '</td><td>' + statusTag(r.trang_thai) + '</td></tr>'
      ).join('') || '<tr><td colspan="7" class="muted">Chưa có lớp dữ liệu.</td></tr>';
    } catch (e) {
      document.getElementById('src-count').textContent = 'Chưa tải được';
      tbody.innerHTML = '<tr><td colspan="7" class="muted">' + esc(e.message) + '</td></tr>';
    }
  }

  async function loadParams() {
    const params = await App.loadParams();
    document.querySelector('#param-table tbody').innerHTML = params.map((p) => {
      const sc = App.pmReferenceScale(p.ma) || App.paramScale(p);
      return '<tr><td style="white-space:nowrap"><span class="swatch" style="width:28px;height:8px;background:' + sc.gradient() + '"></span><b style="font-weight:600">' + esc(p.ten) + '</b></td>' +
        '<td class="mono small">' + esc(p.don_vi) + '</td><td>' + esc(p.nguon) + '</td>' +
        '<td>' + (p.loai === 'thu_nghiem' ? '<span class="tag tag--warn">thử nghiệm</span>' : '<span class="tag">' + App.loaiLabel(p.loai) + '</span>') + '</td>' +
        '<td class="small">' + esc(p.mo_ta || (p.loai === 'cot_khi' ? 'Mật độ cột khí, không phải nồng độ mặt đất' : '')) + '</td></tr>';
    }).join('');
    document.querySelector('#scale-table tbody').innerHTML = params.map(p => {
      const scale = App.pmReferenceScale(p.ma) || App.paramScale(p);
      const n = value => fmt.num(value, 2);
      const explanation = scale.threshold !== undefined
        ? 'Không vượt mốc: ≤ ' + fmt.num(scale.threshold, 0) + '; vượt mốc: > ' + fmt.num(scale.threshold, 0) + ' ' + p.don_vi + '. Chỉ dùng cho trung bình năm. Tháng được phân thành ba mức theo P33,33 và P66,67 từ trung bình tháng quận/huyện 2020–2025; không phải AQI hoặc đánh giá sức khỏe.'
        : scale.discrete
          ? 'Thấp: ≤ ' + n(scale.stops[1]) + '; trung bình: > ' + n(scale.stops[1]) + ' đến ' + n(scale.stops[2]) + '; cao: > ' + n(scale.stops[2]) + ' ' + p.don_vi + '.'
          : 'Dải màu liên tục từ giá trị thấp đến cao, theo cấu hình hiện tại.';
      return '<tr><td><b>' + esc(p.ten) + '</b></td><td>' + App.legendHTML(scale, p.ten, p.don_vi) + (scale.threshold !== undefined ? '<div class="small">Phân vị trung bình tháng 2020–2025</div>' + App.legendHTML(App.paramScale(p), p.ten, p.don_vi) : '') + '</td><td>' + esc(explanation) + '</td></tr>';
    }).join('');
  }

  async function loadScope() {
    try {
      const [geo, annual] = await Promise.all([API.get('/ranh-gioi'), API.get('/thong-ke/theo-nam', { thong_so: 'pm25' })]);
      const years = annual.map(row => Number(row.nam)).sort((a, b) => a - b);
      const period = years.length ? years[0] + '–' + years[years.length - 1] : 'chưa có thống kê PM2.5';
      document.getElementById('data-scope').textContent = geo.features.length + ' quận/huyện · GAUL 2015 · ' + period;
    } catch (e) {
      document.getElementById('data-scope').textContent = 'Chưa tải được phạm vi dữ liệu. Vui lòng tải lại trang.';
    }
  }

  loadSources();
  loadParams().catch(e => {
    document.querySelector('#param-table tbody').innerHTML = '<tr><td colspan="5">' + esc(e.message) + '</td></tr>';
    document.querySelector('#scale-table tbody').innerHTML = '<tr><td colspan="3">Chưa tải được thang màu.</td></tr>';
  });
  loadScope();
})();
