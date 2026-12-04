const express = require('express');
const { layKho } = require('../kho');
const { guiJson } = require('../phan-hoi');
const { yeuCauDangNhap } = require('../xac-thuc');
const kiemTra = require('../kiem-tra');
const { loi400 } = require('../loi');
const { TRUONG_LOP_DU_LIEU } = require('../hang-so');

const router = express.Router();

router.get('/thong-so', async (req, res) => {
  guiJson(res, await layKho().layThongSo());
});

router.get('/ranh-gioi', async (req, res) => {
  guiJson(res, await layKho().layRanhGioi());
});

router.get('/lop-du-lieu', async (req, res) => {
  guiJson(res, await layKho().layLopDuLieu());
});

function kiemTraLop(than, batBuocTen) {
  if (!than || typeof than !== 'object' || Array.isArray(than)) throw loi400('Dữ liệu lớp gửi lên phải là đối tượng JSON');
  const duLieu = {};
  for (const truong of TRUONG_LOP_DU_LIEU) if (than[truong] !== undefined) duLieu[truong] = than[truong];
  if (batBuocTen || duLieu.ten !== undefined) {
    if (typeof duLieu.ten !== 'string' || !duLieu.ten.trim()) throw loi400('Tên lớp dữ liệu (ten) không được để trống');
    duLieu.ten = duLieu.ten.trim();
  }
  if (duLieu.thong_so === '') duLieu.thong_so = null;
  if (duLieu.thong_so !== undefined && duLieu.thong_so !== null) duLieu.thong_so = kiemTra.thongSo(duLieu.thong_so);
  if (duLieu.so_anh !== undefined && duLieu.so_anh !== null && duLieu.so_anh !== '') {
    const n = Number(duLieu.so_anh);
    if (!Number.isInteger(n) || n < 0) throw loi400('Số ảnh (so_anh) phải là số nguyên không âm');
    duLieu.so_anh = n;
  }
  if (duLieu.so_anh === '') duLieu.so_anh = null;
  for (const truongNgay of ['tu_ngay', 'den_ngay']) {
    const v = duLieu[truongNgay];
    if (v === '') duLieu[truongNgay] = null;
    else if (v !== undefined && v !== null && !/^\d{4}-\d{2}-\d{2}$/.test(String(v))) throw loi400(`Trường ${truongNgay} phải có định dạng YYYY-MM-DD`);
  }
  if (duLieu.tu_ngay && duLieu.den_ngay && duLieu.tu_ngay > duLieu.den_ngay) throw loi400('Ngày bắt đầu (tu_ngay) không được sau ngày kết thúc (den_ngay)');
  if (!batBuocTen && !Object.keys(duLieu).length) throw loi400('Không có trường hợp lệ nào để cập nhật');
  return duLieu;
}

router.post('/lop-du-lieu', yeuCauDangNhap, async (req, res) => {
  const moi = await layKho().themLop(kiemTraLop(req.body, true));
  res.status(201).json(moi);
});

router.put('/lop-du-lieu/:id', yeuCauDangNhap, async (req, res) => {
  const id = kiemTra.soId(req.params.id);
  res.json(await layKho().suaLop(id, kiemTraLop(req.body, false)));
});

router.delete('/lop-du-lieu/:id', yeuCauDangNhap, async (req, res) => {
  const id = kiemTra.soId(req.params.id);
  await layKho().xoaLop(id);
  res.json({ da_xoa: true, id });
});

module.exports = router;
