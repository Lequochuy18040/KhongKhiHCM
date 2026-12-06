const jwt = require('jsonwebtoken');
const { LoiHttp } = require('./loi');

const BI_MAT = process.env.JWT_SECRET || 'khong-khi-hcm-bi-mat-phat-trien';
if (process.env.NODE_ENV === 'production' && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)) {
  throw new Error('JWT_SECRET phải có ít nhất 32 ký tự trong môi trường production');
}
const THOI_HAN = process.env.JWT_EXPIRES_IN || '8h';

function kyToken(nguoiDung) {
  return jwt.sign({ id: nguoiDung.id, ten_dang_nhap: nguoiDung.ten_dang_nhap, ho_ten: nguoiDung.ho_ten }, BI_MAT, { expiresIn: THOI_HAN });
}

async function yeuCauDangNhap(req, res, next) {
  const tieuDe = req.headers.authorization || '';
  const khop = /^Bearer\s+(.+)$/i.exec(tieuDe);
  if (!khop) return next(new LoiHttp(401, 'Bạn cần đăng nhập để thực hiện thao tác này'));
  try {
    const token = jwt.verify(khop[1], BI_MAT);
    const nguoiDung = await require('./kho').layKho().timNguoiDung(token.ten_dang_nhap);
    if (!nguoiDung || nguoiDung.id !== token.id || nguoiDung.vai_tro !== 'quan_tri') {
      return next(new LoiHttp(403, 'Tài khoản không có quyền quản trị'));
    }
    req.nguoiDung = token;
    return next();
  } catch (err) {
    if (err.name !== 'TokenExpiredError' && err.name !== 'JsonWebTokenError' && err.name !== 'NotBeforeError') return next(err);
    const thongDiep = err.name === 'TokenExpiredError' ? 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại' : 'Mã xác thực không hợp lệ';
    next(new LoiHttp(401, thongDiep));
  }
}

module.exports = { kyToken, yeuCauDangNhap };
