const express = require('express');
const { layKho } = require('../kho');
const kiemTra = require('../kiem-tra');

const router = express.Router();

const COT_XUAT = [
  ['Mã quận', (d) => d.ma_quan],
  ['Tên quận', (d) => d.ten_quan],
  ['Mã thông số', (d) => d.thong_so],
  ['Tên thông số', (d, ts) => ts.ten],
  ['Đơn vị', (d, ts) => ts.don_vi],
  ['Năm', (d) => d.nam],
  ['Tháng', (d) => d.thang],
  ['Trung bình', (d) => d.tb],
  ['Nhỏ nhất', (d) => d.min],
  ['Lớn nhất', (d) => d.max],
  ['Số ngày hợp lệ', (d) => d.so_ngay_hop_le],
  ['Tỷ lệ bao phủ (%)', (d) => d.ty_le_bao_phu],
];

function oCsv(v) {
  if (v === null || v === undefined) return '';
  const chuoi = String(v);
  return /[",\r\n;]/.test(chuoi) ? `"${chuoi.replace(/"/g, '""')}"` : chuoi;
}

router.get('/xuat', async (req, res) => {
  const kho = layKho();
  const thongSo = kiemTra.thongSo(req.query.thong_so);
  const nam = kiemTra.nam(req.query.nam, false, null);
  const maQuan = await kiemTra.maQuan(req.query.ma_quan, kho);
  const [dsThongSo, cacDong] = await Promise.all([kho.layThongSo(), kho.dongXuat(thongSo, nam, maQuan)]);
  const ts = dsThongSo.find((t) => t.ma === thongSo) || { ten: thongSo, don_vi: '' };
  const dong = [COT_XUAT.map(([ten]) => oCsv(ten)).join(',')];
  for (const d of cacDong) dong.push(COT_XUAT.map(([, lay]) => oCsv(lay(d, ts))).join(','));
  const tenTep = ['khong-khi-hcm', thongSo, nam || '2020-2025', maQuan].filter(Boolean).join('_') + '.csv';
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${tenTep}"; filename*=UTF-8''${encodeURIComponent(tenTep)}`);
  res.send('﻿' + dong.join('\r\n') + '\r\n');
});

module.exports = router;
