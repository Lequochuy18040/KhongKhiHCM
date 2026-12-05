const clip = require('polygon-clipping');
const DUNG_SAI_M2 = 0.01;
function dienTich(polygons) {
  return polygons.reduce((sum, polygon) => sum + polygon.reduce((s, ring, index) => {
    let twice = 0;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      twice += a[0] * b[1] - b[0] * a[1];
    }
    return s + (index ? -1 : 1) * Math.abs(twice) / 2;
  }, 0), 0);
}
// Where polygons overlap, assign the overlap to the first district by its stable code.
// The source geometries are never modified.
function phanBo(parts) {
  let used = null;
  const result = [];
  for (const item of [...parts].sort((a, b) => a.ma.localeCompare(b.ma, 'en'))) {
    const normalized = clip.union(item.shape);
    const shape = used ? clip.difference(normalized, used) : normalized;
    const size = dienTich(shape);
    if (size > DUNG_SAI_M2) result.push({...item, shape, area:size});
    used = used ? clip.union(used, normalized) : normalized;
  }
  return result;
}
function tongHop(parts) {
  const valid=parts.filter(p=>Number.isFinite(p.gia_tri) && p.area>DUNG_SAI_M2);
  const validArea=valid.reduce((sum,p)=>sum+p.area,0);
  const mean=validArea?valid.reduce((sum,p)=>sum+p.gia_tri*p.area,0)/validArea:null;
  return {validArea,mean,sorted:valid.sort((a,b)=>a.gia_tri-b.gia_tri)};
}
module.exports = { dienTich, phanBo, tongHop, DUNG_SAI_M2 };
