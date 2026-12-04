const khoFile = require('./kho-file');
const { taoKhoPostgis } = require('./kho-postgis');

let khoHienTai = null;

async function thuPostgis(url) {
  const kho = taoKhoPostgis(url);
  const henGio = new Promise((_, tuChoi) => setTimeout(() => tuChoi(new Error('Hết thời gian chờ kết nối (2 giây)')), 2000));
  try {
    await Promise.race([kho.khoiTao(), henGio]);
    return kho;
  } catch (err) {
    kho.dong().catch(() => {});
    throw err;
  }
}

async function khoiTaoKho() {
  const cheDo = (process.env.DATA_MODE || '').trim().toLowerCase();
  const url = process.env.DATABASE_URL;
  if (cheDo === 'postgis') {
    if (!url) throw new Error('DATA_MODE=postgis nhưng chưa khai báo DATABASE_URL');
    khoHienTai = await thuPostgis(url);
  } else if (cheDo !== 'file' && url) {
    try {
      khoHienTai = await thuPostgis(url);
    } catch (err) {
      console.warn(`[kho] Không kết nối được PostGIS (${err.message || err.code || 'lỗi kết nối'}), chuyển sang chế độ file`);
    }
  }
  if (!khoHienTai) {
    await khoFile.khoiTao();
    khoHienTai = khoFile;
  }
  console.log(`[kho] Chế độ dữ liệu đang dùng: ${khoHienTai.cheDo}`);
  return khoHienTai;
}

function layKho() {
  if (!khoHienTai) throw new Error('Kho dữ liệu chưa được khởi tạo');
  return khoHienTai;
}

module.exports = { khoiTaoKho, layKho };
