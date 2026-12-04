function diemTrongVong(x, y, vong) {
  let ben = false;
  for (let i = 0, j = vong.length - 1; i < vong.length; j = i++) {
    const xi = vong[i][0];
    const yi = vong[i][1];
    const xj = vong[j][0];
    const yj = vong[j][1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ben = !ben;
  }
  return ben;
}

function diemTrongDaGiac(x, y, cacVong) {
  if (!cacVong.length || !diemTrongVong(x, y, cacVong[0])) return false;
  for (let k = 1; k < cacVong.length; k++) {
    if (diemTrongVong(x, y, cacVong[k])) return false;
  }
  return true;
}

function diemTrongHinh(x, y, hinh) {
  if (!hinh) return false;
  if (hinh.type === 'Polygon') return diemTrongDaGiac(x, y, hinh.coordinates);
  if (hinh.type === 'MultiPolygon') return hinh.coordinates.some((dg) => diemTrongDaGiac(x, y, dg));
  return false;
}

function khungBao(hinh) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const duyet = (mang) => {
    if (typeof mang[0] === 'number') {
      if (mang[0] < minX) minX = mang[0];
      if (mang[0] > maxX) maxX = mang[0];
      if (mang[1] < minY) minY = mang[1];
      if (mang[1] > maxY) maxY = mang[1];
      return;
    }
    for (const con of mang) duyet(con);
  };
  if (hinh && hinh.coordinates) duyet(hinh.coordinates);
  return [minX, minY, maxX, maxY];
}

function trongKhung(x, y, khung) {
  return x >= khung[0] && x <= khung[2] && y >= khung[1] && y <= khung[3];
}

module.exports = { diemTrongHinh, khungBao, trongKhung };
