const express = require('express');
const { layKho } = require('../kho');
const { guiJson } = require('../phan-hoi');
const kiemTra = require('../kiem-tra');
const dichVu = require('../dich-vu');
const { NAM_CUOI } = require('../hang-so');

const router = express.Router();

router.get('/ban-do/khu-vuc', async (req, res) => {
  const thongSo = kiemTra.thongSo(req.query.thong_so);
  const nam = kiemTra.nam(req.query.nam);
  const thang = kiemTra.thang(req.query.thang);
  guiJson(res, await layKho().banDoKhuVuc(thongSo, nam, thang));
});

router.get('/ban-do/luoi', async (req, res) => {
  const thongSo = kiemTra.thongSo(req.query.thong_so);
  const nam = kiemTra.nam(req.query.nam);
  const thang = kiemTra.thang(req.query.thang);
  guiJson(res, await layKho().banDoLuoi(thongSo, nam, thang));
});

router.get('/tra-cuu', async (req, res) => {
  const lat = kiemTra.toaDo(req.query.lat, 'lat', -90, 90);
  const lng = kiemTra.toaDo(req.query.lng ?? req.query.lon, 'lng', -180, 180);
  const nam = kiemTra.nam(req.query.nam, false, NAM_CUOI);
  const thang = kiemTra.thang(req.query.thang);
  res.json(await dichVu.traCuu(layKho(), lng, lat, nam, thang));
});

module.exports = router;
