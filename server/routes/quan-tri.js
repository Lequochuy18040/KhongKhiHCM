const express = require('express');
const multer = require('multer');
const { parse } = require('csv-parse/sync');
const { layKho } = require('../kho');
const { yeuCauDangNhap } = require('../xac-thuc');
const { loi400 } = require('../loi');
const { MA_THONG_SO, NAM_DAU, NAM_CUOI, COT_THONG_KE } = require('../hang-so');
const { soHoacNull } = require('../tien-ich');
const kiemTra = require('../kiem-tra');

const router = express.Router();
const taiLen = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } });

router.put('/quan-tri/thong-so/:ma', yeuCauDangNhap, async (req, res) => {
  const ma = String(req.params.ma).toLowerCase();
  if (!MA_THONG_SO.includes(ma)) throw loi400('Mã thông số không hợp lệ');
  const fields = { ten: 50, don_vi: 20, nguon: 200, ve_tinh: 100, do_phan_giai: 50, mo_ta: 4000, cong_thuc: 2000 };
  const data = {};
  for (const [key, max] of Object.entries(fields)) {
    const value = req.body?.[key];
    if (typeof value !== 'string' || value.trim().length > max) throw loi400(`Trường ${key} phải là chuỗi không quá ${max} ký tự`);
    data[key] = value.trim();
  }
  if (!data.ten || !data.don_vi) throw loi400('Tên và đơn vị không được để trống');
  res.json(await layKho().suaThongSo(ma, data));
});

const BI_DANH_COT = {
  'mã quận': 'ma_quan',
  'mã thông số': 'thong_so',
  'năm': 'nam',
  'tháng': 'thang',
  'trung bình': 'tb',
  'nhỏ nhất': 'min',
  'lớn nhất': 'max',
  'số ngày hợp lệ': 'so_ngay_hop_le',
  'tỷ lệ bao phủ (%)': 'ty_le_bao_phu',
  'tỷ lệ bao phủ': 'ty_le_bao_phu',
};

function chuanHoaCot(ten) {
  const chuoi = String(ten).normalize('NFC').trim().toLowerCase();
  if (COT_THONG_KE.includes(chuoi)) return chuoi;
  return BI_DANH_COT[chuoi] || null;
}

function docDong(banGhi, soDong, dsMaQuan) {
  const loi = (thongDiep) => `Dòng ${soDong}: ${thongDiep}`;
  const maQuanGoc = String(banGhi.ma_quan ?? '').trim();
  const maQuan = dsMaQuan.get(maQuanGoc.toUpperCase());
  if (!maQuan) return { loi: loi(`mã quận "${maQuanGoc}" không tồn tại`) };
  const thongSo = String(banGhi.thong_so ?? '').trim().toLowerCase();
  if (!MA_THONG_SO.includes(thongSo)) return { loi: loi(`thông số "${banGhi.thong_so}" không hợp lệ`) };
  const nam = Number(banGhi.nam);
  if (!Number.isInteger(nam) || nam < NAM_DAU || nam > NAM_CUOI) return { loi: loi(`năm "${banGhi.nam}" phải từ ${NAM_DAU} đến ${NAM_CUOI}`) };
  const thang = Number(banGhi.thang);
  if (!Number.isInteger(thang) || thang < 1 || thang > 12) return { loi: loi(`tháng "${banGhi.thang}" phải từ 1 đến 12`) };
  const dong = { ma_quan: maQuan, thong_so: thongSo, nam, thang };
  for (const cot of ['tb', 'min', 'max', 'so_ngay_hop_le', 'ty_le_bao_phu']) {
    const goc = banGhi[cot];
    const v = soHoacNull(goc);
    if (v === null && goc !== undefined && goc !== null && String(goc).trim() !== '' && !/^(null|na|nan)$/i.test(String(goc).trim())) {
      return { loi: loi(`giá trị cột ${cot} "${goc}" không phải số`) };
    }
    dong[cot] = v;
  }
  if (dong.so_ngay_hop_le !== null && (!Number.isInteger(dong.so_ngay_hop_le) || dong.so_ngay_hop_le < 0 || dong.so_ngay_hop_le > 31)) {
    return { loi: loi('số ngày hợp lệ phải là số nguyên từ 0 đến 31') };
  }
  if (dong.ty_le_bao_phu !== null && (dong.ty_le_bao_phu < 0 || dong.ty_le_bao_phu > 100)) return { loi: loi('tỷ lệ bao phủ phải từ 0 đến 100') };
  if (dong.min !== null && dong.max !== null && dong.min > dong.max) return { loi: loi('giá trị nhỏ nhất lớn hơn giá trị lớn nhất') };
  return { dong };
}

router.get('/quan-tri/thong-ke', yeuCauDangNhap, async (req, res) => {
  const kho = layKho();
  const filters = { ma_quan: await kiemTra.maQuan(req.query.ma_quan, kho), thong_so: kiemTra.thongSo(req.query.thong_so, false), nam: kiemTra.nam(req.query.nam, false), thang: kiemTra.thang(req.query.thang) };
  const page = Number(req.query.trang || 1);
  if (!Number.isInteger(page) || page < 1 || page > 100000) throw loi400('Trang không hợp lệ');
  res.json({ ...(await kho.quanLyThongKe(filters, page, 25)), trang: page, kich_thuoc: 25 });
});

router.post('/quan-tri/thong-ke/xoa-nhieu', yeuCauDangNhap, async (req, res) => {
  const rows = req.body?.ban_ghi;
  if (!Array.isArray(rows) || !rows.length || rows.length > 100) throw loi400('Chọn từ 1 đến 100 bản ghi');
  const kho = layKho(), districts = new Map((await kho.danhSachQuan()).map(q => [q.ma.toUpperCase(), q.ma]));
  const keys = rows.map(row => { const result = docDong(row, 1, districts); if (result.loi) throw loi400(result.loi); return result.dong; });
  if (new Set(keys.map(d => `${d.ma_quan}|${d.thong_so}|${d.nam}|${d.thang}`)).size !== keys.length) throw loi400('Danh sách có bản ghi trùng');
  res.json({ da_xoa: await kho.xoaNhieuThongKe(keys) });
});

router.post('/quan-tri/thong-ke/:action', yeuCauDangNhap, async (req, res) => {
  const mode = req.params.action;
  if (!['them', 'sua', 'xoa'].includes(mode)) throw loi400('Thao tác không hợp lệ');
  const kho = layKho();
  const districts = new Map((await kho.danhSachQuan()).map(q => [q.ma.toUpperCase(), q.ma]));
  const result = docDong(req.body || {}, 1, districts);
  if (result.loi) throw loi400(result.loi);
  if (mode !== 'xoa' && result.dong.so_ngay_hop_le === null) throw loi400('Vui lòng nhập số ngày hợp lệ');
  await kho.ghiThongKe(result.dong, mode);
  res.json({ thanh_cong: true });
});

router.post('/nhap-du-lieu', yeuCauDangNhap, taiLen.any(), async (req, res) => {
  const tep = (req.files || [])[0];
  if (!tep) throw loi400('Chưa chọn tệp CSV để nhập');
  if (!/\.csv$/i.test(tep.originalname || '') && !/csv|text\/plain|excel/i.test(tep.mimetype || '')) throw loi400('Chỉ chấp nhận tệp định dạng CSV');
  let banGhi;
  try {
    banGhi = parse(tep.buffer.toString('utf8'), {
      bom: true,
      columns: (tieuDe) => tieuDe.map((t) => chuanHoaCot(t) || `__bo_qua_${t}`),
      skip_empty_lines: true,
      trim: true,
      delimiter: [',', ';', '\t'],
      relax_column_count: true,
    });
  } catch (err) {
    throw loi400(`Không đọc được tệp CSV: ${err.message}`);
  }
  if (!banGhi.length) throw loi400('Tệp CSV không có dòng dữ liệu nào');
  const thieu = COT_THONG_KE.filter((c) => !(c in banGhi[0]));
  if (thieu.length) throw loi400(`Tệp CSV thiếu cột: ${thieu.join(', ')} (cần đủ các cột ${COT_THONG_KE.join(', ')})`);
  const kho = layKho();
  const dsMaQuan = new Map((await kho.danhSachQuan()).map((q) => [q.ma.toUpperCase(), q.ma]));
  const cacDong = new Map();
  const cacLoi = [];
  banGhi.forEach((b, i) => {
    const kq = docDong(b, i + 2, dsMaQuan);
    if (kq.loi) cacLoi.push(kq.loi);
    else cacDong.set(`${kq.dong.ma_quan}|${kq.dong.thong_so}|${kq.dong.nam}|${kq.dong.thang}`, kq.dong);
  });
  if (cacLoi.length) {
    const tomTat = cacLoi.slice(0, 5).join('; ') + (cacLoi.length > 5 ? `; ... và ${cacLoi.length - 5} lỗi khác` : '');
    throw loi400(`Tệp CSV có ${cacLoi.length} dòng không hợp lệ, chưa nhập dòng nào. ${tomTat}`);
  }
  const ketQua = await kho.nhapThongKe([...cacDong.values()]);
  res.json({ ten_tep: tep.originalname, so_dong: banGhi.length, ...ketQua });
});

router.get('/he-thong', yeuCauDangNhap, async (req, res) => {
  const kho = layKho();
  const thongTin = await kho.heThong();
  res.json({
    che_do: kho.cheDo,
    ...thongTin,
    phien_ban_node: process.version,
    thoi_gian_hoat_dong_giay: Math.round(process.uptime()),
    nguoi_dung_hien_tai: req.nguoiDung.ten_dang_nhap,
  });
});

module.exports = router;
