CREATE EXTENSION IF NOT EXISTS postgis;

DROP TABLE IF EXISTS gia_tri_luoi_thang CASCADE;
DROP TABLE IF EXISTS gia_tri_luoi_nam CASCADE;
DROP TABLE IF EXISTS o_luoi CASCADE;
DROP TABLE IF EXISTS thong_ke_thang CASCADE;
DROP TABLE IF EXISTS lop_du_lieu CASCADE;
DROP TABLE IF EXISTS thong_so CASCADE;
DROP TABLE IF EXISTS ranh_gioi CASCADE;
DROP TABLE IF EXISTS ranh_gioi_thanh_pho CASCADE;
DROP TABLE IF EXISTS nguoi_dung CASCADE;

CREATE TABLE ranh_gioi (
  ma VARCHAR(10) PRIMARY KEY,
  ten VARCHAR(100) NOT NULL,
  loai VARCHAR(20) NOT NULL CHECK (loai IN ('Quận', 'Thành phố', 'Huyện')),
  dien_tich_km2 NUMERIC(10, 2),
  thu_tu SMALLINT NOT NULL DEFAULT 0,
  geom geometry(MultiPolygon, 4326) NOT NULL
);
CREATE INDEX idx_ranh_gioi_geom ON ranh_gioi USING GIST (geom);

CREATE TABLE ranh_gioi_thanh_pho (
  ma VARCHAR(10) PRIMARY KEY,
  ten VARCHAR(100) NOT NULL,
  nguon VARCHAR(200),
  dien_tich_km2 NUMERIC(10, 2),
  geom geometry(MultiPolygon, 4326) NOT NULL
);
CREATE INDEX idx_ranh_gioi_thanh_pho_geom ON ranh_gioi_thanh_pho USING GIST (geom);

CREATE TABLE thong_so (
  ma VARCHAR(10) PRIMARY KEY,
  ten VARCHAR(50) NOT NULL,
  don_vi VARCHAR(20) NOT NULL,
  nguon VARCHAR(200),
  ve_tinh VARCHAR(100),
  do_phan_giai VARCHAR(50),
  loai VARCHAR(20) NOT NULL CHECK (loai IN ('uoc_tinh', 'thu_nghiem', 'cot_khi')),
  mo_ta TEXT,
  cong_thuc TEXT,
  qcvn JSONB,
  thang_mau JSONB NOT NULL,
  nguong_mau JSONB NOT NULL,
  thu_tu SMALLINT NOT NULL DEFAULT 0
);

CREATE TABLE lop_du_lieu (
  id SERIAL PRIMARY KEY,
  ten VARCHAR(200) NOT NULL,
  thong_so VARCHAR(10) REFERENCES thong_so (ma) ON DELETE SET NULL,
  ve_tinh VARCHAR(100),
  san_pham_gee VARCHAR(200),
  do_phan_giai VARCHAR(100),
  tu_ngay DATE,
  den_ngay DATE,
  so_anh INTEGER NOT NULL DEFAULT 0,
  trang_thai VARCHAR(50),
  mo_ta TEXT,
  ngay_tao TIMESTAMPTZ NOT NULL DEFAULT now(),
  ngay_cap_nhat TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE thong_ke_thang (
  id BIGSERIAL PRIMARY KEY,
  ma_quan VARCHAR(10) NOT NULL REFERENCES ranh_gioi (ma) ON DELETE CASCADE,
  thong_so VARCHAR(10) NOT NULL REFERENCES thong_so (ma) ON DELETE CASCADE,
  nam SMALLINT NOT NULL CHECK (nam BETWEEN 2000 AND 2100),
  thang SMALLINT NOT NULL CHECK (thang BETWEEN 1 AND 12),
  tb DOUBLE PRECISION,
  min DOUBLE PRECISION,
  max DOUBLE PRECISION,
  so_ngay_hop_le SMALLINT NOT NULL DEFAULT 0,
  ty_le_bao_phu DOUBLE PRECISION CHECK (ty_le_bao_phu BETWEEN 0 AND 100),
  CONSTRAINT uq_thong_ke_thang UNIQUE (ma_quan, thong_so, nam, thang)
);
CREATE INDEX idx_thong_ke_thang_ts_nam ON thong_ke_thang (thong_so, nam, thang);

CREATE TABLE o_luoi (
  id INTEGER PRIMARY KEY,
  ma_quan VARCHAR(10) REFERENCES ranh_gioi (ma) ON DELETE SET NULL,
  geom geometry(Polygon, 4326) NOT NULL
);
CREATE INDEX idx_o_luoi_geom ON o_luoi USING GIST (geom);

CREATE TABLE gia_tri_luoi_nam (
  o_luoi_id INTEGER NOT NULL REFERENCES o_luoi (id) ON DELETE CASCADE,
  thong_so VARCHAR(10) NOT NULL REFERENCES thong_so (ma) ON DELETE CASCADE,
  nam SMALLINT NOT NULL,
  gia_tri DOUBLE PRECISION,
  PRIMARY KEY (o_luoi_id, thong_so, nam)
);
CREATE INDEX idx_gia_tri_luoi_nam_ts_nam ON gia_tri_luoi_nam (thong_so, nam);

CREATE TABLE gia_tri_luoi_thang (
  o_luoi_id INTEGER NOT NULL REFERENCES o_luoi (id) ON DELETE CASCADE,
  thong_so VARCHAR(10) NOT NULL REFERENCES thong_so (ma) ON DELETE CASCADE,
  nam SMALLINT NOT NULL,
  thang SMALLINT NOT NULL CHECK (thang BETWEEN 1 AND 12),
  gia_tri DOUBLE PRECISION,
  PRIMARY KEY (o_luoi_id, thong_so, nam, thang)
);
CREATE INDEX idx_gia_tri_luoi_thang_ky ON gia_tri_luoi_thang (thong_so, nam, thang);

CREATE TABLE nguoi_dung (
  id SERIAL PRIMARY KEY,
  ten_dang_nhap VARCHAR(50) NOT NULL UNIQUE,
  mat_khau VARCHAR(100) NOT NULL,
  ho_ten VARCHAR(100),
  vai_tro VARCHAR(20) NOT NULL DEFAULT 'quan_tri',
  ngay_tao TIMESTAMPTZ NOT NULL DEFAULT now()
);
