const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const bcrypt = require('bcryptjs');

try {
  require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
} catch (e) {
  if (e.code !== 'MODULE_NOT_FOUND') throw e;
}

const THU_MUC_DU_LIEU = path.join(__dirname, '..', 'data');
const DATABASE_URL = process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/khong_khi_hcm';

function docJson(ten) {
  return JSON.parse(fs.readFileSync(path.join(THU_MUC_DU_LIEU, ten), 'utf8'));
}

function chiaLo(mang, kichThuoc) {
  const ds = [];
  for (let i = 0; i < mang.length; i += kichThuoc) ds.push(mang.slice(i, i + kichThuoc));
  return ds;
}

async function napRanhGioi(client) {
  const rg = docJson('ranh_gioi.geojson');
  for (const [thuTu, f] of rg.features.entries()) {
    await client.query(
      `INSERT INTO ranh_gioi (ma, ten, loai, thu_tu, geom)
       VALUES ($1, $2, $3, $4, ST_Multi(ST_CollectionExtract(ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON($5), 4326)), 3)))`,
      [f.properties.ma, f.properties.ten, f.properties.loai, thuTu, JSON.stringify(f.geometry)]
    );
  }
  await client.query('UPDATE ranh_gioi SET dien_tich_km2 = ROUND((ST_Area(geom::geography) / 1e6)::numeric, 2)');
  return rg.features.length;
}

async function napThongSo(client) {
  const ds = docJson('thong_so.json');
  let thuTu = 0;
  for (const t of ds) {
    await client.query(
      `INSERT INTO thong_so (ma, ten, don_vi, nguon, ve_tinh, do_phan_giai, loai, mo_ta, cong_thuc, qcvn, thang_mau, nguong_mau, thu_tu)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
      [
        t.ma,
        t.ten,
        t.don_vi,
        t.nguon,
        t.ve_tinh,
        t.do_phan_giai,
        t.loai,
        t.mo_ta,
        t.cong_thuc,
        t.qcvn ? JSON.stringify(t.qcvn) : null,
        JSON.stringify(t.thang_mau),
        JSON.stringify(t.nguong_mau),
        thuTu++
      ]
    );
  }
  return ds.length;
}

async function napRanhGioiThanhPho(client) {
  const tep = path.join(THU_MUC_DU_LIEU, 'ranh_gioi_thanh_pho.geojson');
  if (!fs.existsSync(tep)) return 0;
  const duLieu = docJson('ranh_gioi_thanh_pho.geojson');
  if (duLieu.type !== 'FeatureCollection' || duLieu.features.length !== 1) {
    throw new Error('Ranh giới thành phố phải là FeatureCollection có đúng một Feature');
  }
  const feature = duLieu.features[0];
  await client.query(
    `INSERT INTO ranh_gioi_thanh_pho (ma, ten, nguon, geom)
     VALUES ($1, $2, $3, ST_Multi(ST_CollectionExtract(ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON($4), 4326)), 3)))`,
    ['HCM', feature.properties.ten, feature.properties.nguon || null, JSON.stringify(feature.geometry)]
  );
  await client.query('UPDATE ranh_gioi_thanh_pho SET dien_tich_km2 = ROUND((ST_Area(geom::geography) / 1e6)::numeric, 2)');
  return duLieu.features.length;
}

async function napLopDuLieu(client) {
  const ds = docJson('lop_du_lieu.json');
  for (const l of ds) {
    await client.query(
      `INSERT INTO lop_du_lieu (id, ten, thong_so, ve_tinh, san_pham_gee, do_phan_giai, tu_ngay, den_ngay, so_anh, trang_thai, mo_ta)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [l.id, l.ten, l.thong_so, l.ve_tinh, l.san_pham_gee, l.do_phan_giai, l.tu_ngay, l.den_ngay, l.so_anh, l.trang_thai, l.mo_ta]
    );
  }
  await client.query(`SELECT setval(pg_get_serial_sequence('lop_du_lieu', 'id'), COALESCE((SELECT MAX(id) FROM lop_du_lieu), 1))`);
  return ds.length;
}

async function napThongKeThang(client) {
  const ds = docJson('thong_ke_thang.json');
  for (const lo of chiaLo(ds, 2000)) {
    await client.query(
      `INSERT INTO thong_ke_thang (ma_quan, thong_so, nam, thang, tb, min, max, so_ngay_hop_le, ty_le_bao_phu)
       SELECT * FROM UNNEST($1::varchar[], $2::varchar[], $3::smallint[], $4::smallint[], $5::float8[], $6::float8[], $7::float8[], $8::smallint[], $9::float8[])
       ON CONFLICT (ma_quan, thong_so, nam, thang) DO UPDATE SET
         tb = EXCLUDED.tb, min = EXCLUDED.min, max = EXCLUDED.max,
         so_ngay_hop_le = EXCLUDED.so_ngay_hop_le, ty_le_bao_phu = EXCLUDED.ty_le_bao_phu`,
      [
        lo.map((r) => r.ma_quan),
        lo.map((r) => r.thong_so),
        lo.map((r) => r.nam),
        lo.map((r) => r.thang),
        lo.map((r) => r.tb),
        lo.map((r) => r.min),
        lo.map((r) => r.max),
        lo.map((r) => r.so_ngay_hop_le),
        lo.map((r) => r.ty_le_bao_phu)
      ]
    );
  }
  return ds.length;
}

async function napLuoi(client) {
  const luoi = docJson('luoi.geojson');
  for (const lo of chiaLo(luoi.features, 500)) {
    await client.query(
      `INSERT INTO o_luoi (id, ma_quan, geom)
       SELECT id, ma_quan, ST_SetSRID(ST_GeomFromGeoJSON(g), 4326)
       FROM UNNEST($1::int[], $2::varchar[], $3::text[]) AS t(id, ma_quan, g)`,
      [lo.map((f) => f.properties.id), lo.map((f) => f.properties.ma_quan), lo.map((f) => JSON.stringify(f.geometry))]
    );
  }
  const giaTri = docJson('luoi_gia_tri_nam.json');
  const ids = luoi.features.map((f) => f.properties.id);
  const dong = [];
  for (const [thongSo, theoNam] of Object.entries(giaTri)) {
    for (const [nam, mang] of Object.entries(theoNam)) {
      mang.forEach((v, i) => dong.push([ids[i], thongSo, Number(nam), v]));
    }
  }
  for (const lo of chiaLo(dong, 5000)) {
    await client.query(
      `INSERT INTO gia_tri_luoi_nam (o_luoi_id, thong_so, nam, gia_tri)
       SELECT * FROM UNNEST($1::int[], $2::varchar[], $3::smallint[], $4::float8[])`,
      [lo.map((d) => d[0]), lo.map((d) => d[1]), lo.map((d) => d[2]), lo.map((d) => d[3])]
    );
  }
  const giaTriThang = docJson('luoi_gia_tri_thang.json');
  const dongThang = [];
  for (const [thongSo, theoKy] of Object.entries(giaTriThang)) {
    for (const [ky, mang] of Object.entries(theoKy)) {
      const [nam, thang] = ky.split('-').map(Number);
      mang.forEach((v, i) => dongThang.push([ids[i], thongSo, nam, thang, v]));
    }
  }
  for (const lo of chiaLo(dongThang, 5000)) {
    await client.query(
      `INSERT INTO gia_tri_luoi_thang (o_luoi_id, thong_so, nam, thang, gia_tri)
       SELECT * FROM UNNEST($1::int[], $2::varchar[], $3::smallint[], $4::smallint[], $5::float8[])`,
      [lo.map((d) => d[0]), lo.map((d) => d[1]), lo.map((d) => d[2]), lo.map((d) => d[3]), lo.map((d) => d[4])]
    );
  }
  return { so_o: luoi.features.length, so_gia_tri: dong.length, so_gia_tri_thang: dongThang.length };
}

async function taoQuanTri(client) {
  const bam = await bcrypt.hash('admin123', 10);
  await client.query(
    `INSERT INTO nguoi_dung (ten_dang_nhap, mat_khau, ho_ten, vai_tro)
     VALUES ($1, $2, $3, 'quan_tri')
     ON CONFLICT (ten_dang_nhap) DO UPDATE SET mat_khau = EXCLUDED.mat_khau`,
    ['admin', bam, 'Quản trị viên']
  );
}

async function chay() {
  const client = new Client({ connectionString: DATABASE_URL });
  await client.connect();
  try {
    const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
    await client.query(schema);
    await client.query('BEGIN');
    const soQuan = await napRanhGioi(client);
    const soThanhPho = await napRanhGioiThanhPho(client);
    const soThongSo = await napThongSo(client);
    const soLop = await napLopDuLieu(client);
    const soThongKe = await napThongKeThang(client);
    const luoi = await napLuoi(client);
    await taoQuanTri(client);
    await client.query('COMMIT');
    await client.query('ANALYZE');
    console.log('Đã nạp dữ liệu vào PostGIS:');
    console.log('  Ranh giới quận/huyện:', soQuan);
    console.log('  Ranh giới thành phố:', soThanhPho);
    console.log('  Thông số:', soThongSo);
    console.log('  Lớp dữ liệu:', soLop);
    console.log('  Thống kê tháng:', soThongKe);
    console.log('  Ô lưới:', luoi.so_o, '| Giá trị lưới năm:', luoi.so_gia_tri, '| Giá trị lưới tháng:', luoi.so_gia_tri_thang);
    console.log('  Tài khoản quản trị: admin / admin123');
  } catch (loi) {
    await client.query('ROLLBACK').catch(() => {});
    throw loi;
  } finally {
    await client.end();
  }
}

chay().catch((loi) => {
  const chiTiet = loi.message || loi.code || (loi.errors && loi.errors.map((e) => e.message).join('; ')) || String(loi);
  console.error('Nạp dữ liệu thất bại:', chiTiet);
  process.exit(1);
});
