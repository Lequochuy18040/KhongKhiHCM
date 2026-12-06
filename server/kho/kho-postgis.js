const { Pool, types } = require('pg');
const { loi404 } = require('../loi');
const { MA_THONG_SO, TRUONG_LOP_DU_LIEU, COT_THONG_KE } = require('../hang-so');
const { lamTron } = require('../tien-ich');

types.setTypeParser(20, (v) => (v === null ? null : parseInt(v, 10)));
types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)));
types.setTypeParser(1082, (v) => v);

const COT_LOP = `id, ten, thong_so, ve_tinh, san_pham_gee, do_phan_giai, to_char(tu_ngay, 'YYYY-MM-DD') AS tu_ngay,
  to_char(den_ngay, 'YYYY-MM-DD') AS den_ngay, so_anh, trang_thai, mo_ta`;

const SQL_GIA_TRI_QUAN = `
  SELECT r.ma, r.ten, r.loai,
         AVG(t.tb)::float8 AS gia_tri,
         CASE WHEN COUNT(t.ma_quan) = 0 THEN NULL ELSE COALESCE(SUM(t.so_ngay_hop_le), 0)::int END AS so_ngay_hop_le,
         AVG(t.ty_le_bao_phu)::float8 AS ty_le_bao_phu
  FROM ranh_gioi r
  LEFT JOIN thong_ke_thang t
    ON t.ma_quan = r.ma AND t.thong_so = $1 AND t.nam = $2 AND ($3::int IS NULL OR t.thang = $3::int)
  GROUP BY r.ma, r.ten, r.loai, r.thu_tu
`;

function locTruongLop(d) {
  const ketQua = {};
  for (const truong of TRUONG_LOP_DU_LIEU) if (d[truong] !== undefined) ketQua[truong] = d[truong];
  return ketQua;
}

function thuTuThongSo(a, b) {
  return MA_THONG_SO.indexOf(a.ma) - MA_THONG_SO.indexOf(b.ma);
}

function taoKhoPostgis(urlKetNoi) {
  const pool = new Pool({ connectionString: urlKetNoi, connectionTimeoutMillis: 2000, max: 10 });
  pool.on('error', (err) => console.error('[kho-postgis] Lỗi kết nối nền:', err.message));
  const boNho = new Map();

  const truyVan = (sql, thamSo = []) => pool.query(sql, thamSo);

  async function nhoDem(khoa, hamTao) {
    if (!boNho.has(khoa)) boNho.set(khoa, await hamTao());
    return boNho.get(khoa);
  }

  return {
    cheDo: 'postgis',

    async giaoVungDem(lon, lat, radius) {
      const { rows } = await truyVan(`WITH b AS (SELECT ST_Buffer(ST_Transform(ST_SetSRID(ST_MakePoint($1,$2),4326),32648),$3,32) g), intersections AS (SELECT r.ma,r.ten, ST_Intersection(ST_Transform(ST_MakeValid(r.geom),32648),b.g) g FROM ranh_gioi r CROSS JOIN b WHERE ST_Intersects(ST_Transform(ST_MakeValid(r.geom),32648),b.g)) SELECT ma,ten,ST_Area(g)::float8 area,ST_AsGeoJSON(ST_Transform(g,4326))::json geometry FROM intersections WHERE ST_Area(g)>0`, [lon,lat,radius]);
      const grid = await truyVan(`WITH b AS (SELECT ST_Buffer(ST_Transform(ST_SetSRID(ST_MakePoint($1,$2),4326),32648),$3,32) g) SELECT count(*)::int n FROM o_luoi o CROSS JOIN b WHERE ST_Intersects(ST_Transform(ST_MakeValid(o.geom),32648),b.g) AND ST_Area(ST_Intersection(ST_Transform(ST_MakeValid(o.geom),32648),b.g))>0`,[lon,lat,radius]);
      return { areas:rows, cells:grid.rows[0].n };
    },

    async khoiTao() {
      await truyVan('SELECT 1 FROM thong_ke_thang LIMIT 1');
      await truyVan('SELECT PostGIS_Version()');
    },

    async dong() {
      await pool.end();
    },

    async timNguoiDung(tenDangNhap) {
      const { rows } = await truyVan('SELECT id, ten_dang_nhap, mat_khau, ho_ten, vai_tro FROM nguoi_dung WHERE ten_dang_nhap = $1', [tenDangNhap]);
      return rows[0] || null;
    },

    async danhSachQuan() {
      return nhoDem('quan', async () => (await truyVan('SELECT ma, ten, loai FROM ranh_gioi ORDER BY thu_tu, ma')).rows);
    },

    async timTuVanTheoKy(thongSo, maQuan, nam, thang) {
      const {rows}=await truyVan('SELECT cau_hoi,cau_tra_loi,nguon FROM public.tu_van WHERE thong_so=$1 AND ma_quan=$2 AND nam=$3 AND thang IS NOT DISTINCT FROM $4 ORDER BY id LIMIT 1',[thongSo,maQuan,nam,thang]);
      return rows[0] || null;
    },

    async goiYTuVan() {
      const { rows } = await truyVan('SELECT cau_hoi FROM public.tu_van WHERE thang IS NULL ORDER BY id LIMIT 3');
      return rows.map(row => row.cau_hoi);
    },

    async layThongSo() {
      const { rows } = await truyVan('SELECT * FROM thong_so');
      return rows.sort(thuTuThongSo).map(({ thu_tu, ...con }) => con);
    },

    async suaThongSo(ma, data) {
      const fields = ['ten', 'don_vi', 'nguon', 've_tinh', 'do_phan_giai', 'mo_ta', 'cong_thuc'];
      const { rows } = await truyVan(`UPDATE thong_so SET ${fields.map((f, i) => `${f} = $${i + 2}`).join(', ')} WHERE ma = $1 RETURNING *`, [ma, ...fields.map(f => data[f])]);
      if (!rows.length) throw loi404('Không tìm thấy thông số');
      const { thu_tu, ...result } = rows[0];
      return result;
    },

    async layRanhGioi() {
      return nhoDem('ranhGioi', async () => {
        const { rows } = await truyVan(`
          SELECT json_build_object(
            'type', 'FeatureCollection',
            'features', COALESCE(json_agg(json_build_object(
              'type', 'Feature',
              'properties', json_build_object('ma', ma, 'ten', ten, 'loai', loai),
              'geometry', ST_AsGeoJSON(geom)::json
            ) ORDER BY thu_tu, ma), '[]'::json)
          )::text AS fc
          FROM ranh_gioi`);
        return rows[0].fc;
      });
    },

    async layLopDuLieu() {
      return (await truyVan(`SELECT ${COT_LOP} FROM lop_du_lieu ORDER BY id`)).rows;
    },

    async themLop(duLieu) {
      const truong = locTruongLop(duLieu);
      const cot = Object.keys(truong);
      const { rows } = await truyVan(
        `INSERT INTO lop_du_lieu (${cot.join(', ')}) VALUES (${cot.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING ${COT_LOP}`,
        cot.map((c) => truong[c]),
      );
      return rows[0];
    },

    async suaLop(id, duLieu) {
      const truong = locTruongLop(duLieu);
      const cot = Object.keys(truong);
      if (!cot.length) {
        const { rows } = await truyVan(`SELECT ${COT_LOP} FROM lop_du_lieu WHERE id = $1`, [id]);
        if (!rows[0]) throw loi404(`Không tìm thấy lớp dữ liệu có mã ${id}`);
        return rows[0];
      }
      const { rows } = await truyVan(
        `UPDATE lop_du_lieu SET ${cot.map((c, i) => `${c} = $${i + 2}`).join(', ')} WHERE id = $1 RETURNING ${COT_LOP}`,
        [id, ...cot.map((c) => truong[c])],
      );
      if (!rows[0]) throw loi404(`Không tìm thấy lớp dữ liệu có mã ${id}`);
      return rows[0];
    },

    async xoaLop(id) {
      const { rowCount } = await truyVan('DELETE FROM lop_du_lieu WHERE id = $1', [id]);
      if (!rowCount) throw loi404(`Không tìm thấy lớp dữ liệu có mã ${id}`);
      return { id };
    },

    async giaTriQuan(thongSo, nam, thang) {
      const { rows } = await truyVan(`${SQL_GIA_TRI_QUAN} ORDER BY r.thu_tu, r.ma`, [thongSo, nam, thang]);
      return rows.map((r) => ({
        ma: r.ma,
        ten: r.ten,
        loai: r.loai,
        gia_tri: lamTron(r.gia_tri),
        so_ngay_hop_le: r.so_ngay_hop_le,
        ty_le_bao_phu: lamTron(r.ty_le_bao_phu, 1),
      }));
    },

    async banDoKhuVuc(thongSo, nam, thang) {
      const { rows } = await truyVan(
        `WITH g AS (${SQL_GIA_TRI_QUAN})
         SELECT json_build_object(
           'type', 'FeatureCollection',
           'features', COALESCE(json_agg(json_build_object(
             'type', 'Feature',
             'properties', json_build_object(
               'ma', r.ma, 'ten', r.ten, 'loai', r.loai,
               'gia_tri', ROUND(g.gia_tri::numeric, 3),
               'so_ngay_hop_le', g.so_ngay_hop_le,
               'ty_le_bao_phu', ROUND(g.ty_le_bao_phu::numeric, 1)
             ),
             'geometry', ST_AsGeoJSON(r.geom)::json
           ) ORDER BY r.thu_tu, r.ma), '[]'::json)
         )::text AS fc
         FROM ranh_gioi r JOIN g ON g.ma = r.ma`,
        [thongSo, nam, thang],
      );
      return rows[0].fc;
    },

    async banDoLuoi(thongSo, nam, thang) {
      const bangGiaTri = thang
        ? 'LEFT JOIN gia_tri_luoi_thang v ON v.o_luoi_id = o.id AND v.thong_so = $1 AND v.nam = $2 AND v.thang = $3'
        : 'LEFT JOIN gia_tri_luoi_nam v ON v.o_luoi_id = o.id AND v.thong_so = $1 AND v.nam = $2';
      return nhoDem(`luoi|${thongSo}|${nam}|${thang || 0}`, async () => {
        const { rows } = await truyVan(
          `SELECT json_build_object(
             'type', 'FeatureCollection',
             'features', COALESCE(json_agg(json_build_object(
               'type', 'Feature',
               'properties', json_build_object('id', o.id, 'ma_quan', o.ma_quan, 'gia_tri', ROUND(v.gia_tri::numeric, 3)),
               'geometry', ST_AsGeoJSON(o.geom)::json
             ) ORDER BY o.id), '[]'::json)
           )::text AS fc
           FROM o_luoi o
           ${bangGiaTri}`,
          thang ? [thongSo, nam, thang] : [thongSo, nam],
        );
        return rows[0].fc;
      });
    },

    async chuoiThoiGian(thongSo, maQuan, tu, den) {
      const tuKhoa = tu ? tu.khoa : 0;
      const denKhoa = den ? den.khoa : 999999;
      const { rows } = maQuan
        ? await truyVan(
            `SELECT nam, thang, tb::float8 AS tb, "min"::float8 AS "min", "max"::float8 AS "max",
                    so_ngay_hop_le::float8 AS so_ngay_hop_le, ty_le_bao_phu::float8 AS ty_le_bao_phu
             FROM thong_ke_thang
             WHERE thong_so = $1 AND ma_quan = $2 AND nam * 100 + thang BETWEEN $3 AND $4
             ORDER BY nam, thang`,
            [thongSo, maQuan, tuKhoa, denKhoa],
          )
        : await truyVan(
            `SELECT nam, thang, AVG(tb)::float8 AS tb, MIN("min")::float8 AS "min", MAX("max")::float8 AS "max",
                    AVG(so_ngay_hop_le)::float8 AS so_ngay_hop_le, AVG(ty_le_bao_phu)::float8 AS ty_le_bao_phu
             FROM thong_ke_thang
             WHERE thong_so = $1 AND nam * 100 + thang BETWEEN $2 AND $3
             GROUP BY nam, thang
             ORDER BY nam, thang`,
            [thongSo, tuKhoa, denKhoa],
          );
      return rows.map((d) => ({
        nam: d.nam,
        thang: d.thang,
        tb: lamTron(d.tb),
        min: lamTron(d.min),
        max: lamTron(d.max),
        so_ngay_hop_le: lamTron(d.so_ngay_hop_le, 1),
        ty_le_bao_phu: lamTron(d.ty_le_bao_phu, 1),
      }));
    },

    async theoNam(thongSo, maQuan) {
      const { rows } = maQuan
        ? await truyVan(
            `SELECT nam, AVG(tb)::float8 AS tb, MIN("min")::float8 AS "min", MAX("max")::float8 AS "max",
                    COUNT(tb)::int AS so_thang_co_du_lieu
             FROM thong_ke_thang WHERE thong_so = $1 AND ma_quan = $2
             GROUP BY nam ORDER BY nam`,
            [thongSo, maQuan],
          )
        : await truyVan(
            `WITH q AS (
               SELECT nam, ma_quan, AVG(tb) AS tb FROM thong_ke_thang WHERE thong_so = $1 GROUP BY nam, ma_quan
             ), n AS (
               SELECT nam, MIN("min") AS mn, MAX("max") AS mx,
                      COUNT(DISTINCT thang) FILTER (WHERE tb IS NOT NULL) AS so_thang
               FROM thong_ke_thang WHERE thong_so = $1 GROUP BY nam
             )
             SELECT n.nam, (SELECT AVG(q.tb) FROM q WHERE q.nam = n.nam)::float8 AS tb,
                    n.mn::float8 AS "min", n.mx::float8 AS "max", n.so_thang::int AS so_thang_co_du_lieu
             FROM n ORDER BY n.nam`,
            [thongSo],
          );
      return rows.map((d) => ({
        nam: d.nam,
        tb: lamTron(d.tb),
        min: lamTron(d.min),
        max: lamTron(d.max),
        so_thang_co_du_lieu: d.so_thang_co_du_lieu,
      }));
    },

    async muaVu(thongSo, maQuan) {
      const { rows } = maQuan
        ? await truyVan(
            'SELECT thang, AVG(tb)::float8 AS tb FROM thong_ke_thang WHERE thong_so = $1 AND ma_quan = $2 GROUP BY thang',
            [thongSo, maQuan],
          )
        : await truyVan(
            `WITH m AS (SELECT nam, thang, AVG(tb) AS tb FROM thong_ke_thang WHERE thong_so = $1 GROUP BY nam, thang)
             SELECT thang, AVG(tb)::float8 AS tb FROM m GROUP BY thang`,
            [thongSo],
          );
      const theoThang = new Map(rows.map((r) => [r.thang, r.tb]));
      const ketQua = [];
      for (let t = 1; t <= 12; t++) ketQua.push({ thang: t, tb: lamTron(theoThang.has(t) ? theoThang.get(t) : null) });
      return ketQua;
    },

    async baoPhu(thongSo, nam) {
      const { rows } = await truyVan(
        `SELECT thang, AVG(so_ngay_hop_le)::float8 AS so_ngay, AVG(ty_le_bao_phu)::float8 AS ty_le
         FROM thong_ke_thang WHERE thong_so = $1 AND nam = $2 GROUP BY thang ORDER BY thang`,
        [thongSo, nam],
      );
      return rows.map((r) => ({ thang: r.thang, so_ngay_hop_le_tb: lamTron(r.so_ngay, 1), ty_le_bao_phu_tb: lamTron(r.ty_le, 1) }));
    },

    async timViTri(lng, lat) {
      const diem = 'ST_SetSRID(ST_MakePoint($1, $2), 4326)';
      const [quan, o] = await Promise.all([
        truyVan(`SELECT ma, ten, loai FROM ranh_gioi WHERE ST_Intersects(geom, ${diem}) ORDER BY thu_tu LIMIT 1`, [lng, lat]),
        truyVan(`SELECT id FROM o_luoi WHERE ST_Intersects(geom, ${diem}) ORDER BY id DESC LIMIT 1`, [lng, lat]),
      ]);
      return { quan: quan.rows[0] || null, o_luoi_id: o.rows[0] ? o.rows[0].id : null };
    },

    async giaTriOLuoi(idO, nam, thang = null) {
      const { rows } = thang
        ? await truyVan(
            'SELECT thong_so, gia_tri::float8 AS gia_tri FROM gia_tri_luoi_thang WHERE o_luoi_id = $1 AND nam = $2 AND thang = $3',
            [idO, nam, thang],
          )
        : await truyVan(
            'SELECT thong_so, gia_tri::float8 AS gia_tri FROM gia_tri_luoi_nam WHERE o_luoi_id = $1 AND nam = $2',
            [idO, nam],
          );
      const ketQua = {};
      for (const ma of MA_THONG_SO) {
        const dong = rows.find((r) => r.thong_so === ma);
        ketQua[ma] = lamTron(dong ? dong.gia_tri : null);
      }
      return ketQua;
    },

    async dongXuat(thongSo, nam, maQuan) {
      const { rows } = await truyVan(
        `SELECT t.ma_quan, t.thong_so, t.nam, t.thang, t.tb::float8 AS tb, t."min"::float8 AS "min", t."max"::float8 AS "max",
                t.so_ngay_hop_le, t.ty_le_bao_phu::float8 AS ty_le_bao_phu, COALESCE(r.ten, '') AS ten_quan
         FROM thong_ke_thang t LEFT JOIN ranh_gioi r ON r.ma = t.ma_quan
         WHERE t.thong_so = $1 AND ($2::int IS NULL OR t.nam = $2::int) AND ($3::text IS NULL OR t.ma_quan = $3::text)
         ORDER BY t.ma_quan, t.nam, t.thang`,
        [thongSo, nam, maQuan],
      );
      return rows;
    },

    async nhapThongKe(cacDong) {
      const ketNoi = await pool.connect();
      let themMoi = 0;
      let capNhat = 0;
      try {
        await ketNoi.query('BEGIN');
        for (const d of cacDong) {
          const giaTri = COT_THONG_KE.map((c) => d[c]);
          const capNhatKq = await ketNoi.query(
            `UPDATE thong_ke_thang SET tb = $5, "min" = $6, "max" = $7, so_ngay_hop_le = $8, ty_le_bao_phu = $9
             WHERE ma_quan = $1 AND thong_so = $2 AND nam = $3 AND thang = $4`,
            giaTri,
          );
          if (capNhatKq.rowCount) {
            capNhat++;
          } else {
            await ketNoi.query(
              `INSERT INTO thong_ke_thang (ma_quan, thong_so, nam, thang, tb, "min", "max", so_ngay_hop_le, ty_le_bao_phu)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
              giaTri,
            );
            themMoi++;
          }
        }
        await ketNoi.query('COMMIT');
      } catch (err) {
        await ketNoi.query('ROLLBACK');
        throw err;
      } finally {
        ketNoi.release();
      }
      boNho.clear();
      return { them_moi: themMoi, cap_nhat: capNhat };
    },

    async quanLyThongKe(filters, page, size) {
      const args = [], clauses = [];
      for (const [k, v] of Object.entries(filters)) if (v != null) { args.push(v); clauses.push(`${k} = $${args.length}`); }
      const where = clauses.length ? ' WHERE ' + clauses.join(' AND ') : '';
      const count = await truyVan('SELECT count(*)::int AS n FROM thong_ke_thang' + where, args);
      const rows = await truyVan(`SELECT ma_quan, thong_so, nam, thang, tb, min, max, so_ngay_hop_le, ty_le_bao_phu FROM thong_ke_thang${where} ORDER BY nam DESC, thang DESC, ma_quan, thong_so LIMIT $${args.length + 1} OFFSET $${args.length + 2}`, [...args, size, (page - 1) * size]);
      return { tong: count.rows[0].n, dong: rows.rows };
    },

    async ghiThongKe(d, mode) {
      const values = COT_THONG_KE.map(c => d[c]);
      let result;
      if (mode === 'them') {
        result = await truyVan('INSERT INTO thong_ke_thang (ma_quan, thong_so, nam, thang, tb, min, max, so_ngay_hop_le, ty_le_bao_phu) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (ma_quan,thong_so,nam,thang) DO NOTHING', values);
        if (!result.rowCount) { const { LoiHttp } = require('../loi'); throw new LoiHttp(409, 'Bản ghi đã tồn tại'); }
      } else {
        result = mode === 'xoa' ? await truyVan('DELETE FROM thong_ke_thang WHERE ma_quan=$1 AND thong_so=$2 AND nam=$3 AND thang=$4', values.slice(0,4)) : await truyVan('UPDATE thong_ke_thang SET tb=$5, min=$6, max=$7, so_ngay_hop_le=$8, ty_le_bao_phu=$9 WHERE ma_quan=$1 AND thong_so=$2 AND nam=$3 AND thang=$4', values);
        if (!result.rowCount) throw loi404('Không tìm thấy bản ghi');
      }
      boNho.clear();
    },

    async xoaNhieuThongKe(keys) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const r = await client.query(`DELETE FROM thong_ke_thang t USING UNNEST($1::varchar[], $2::varchar[], $3::smallint[], $4::smallint[]) AS k(ma_quan, thong_so, nam, thang) WHERE t.ma_quan=k.ma_quan AND t.thong_so=k.thong_so AND t.nam=k.nam AND t.thang=k.thang`, [keys.map(k => k.ma_quan), keys.map(k => k.thong_so), keys.map(k => k.nam), keys.map(k => k.thang)]);
        if (r.rowCount !== keys.length) { const { LoiHttp } = require('../loi'); throw new LoiHttp(409, 'Danh sách đã thay đổi. Vui lòng tải lại và chọn lại.'); }
        await client.query('COMMIT'); boNho.clear(); return r.rowCount;
      } catch (e) { await client.query('ROLLBACK'); throw e; }
      finally { client.release(); }
    },

    async heThong() {
      const { rows } = await truyVan(`
        SELECT (SELECT COUNT(*) FROM thong_ke_thang)::int AS thong_ke_thang,
               (SELECT COUNT(*) FROM ranh_gioi)::int AS ranh_gioi,
               (SELECT COUNT(*) FROM o_luoi)::int AS o_luoi,
               (SELECT COUNT(*) FROM lop_du_lieu)::int AS lop_du_lieu,
               (SELECT COUNT(*) FROM thong_so)::int AS thong_so,
               (SELECT COUNT(*) FROM nguoi_dung)::int AS nguoi_dung,
               (SELECT COUNT(*) FROM thong_ke_thang WHERE tb IS NULL)::int AS khong_gia_tri,
               (SELECT MIN(nam) FROM thong_ke_thang)::int AS nam_dau,
               (SELECT MAX(nam) FROM thong_ke_thang)::int AS nam_cuoi,
               PostGIS_Version() AS phien_ban_postgis`);
      const r = rows[0];
      return {
        so_ban_ghi: r.thong_ke_thang,
        chi_tiet: {
          thong_ke_thang: r.thong_ke_thang,
          ranh_gioi: r.ranh_gioi,
          o_luoi: r.o_luoi,
          lop_du_lieu: r.lop_du_lieu,
          thong_so: r.thong_so,
          nguoi_dung: r.nguoi_dung,
        },
        so_ban_ghi_khong_co_gia_tri: r.khong_gia_tri,
        giai_doan: { tu: r.nam_dau, den: r.nam_cuoi },
        phien_ban_postgis: r.phien_ban_postgis,
      };
    },
  };
}

module.exports = { taoKhoPostgis };
