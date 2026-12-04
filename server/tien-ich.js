function laSo(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function lamTron(v, soChuSo = 3) {
  if (!laSo(v)) return null;
  const heSo = 10 ** soChuSo;
  return Math.round(v * heSo) / heSo;
}

function locSo(ds) {
  return ds.filter(laSo);
}

function trungBinh(ds) {
  const so = locSo(ds);
  if (!so.length) return null;
  return so.reduce((a, b) => a + b, 0) / so.length;
}

function tong(ds) {
  const so = locSo(ds);
  if (!so.length) return null;
  return so.reduce((a, b) => a + b, 0);
}

function nhoNhat(ds) {
  const so = locSo(ds);
  return so.length ? Math.min(...so) : null;
}

function lonNhat(ds) {
  const so = locSo(ds);
  return so.length ? Math.max(...so) : null;
}

function demSo(ds) {
  return locSo(ds).length;
}

function soHoacNull(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'string' && v.trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

module.exports = { laSo, lamTron, trungBinh, tong, nhoNhat, lonNhat, demSo, soHoacNull };
