const express = require('express');
const { layKho } = require('../kho');
const kiemTra = require('../kiem-tra');
const dichVu = require('../dich-vu');
const { loi400 } = require('../loi');
const { NAM_CUOI } = require('../hang-so');

const router = express.Router();

router.get('/thong-ke/chuoi-thoi-gian', async (req, res) => {
  const kho = layKho();
  const thongSo = kiemTra.thongSo(req.query.thong_so);
  const maQuan = await kiemTra.maQuan(req.query.ma_quan, kho);
  const tu = kiemTra.namThang(req.query.tu, 'tu');
  const den = kiemTra.namThang(req.query.den, 'den');
  if (tu && den && tu.khoa > den.khoa) throw loi400('Tham số tu phải nhỏ hơn hoặc bằng den');
  res.json(await kho.chuoiThoiGian(thongSo, maQuan, tu, den));
});

router.get('/thong-ke/theo-nam', async (req, res) => {
  const kho = layKho();
  const thongSo = kiemTra.thongSo(req.query.thong_so);
  const maQuan = await kiemTra.maQuan(req.query.ma_quan, kho);
  res.json(await kho.theoNam(thongSo, maQuan));
});

router.get('/thong-ke/mua-vu', async (req, res) => {
  const kho = layKho();
  const thongSo = kiemTra.thongSo(req.query.thong_so);
  const maQuan = await kiemTra.maQuan(req.query.ma_quan, kho);
  res.json(await kho.muaVu(thongSo, maQuan));
});

router.get('/thong-ke/xep-hang', async (req, res) => {
  const thongSo = kiemTra.thongSo(req.query.thong_so);
  const nam = kiemTra.nam(req.query.nam);
  const thang = kiemTra.thang(req.query.thang);
  res.json(await dichVu.xepHang(layKho(), thongSo, nam, thang));
});

router.get('/thong-ke/tong-quan', async (req, res) => {
  const nam = kiemTra.nam(req.query.nam, false, NAM_CUOI);
  res.json(await dichVu.tongQuan(layKho(), nam));
});

router.get('/thong-ke/bao-phu', async (req, res) => {
  const thongSo = kiemTra.thongSo(req.query.thong_so);
  const nam = kiemTra.nam(req.query.nam);
  res.json(await layKho().baoPhu(thongSo, nam));
});

router.get('/so-sanh', async (req, res) => {
  const thongSo = kiemTra.thongSo(req.query.thong_so);
  const ky1 = kiemTra.ky(req.query.ky1, 'ky1');
  const ky2 = kiemTra.ky(req.query.ky2, 'ky2');
  res.json(await dichVu.soSanh(layKho(), thongSo, ky1, ky2));
});

module.exports = router;
