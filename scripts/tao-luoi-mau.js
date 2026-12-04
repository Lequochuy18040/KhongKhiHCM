// Dữ liệu minh họa: mỗi ô nhận giá trị trung bình của quận tại tâm ô.
const fs = require('fs');
const path = require('path');
const { parse } = require('csv-parse/sync');
const { diemTrongHinh, khungBao, trongKhung } = require('../server/kho/hinh-hoc');
const dir = path.join(__dirname, '..', 'data');
const read = (name) => JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
const write = (name, value) => fs.writeFileSync(path.join(dir, name), JSON.stringify(value) + '\n');
const districts = read('ranh_gioi.geojson').features.map((f) => ({ ...f, bounds: khungBao(f.geometry) }));
const stats = read('thong_ke_thang.json');
const lookup = new Map(stats.map((d) => [`${d.ma_quan}|${d.thong_so}|${d.nam}-${String(d.thang).padStart(2, '0')}`, d.tb]));
const periods = [...new Set(stats.map((d) => `${d.nam}-${String(d.thang).padStart(2, '0')}`))].sort();
const parameters = [...new Set(stats.map((d) => d.thong_so))];
const cells = [];
const rows = parse(fs.readFileSync(path.join(dir, 'HCMC_o_luoi_5km_GAUL2015.csv')), { columns: true, skip_empty_lines: true, bom: true });
for (const row of rows) {
  const cx = Number(row.kinh_do_tam), cy = Number(row.vi_do_tam);
  const district = districts.find((d) => trongKhung(cx, cy, d.bounds) && diemTrongHinh(cx, cy, d.geometry));
  const x0 = Number(row.kinh_do_min), x1 = Number(row.kinh_do_max), y0 = Number(row.vi_do_min), y1 = Number(row.vi_do_max);
  if (![cx, cy, x0, x1, y0, y1].every(Number.isFinite) || x0 >= x1 || y0 >= y1) throw new Error(`Tọa độ không hợp lệ: ${row.ma_o}`);
  cells.push({ type: 'Feature', properties: { id: cells.length + 1, ma_o_gee: row.ma_o, ma_quan: district ? district.properties.ma : null }, geometry: { type: 'Polygon', coordinates: [[[x0,y0],[x1,y0],[x1,y1],[x0,y1],[x0,y0]]] } });
}
const monthly = {}, annual = {};
for (const p of parameters) {
  monthly[p] = {}; annual[p] = {};
  for (const period of periods) monthly[p][period] = cells.map((cell) => lookup.get(`${cell.properties.ma_quan}|${p}|${period}`) ?? null);
  for (const year of [...new Set(periods.map((period) => period.slice(0, 4)))]) {
    const yearPeriods = periods.filter((period) => period.startsWith(year + '-'));
    annual[p][year] = cells.map((_, i) => {
      const values = yearPeriods.map((period) => monthly[p][period][i]).filter((v) => typeof v === 'number');
      return values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length * 10000) / 10000 : null;
    });
  }
}
write('luoi.geojson', { type: 'FeatureCollection', features: cells });
write('luoi_gia_tri_thang.json', monthly);
write('luoi_gia_tri_nam.json', annual);
console.log(`Đã tạo ${cells.length} ô lưới mẫu, ${parameters.length} thông số, ${periods.length} tháng.`);
