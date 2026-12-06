const express = require('express');
const bcrypt = require('bcryptjs');
const { layKho } = require('../kho');
const { kyToken } = require('../xac-thuc');
const { LoiHttp, loi400 } = require('../loi');

const router = express.Router();

router.post('/auth/dang-nhap', async (req, res) => {
  const than = req.body || {};
  const tenDangNhap = typeof than.ten_dang_nhap === 'string' ? than.ten_dang_nhap.trim() : '';
  const matKhau = typeof than.mat_khau === 'string' ? than.mat_khau : '';
  if (!tenDangNhap || !matKhau) throw loi400('Vui lòng nhập tên đăng nhập và mật khẩu');
  const nguoiDung = await layKho().timNguoiDung(tenDangNhap);
  const dung = nguoiDung ? await bcrypt.compare(matKhau, nguoiDung.mat_khau) : false;
  if (!dung) throw new LoiHttp(401, 'Tên đăng nhập hoặc mật khẩu không đúng');
  if (nguoiDung.vai_tro !== 'quan_tri') throw new LoiHttp(403, 'Tài khoản không có quyền quản trị');
  res.json({ token: kyToken(nguoiDung), ho_ten: nguoiDung.ho_ten, ten_dang_nhap: nguoiDung.ten_dang_nhap });
});

module.exports = router;
