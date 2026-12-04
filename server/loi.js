class LoiHttp extends Error {
  constructor(maTrangThai, thongDiep) {
    super(thongDiep);
    this.maTrangThai = maTrangThai;
  }
}

function loi400(thongDiep) {
  return new LoiHttp(400, thongDiep);
}

function loi404(thongDiep) {
  return new LoiHttp(404, thongDiep);
}

function xuLyKhongTimThay(req, res) {
  res.status(404).json({ loi: `Không tìm thấy đường dẫn ${req.method} ${req.originalUrl}` });
}

function xuLyLoiTapTrung(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err instanceof LoiHttp) return res.status(err.maTrangThai).json({ loi: err.message });
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ loi: 'Nội dung JSON gửi lên không hợp lệ' });
  if (err && err.name === 'MulterError') {
    const thongDiep = err.code === 'LIMIT_FILE_SIZE' ? 'Tệp tải lên vượt quá dung lượng cho phép (10 MB)' : `Lỗi tải tệp: ${err.message}`;
    return res.status(400).json({ loi: thongDiep });
  }
  console.error('[loi]', err);
  res.status(500).json({ loi: 'Lỗi máy chủ nội bộ' });
}

module.exports = { LoiHttp, loi400, loi404, xuLyKhongTimThay, xuLyLoiTapTrung };
