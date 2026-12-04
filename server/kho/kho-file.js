const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { LoiHttp, loi404 } = require('../loi');
const { MA_THONG_SO, TRUONG_LOP_DU_LIEU } = require('../hang-so');
const { lamTron, trungBinh, tong, nhoNhat, lonNhat, demSo } = require('../tien-ich');
const { diemTrongHinh, khungBao, trongKhung } = require('./hinh-hoc');

const THU_MUC_DU_LIEU = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', '..', 'data'));

const boNho = new Map();
let demPhienBan = 0;

function duongDan(ten) {
  return path.join(THU_MUC_DU_LIEU, ten);
}

function docTep(ten, batBuoc = true) {
  const duong = duongDan(ten);
  let thongTin;
  try {
    thongTin = fs.statSync(duong);
  } catch {
    if (!batBuoc) return null;
    throw new LoiHttp(503, `Chưa có tệp dữ liệu ${ten} trong thư mục data/`);
  }
  const daLuu = boNho.get(ten);
  if (daLuu && daLuu.mtime === thongTin.mtimeMs && daLuu.kichThuoc === thongTin.size) return daLuu;
  let noiDung;
  let giaTri;
  try {
    noiDung = fs.readFileSync(duong, 'utf8').replace(/^﻿/, '');
    giaTri = JSON.parse(noiDung);
  } catch {
    throw new LoiHttp(503, `Tệp dữ liệu ${ten} đang được cập nhật hoặc bị lỗi định dạng, vui lòng thử lại sau`);
  }
  const banGhi = {
    mtime: thongTin.mtimeMs,
    kichThuoc: thongTin.size,
    giaTri,
    thuLe: /\n\s+/.test(noiDung.slice(0, 2000)),
    phienBan: ++demPhienBan,
    danXuat: new Map(),
  };
  boNho.set(ten, banGhi);
  return banGhi;
}

function doc(ten) {
  return docTep(ten).giaTri;
}

function danXuat(ten, khoa, hamTao) {
  const banGhi = docTep(ten);
  if (!banGhi.danXuat.has(khoa)) banGhi.danXuat.set(khoa, hamTao(banGhi.giaTri));
  return banGhi.danXuat.get(khoa);
}

function ghiTep(ten, giaTri) {
  const duong = duongDan(ten);
  const cu = boNho.get(ten);
  const thuLe = cu ? cu.thuLe : true;
  const noiDung = thuLe ? JSON.stringify(giaTri, null, 2) : JSON.stringify(giaTri);
  const tam = `${duong}.${process.pid}.tmp`;
  fs.writeFileSync(tam, noiDung, 'utf8');
  fs.renameSync(tam, duong);
  const thongTin = fs.statSync(duong);
  boNho.set(ten, {
    mtime: thongTin.mtimeMs,
    kichThuoc: thongTin.size,
    giaTri,
    thuLe,
    phienBan: ++demPhienBan,
    danXuat: new Map(),
  });
}

function khoaDong(d) {
  return `${d.ma_quan}|${d.thong_so}|${d.nam}|${d.thang}`;
}

function thongKe() {
  return danXuat('thong_ke_thang.json', 'chiSo', (ds) => {
    const theoThongSo = new Map();
    for (const dong of ds) {
      if (!theoThongSo.has(dong.thong_so)) theoThongSo.set(dong.thong_so, []);
      theoThongSo.get(dong.thong_so).push(dong);
    }
    return { theoThongSo };
  });
}

function dongTheoThongSo(thongSo) {
  return thongKe().theoThongSo.get(thongSo) || [];
}

function nhomTheo(ds, hamKhoa) {
  const nhom = new Map();
  for (const d of ds) {
    const k = hamKhoa(d);
    if (!nhom.has(k)) nhom.set(k, []);
    nhom.get(k).push(d);
  }
  return nhom;
}

function quanTheoMa() {
  return danXuat('ranh_gioi.geojson', 'quanTheoMa', (fc) => {
    const m = new Map();
    for (const f of fc.features) m.set(f.properties.ma, { ma: f.properties.ma, ten: f.properties.ten, loai: f.properties.loai });
    return m;
  });
}

function chuoiThangTP(thongSo) {
  return danXuat('thong_ke_thang.json', `tp|${thongSo}`, () => {
    const nhom = nhomTheo(dongTheoThongSo(thongSo), (d) => d.nam * 100 + d.thang);
    return [...nhom.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([, cac]) => ({
        nam: cac[0].nam,
        thang: cac[0].thang,
        tb: trungBinh(cac.map((d) => d.tb)),
        min: nhoNhat(cac.map((d) => d.min)),
        max: lonNhat(cac.map((d) => d.max)),
        so_ngay_hop_le: trungBinh(cac.map((d) => d.so_ngay_hop_le)),
        ty_le_bao_phu: trungBinh(cac.map((d) => d.ty_le_bao_phu)),
      }));
  });
}

function luoi() {
  return danXuat('luoi.geojson', 'chiSo', (fc) => {
    const cacO = fc.features.map((f) => ({ id: f.properties.id, ma_quan: f.properties.ma_quan, hinh: f.geometry, khung: khungBao(f.geometry) }));
    const idSapXep = cacO.map((o) => o.id).sort((a, b) => a - b);
    const viTri = new Map(idSapXep.map((id, i) => [id, i]));
    return { cacO, viTri };
  });
}

function hinhQuan() {
  return danXuat('ranh_gioi.geojson', 'hinh', (fc) =>
    fc.features.map((f) => ({
      quan: { ma: f.properties.ma, ten: f.properties.ten, loai: f.properties.loai },
      hinh: f.geometry,
      khung: khungBao(f.geometry),
    })),
  );
}

function giaTriLuoiNam(thongSo, nam) {
  const duLieu = doc('luoi_gia_tri_nam.json');
  return (duLieu[thongSo] && duLieu[thongSo][String(nam)]) || [];
}

function giaTriLuoiThang(thongSo, nam, thang) {
  const duLieu = doc('luoi_gia_tri_thang.json');
  const ky = nam + '-' + String(thang).padStart(2, '0');
  return (duLieu[thongSo] && duLieu[thongSo][ky]) || [];
}

function locTruongLop(d) {
  const ketQua = {};
  for (const truong of TRUONG_LOP_DU_LIEU) if (d[truong] !== undefined) ketQua[truong] = d[truong];
  return ketQua;
}

const khoFile = {
  cheDo: 'file',
  nguoiDung: [],

  async khoiTao() {
    if (!fs.existsSync(THU_MUC_DU_LIEU)) console.warn(`[kho-file] Chưa có thư mục dữ liệu ${THU_MUC_DU_LIEU}`);
    let tep = null;
    try {
      tep = docTep('nguoi_dung.json', false);
    } catch {
      tep = null;
    }
    const ds =
      tep && Array.isArray(tep.giaTri) && tep.giaTri.length
        ? tep.giaTri
        : [{ id: 1, ten_dang_nhap: 'admin', mat_khau: 'admin123', ho_ten: 'Quản trị viên' }];
    this.nguoiDung = ds.map((u, i) => ({
      id: u.id ?? i + 1,
      ten_dang_nhap: u.ten_dang_nhap,
      mat_khau: /^\$2[aby]\$/.test(u.mat_khau || '') ? u.mat_khau : bcrypt.hashSync(String(u.mat_khau || ''), 10),
      ho_ten: u.ho_ten || u.ten_dang_nhap,
    }));
  },

  async timNguoiDung(tenDangNhap) {
    return this.nguoiDung.find((u) => u.ten_dang_nhap === tenDangNhap) || null;
  },

  async danhSachQuan() {
    return [...quanTheoMa().values()];
  },

  async layThongSo() {
    const ds = doc('thong_so.json');
    return [...ds].sort((a, b) => MA_THONG_SO.indexOf(a.ma) - MA_THONG_SO.indexOf(b.ma));
  },

  async suaThongSo(ma, data) {
    const ds = doc('thong_so.json').map((p) => p.ma === ma ? { ...p, ...data } : p);
    const result = ds.find((p) => p.ma === ma);
    if (!result) throw loi404('Không tìm thấy thông số');
    ghiTep('thong_so.json', ds);
    return result;
  },

  async layRanhGioi() {
    return danXuat('ranh_gioi.geojson', 'chuoi', (fc) => JSON.stringify(fc));
  },

  async layLopDuLieu() {
    return [...doc('lop_du_lieu.json')].sort((a, b) => a.id - b.id);
  },

  async themLop(duLieu) {
    const ds = [...doc('lop_du_lieu.json')];
    const id = ds.reduce((m, d) => Math.max(m, Number(d.id) || 0), 0) + 1;
    const moi = { id, ...locTruongLop(duLieu) };
    ds.push(moi);
    ghiTep('lop_du_lieu.json', ds);
    return moi;
  },

  async suaLop(id, duLieu) {
    const ds = [...doc('lop_du_lieu.json')];
    const viTri = ds.findIndex((d) => Number(d.id) === id);
    if (viTri < 0) throw loi404(`Không tìm thấy lớp dữ liệu có mã ${id}`);
    ds[viTri] = { ...ds[viTri], ...locTruongLop(duLieu), id: ds[viTri].id };
    ghiTep('lop_du_lieu.json', ds);
    return ds[viTri];
  },

  async xoaLop(id) {
    const ds = doc('lop_du_lieu.json');
    const conLai = ds.filter((d) => Number(d.id) !== id);
    if (conLai.length === ds.length) throw loi404(`Không tìm thấy lớp dữ liệu có mã ${id}`);
    ghiTep('lop_du_lieu.json', conLai);
    return { id };
  },

  async giaTriQuan(thongSo, nam, thang) {
    const ds = dongTheoThongSo(thongSo).filter((d) => d.nam === nam && (thang === null || d.thang === thang));
    const nhom = nhomTheo(ds, (d) => d.ma_quan);
    return [...quanTheoMa().values()].map((q) => {
      const cac = nhom.get(q.ma) || [];
      return {
        ...q,
        gia_tri: lamTron(trungBinh(cac.map((d) => d.tb))),
        so_ngay_hop_le: cac.length ? (tong(cac.map((d) => d.so_ngay_hop_le)) ?? 0) : null,
        ty_le_bao_phu: lamTron(trungBinh(cac.map((d) => d.ty_le_bao_phu)), 1),
      };
    });
  },

  async banDoKhuVuc(thongSo, nam, thang) {
    const giaTri = new Map((await this.giaTriQuan(thongSo, nam, thang)).map((g) => [g.ma, g]));
    const fc = doc('ranh_gioi.geojson');
    return {
      type: 'FeatureCollection',
      features: fc.features.map((f) => ({
        type: 'Feature',
        properties: { ...giaTri.get(f.properties.ma) },
        geometry: f.geometry,
      })),
    };
  },

  async banDoLuoi(thongSo, nam, thang) {
    const tepGiaTri = docTep(thang ? 'luoi_gia_tri_thang.json' : 'luoi_gia_tri_nam.json');
    const khoa = `${thongSo}|${nam}|${thang || 0}|${tepGiaTri.phienBan}`;
    return danXuat('luoi.geojson', khoa, (fc) => {
      const { viTri } = luoi();
      const mang = thang ? giaTriLuoiThang(thongSo, nam, thang) : giaTriLuoiNam(thongSo, nam);
      return JSON.stringify({
        type: 'FeatureCollection',
        features: fc.features.map((f) => {
          const v = mang[viTri.get(f.properties.id)];
          return {
            type: 'Feature',
            properties: { id: f.properties.id, ma_quan: f.properties.ma_quan, gia_tri: lamTron(typeof v === 'number' ? v : null) },
            geometry: f.geometry,
          };
        }),
      });
    });
  },

  async chuoiThoiGian(thongSo, maQuan, tu, den) {
    const ds = maQuan
      ? dongTheoThongSo(thongSo)
          .filter((d) => d.ma_quan === maQuan)
          .sort((a, b) => a.nam - b.nam || a.thang - b.thang)
      : chuoiThangTP(thongSo);
    return ds
      .filter((d) => {
        const k = d.nam * 100 + d.thang;
        return (!tu || k >= tu.khoa) && (!den || k <= den.khoa);
      })
      .map((d) => ({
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
    const ds = dongTheoThongSo(thongSo).filter((d) => !maQuan || d.ma_quan === maQuan);
    return [...nhomTheo(ds, (d) => d.nam).entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([nam, cac]) => {
        let tb;
        let soThang;
        if (maQuan) {
          tb = trungBinh(cac.map((d) => d.tb));
          soThang = demSo(cac.map((d) => d.tb));
        } else {
          const theoQuan = nhomTheo(cac, (d) => d.ma_quan);
          tb = trungBinh([...theoQuan.values()].map((c) => trungBinh(c.map((d) => d.tb))));
          soThang = new Set(cac.filter((d) => typeof d.tb === 'number').map((d) => d.thang)).size;
        }
        return {
          nam,
          tb: lamTron(tb),
          min: lamTron(nhoNhat(cac.map((d) => d.min))),
          max: lamTron(lonNhat(cac.map((d) => d.max))),
          so_thang_co_du_lieu: soThang,
        };
      });
  },

  async muaVu(thongSo, maQuan) {
    const ds = maQuan ? dongTheoThongSo(thongSo).filter((d) => d.ma_quan === maQuan) : chuoiThangTP(thongSo);
    const nhom = nhomTheo(ds, (d) => d.thang);
    const ketQua = [];
    for (let t = 1; t <= 12; t++) ketQua.push({ thang: t, tb: lamTron(trungBinh((nhom.get(t) || []).map((d) => d.tb))) });
    return ketQua;
  },

  async baoPhu(thongSo, nam) {
    const ds = dongTheoThongSo(thongSo).filter((d) => d.nam === nam);
    return [...nhomTheo(ds, (d) => d.thang).entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([thang, cac]) => ({
        thang,
        so_ngay_hop_le_tb: lamTron(trungBinh(cac.map((d) => d.so_ngay_hop_le)), 1),
        ty_le_bao_phu_tb: lamTron(trungBinh(cac.map((d) => d.ty_le_bao_phu)), 1),
      }));
  },

  async timViTri(lng, lat) {
    const q = hinhQuan().find((h) => trongKhung(lng, lat, h.khung) && diemTrongHinh(lng, lat, h.hinh));
    const o = luoi().cacO.find((c) => trongKhung(lng, lat, c.khung) && diemTrongHinh(lng, lat, c.hinh));
    return { quan: q ? q.quan : null, o_luoi_id: o ? o.id : null };
  },

  async giaTriOLuoi(idO, nam, thang = null) {
    const { viTri } = luoi();
    const ketQua = {};
    for (const ma of MA_THONG_SO) {
      const v = (thang ? giaTriLuoiThang(ma, nam, thang) : giaTriLuoiNam(ma, nam))[viTri.get(idO)];
      ketQua[ma] = lamTron(typeof v === 'number' ? v : null);
    }
    return ketQua;
  },

  async dongXuat(thongSo, nam, maQuan) {
    const quan = quanTheoMa();
    return dongTheoThongSo(thongSo)
      .filter((d) => (nam === null || d.nam === nam) && (!maQuan || d.ma_quan === maQuan))
      .sort((a, b) => String(a.ma_quan).localeCompare(String(b.ma_quan)) || a.nam - b.nam || a.thang - b.thang)
      .map((d) => ({ ...d, ten_quan: quan.has(d.ma_quan) ? quan.get(d.ma_quan).ten : '' }));
  },

  async nhapThongKe(cacDong) {
    const ds = [...doc('thong_ke_thang.json')];
    const viTri = new Map(ds.map((d, i) => [khoaDong(d), i]));
    let themMoi = 0;
    let capNhat = 0;
    for (const dong of cacDong) {
      const k = khoaDong(dong);
      if (viTri.has(k)) {
        ds[viTri.get(k)] = { ...ds[viTri.get(k)], ...dong };
        capNhat++;
      } else {
        viTri.set(k, ds.length);
        ds.push(dong);
        themMoi++;
      }
    }
    ghiTep('thong_ke_thang.json', ds);
    return { them_moi: themMoi, cap_nhat: capNhat };
  },

  async quanLyThongKe(filters, page, size) {
    const ds = doc('thong_ke_thang.json').filter(d => Object.entries(filters).every(([k, v]) => v == null || d[k] === v)).sort((a,b) => b.nam-a.nam || b.thang-a.thang || a.ma_quan.localeCompare(b.ma_quan) || a.thong_so.localeCompare(b.thong_so));
    return { tong: ds.length, dong: ds.slice((page - 1) * size, page * size) };
  },

  async ghiThongKe(d, mode) {
    const ds = [...doc('thong_ke_thang.json')];
    const i = ds.findIndex(x => khoaDong(x) === khoaDong(d));
    if (mode === 'them' && i !== -1) throw new LoiHttp(409, 'Bản ghi đã tồn tại');
    if (mode !== 'them' && i === -1) throw loi404('Không tìm thấy bản ghi');
    if (mode === 'xoa') ds.splice(i, 1); else if (i === -1) ds.push(d); else ds[i] = d;
    ghiTep('thong_ke_thang.json', ds);
  },

  async xoaNhieuThongKe(keys) {
    const ds = doc('thong_ke_thang.json');
    const wanted = new Set(keys.map(khoaDong));
    const conLai = ds.filter(d => !wanted.has(khoaDong(d)));
    const soXoa = ds.length - conLai.length;
    if (soXoa !== wanted.size) throw new LoiHttp(409, 'Danh sách đã thay đổi. Vui lòng tải lại và chọn lại.');
    ghiTep('thong_ke_thang.json', conLai);
    return soXoa;
  },

  async heThong() {
    const ds = doc('thong_ke_thang.json');
    let namDau = null;
    let namCuoi = null;
    for (const d of ds) {
      if (namDau === null || d.nam < namDau) namDau = d.nam;
      if (namCuoi === null || d.nam > namCuoi) namCuoi = d.nam;
    }
    return {
      so_ban_ghi: ds.length,
      chi_tiet: {
        thong_ke_thang: ds.length,
        ranh_gioi: doc('ranh_gioi.geojson').features.length,
        o_luoi: doc('luoi.geojson').features.length,
        lop_du_lieu: doc('lop_du_lieu.json').length,
        thong_so: doc('thong_so.json').length,
        nguoi_dung: this.nguoiDung.length,
      },
      so_ban_ghi_khong_co_gia_tri: ds.filter((d) => d.tb === null || d.tb === undefined).length,
      giai_doan: { tu: namDau, den: namCuoi },
    };
  },
};

module.exports = khoFile;
