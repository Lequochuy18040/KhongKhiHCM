const { MA_THONG_SO, NAM_DAU, NAM_CUOI } = require('./hang-so');
const { loi400 } = require('./loi');

function laSoNguyenChuoi(v) {
  return typeof v === 'string' ? /^\d+$/.test(v.trim()) : Number.isInteger(v);
}

function thongSo(v, batBuoc = true) {
  if (v === undefined || v === null || v === '') {
    if (batBuoc) throw loi400(`Thiếu tham số thong_so (một trong: ${MA_THONG_SO.join(', ')})`);
    return null;
  }
  const ma = String(v).trim().toLowerCase();
  if (!MA_THONG_SO.includes(ma)) throw loi400(`Thông số "${v}" không hợp lệ, chỉ chấp nhận: ${MA_THONG_SO.join(', ')}`);
  return ma;
}

function nam(v, batBuoc = true, macDinh = null) {
  if (v === undefined || v === null || v === '') {
    if (batBuoc) throw loi400(`Thiếu tham số nam (${NAM_DAU}–${NAM_CUOI})`);
    return macDinh;
  }
  if (!laSoNguyenChuoi(v)) throw loi400(`Năm "${v}" không hợp lệ, phải là số nguyên từ ${NAM_DAU} đến ${NAM_CUOI}`);
  const n = Number(v);
  if (n < NAM_DAU || n > NAM_CUOI) throw loi400(`Năm ${n} nằm ngoài giai đoạn ${NAM_DAU}–${NAM_CUOI}`);
  return n;
}

function thang(v, batBuoc = false) {
  if (v === undefined || v === null || v === '') {
    if (batBuoc) throw loi400('Thiếu tham số thang (1–12)');
    return null;
  }
  if (!laSoNguyenChuoi(v)) throw loi400(`Tháng "${v}" không hợp lệ, phải là số nguyên từ 1 đến 12`);
  const n = Number(v);
  if (n < 1 || n > 12) throw loi400(`Tháng ${n} không hợp lệ, phải từ 1 đến 12`);
  return n;
}

function namThang(v, tenThamSo) {
  if (v === undefined || v === null || v === '') return null;
  const khop = /^(\d{4})-(\d{1,2})$/.exec(String(v).trim());
  if (!khop) throw loi400(`Tham số ${tenThamSo} "${v}" không hợp lệ, định dạng đúng là YYYY-MM`);
  const n = nam(khop[1]);
  const t = thang(khop[2], true);
  return { nam: n, thang: t, khoa: n * 100 + t };
}

function ky(v, tenThamSo) {
  if (v === undefined || v === null || v === '') throw loi400(`Thiếu tham số ${tenThamSo} (định dạng YYYY hoặc YYYY-MM)`);
  const chuoi = String(v).trim();
  if (/^\d{4}$/.test(chuoi)) return { nam: nam(chuoi), thang: null, nhan: chuoi };
  const khop = /^(\d{4})-(\d{1,2})$/.exec(chuoi);
  if (!khop) throw loi400(`Tham số ${tenThamSo} "${v}" không hợp lệ, định dạng đúng là YYYY hoặc YYYY-MM`);
  const n = nam(khop[1]);
  const t = thang(khop[2], true);
  return { nam: n, thang: t, nhan: `${n}-${String(t).padStart(2, '0')}` };
}

function toaDo(v, tenThamSo, min, max) {
  if (v === undefined || v === null || v === '') throw loi400(`Thiếu tham số ${tenThamSo}`);
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw loi400(`Tham số ${tenThamSo} "${v}" không hợp lệ (phải là số từ ${min} đến ${max})`);
  return n;
}

async function maQuan(v, kho) {
  if (v === undefined || v === null || v === '') return null;
  const ma = String(v).trim().toUpperCase();
  const ds = await kho.danhSachQuan();
  if (!ds.some((q) => q.ma.toUpperCase() === ma)) throw loi400(`Mã quận/huyện "${v}" không tồn tại`);
  return ds.find((q) => q.ma.toUpperCase() === ma).ma;
}

function soId(v) {
  if (!laSoNguyenChuoi(v) || Number(v) < 1) throw loi400(`Mã lớp dữ liệu "${v}" không hợp lệ`);
  return Number(v);
}

module.exports = { thongSo, nam, thang, namThang, ky, toaDo, maQuan, soId };
