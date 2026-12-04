const { MA_THONG_SO } = require('./hang-so');
const { lamTron, trungBinh, laSo } = require('./tien-ich');

function chenhLechPct(cu, moi) {
  if (!laSo(cu) || !laSo(moi) || cu === 0) return null;
  return lamTron(((moi - cu) / Math.abs(cu)) * 100, 2);
}

async function xepHang(kho, thongSo, nam, thang) {
  const ds = await kho.giaTriQuan(thongSo, nam, thang);
  return ds
    .filter((d) => laSo(d.gia_tri))
    .sort((a, b) => b.gia_tri - a.gia_tri)
    .map((d) => ({ ma: d.ma, ten: d.ten, gia_tri: d.gia_tri, so_ngay_hop_le: d.so_ngay_hop_le }));
}

async function soSanh(kho, thongSo, ky1, ky2) {
  const [ds1, ds2] = await Promise.all([kho.giaTriQuan(thongSo, ky1.nam, ky1.thang), kho.giaTriQuan(thongSo, ky2.nam, ky2.thang)]);
  const theoMa2 = new Map(ds2.map((d) => [d.ma, d]));
  const ds = ds1.map((d) => {
    const g1 = d.gia_tri;
    const g2 = theoMa2.has(d.ma) ? theoMa2.get(d.ma).gia_tri : null;
    return {
      ma: d.ma,
      ten: d.ten,
      gia_tri_1: g1,
      gia_tri_2: g2,
      chenh_lech: laSo(g1) && laSo(g2) ? lamTron(g2 - g1) : null,
      chenh_lech_pct: chenhLechPct(g1, g2),
    };
  });
  return {
    ky1: ky1.nhan,
    ky2: ky2.nhan,
    ds,
    tb_1: lamTron(trungBinh(ds.map((d) => d.gia_tri_1))),
    tb_2: lamTron(trungBinh(ds.map((d) => d.gia_tri_2))),
  };
}

async function tongQuan(kho, nam) {
  return Promise.all(
    MA_THONG_SO.map(async (ma) => {
      const hienTai = await kho.giaTriQuan(ma, nam, null);
      const truoc = nam > 2020 ? await kho.giaTriQuan(ma, nam - 1, null) : [];
      const coGiaTri = hienTai.filter((d) => laSo(d.gia_tri)).sort((a, b) => b.gia_tri - a.gia_tri);
      const tb = lamTron(trungBinh(hienTai.map((d) => d.gia_tri)));
      const tbTruoc = lamTron(trungBinh(truoc.map((d) => d.gia_tri)));
      const rutGon = (d) => (d ? { ma: d.ma, ten: d.ten, gia_tri: d.gia_tri } : null);
      return {
        thong_so: ma,
        nam,
        tb,
        tb_nam_truoc: tbTruoc,
        chenh_lech_pct: chenhLechPct(tbTruoc, tb),
        quan_cao_nhat: rutGon(coGiaTri[0]),
        quan_thap_nhat: rutGon(coGiaTri[coGiaTri.length - 1]),
        ty_le_bao_phu: lamTron(trungBinh(hienTai.map((d) => d.ty_le_bao_phu)), 1),
      };
    }),
  );
}

async function traCuu(kho, lng, lat, nam, thang = null) {
  const viTri = await kho.timViTri(lng, lat);
  const giaTriO = viTri.o_luoi_id !== null ? await kho.giaTriOLuoi(viTri.o_luoi_id, nam, thang) : {};
  const giaTri = await Promise.all(
    MA_THONG_SO.map(async (ma) => {
      let khuVuc = null;
      if (viTri.quan) {
        const ds = await kho.giaTriQuan(ma, nam, thang);
        const dong = ds.find((d) => d.ma === viTri.quan.ma);
        khuVuc = dong ? dong.gia_tri : null;
      }
      return { thong_so: ma, gia_tri_khu_vuc: khuVuc, gia_tri_o_luoi: giaTriO[ma] ?? null };
    }),
  );
  return { quan: viTri.quan, nam, thang, o_luoi_id: viTri.o_luoi_id, gia_tri: giaTri };
}

module.exports = { xepHang, soSanh, tongQuan, traCuu };
