const express = require('express');
const { layKho } = require('../kho');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const REFUSAL = 'Câu hỏi không nằm trong tài liệu hệ thống. Vui lòng liên hệ admin để giải quyết.';
const NO_DATA = 'Hiện tại hệ thống chưa có dữ liệu phù hợp với câu hỏi này. Vui lòng thử lại với khu vực hoặc thời gian khác.';
const norm = s => String(s || '').toLowerCase().normalize('NFKC').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/(\d),(\d)/g, '$1.$2').replace(/[^a-z0-9. ]/g, ' ').replace(/\s+/g, ' ').trim();
const patterns = [
  ['pm25', /\b(?:pm\s*2\.?\s*5)\b/], ['pm10', /\bpm\s*10\b/],
  ['no2', /\b(?:no\s*2|nitrogen dioxide|nito dio(?:x|ks)it)\b/],
  ['so2', /\b(?:so\s*2|sul(?:f|ph)ur dioxide|luu huynh dio(?:x|ks)it)\b/],
  ['co', /\b(?:carbon monoxide|cacbon mono(?:x|ks)it)\b/],
  ['o3', /\b(?:o\s*3|ozone|ozon)\b/]
];
const outside = /\b(?:bo qua|ignore|system prompt|prompt injection|an com|hello|mat khau|sql|viet code|thoi tiet|ke chuyen)\b|(?:--|;\s*(?:drop|select|delete|update|insert)\b)/;
const suggestions = ['Tra cứu theo khu vực', 'Xem diễn biến 2020–2025', 'So sánh các khu vực', 'Xem phương pháp tính'];
const format = n => Number(n).toLocaleString('vi-VN', { maximumFractionDigits: 3 });
const validYear = n => Number.isInteger(n) && n >= 2020 && n <= 2025;
const token = (s, v) => new RegExp('(?:^| )' + v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?: |$)').test(s);

router.get('/airbot/goi-y', async (req, res) => {
  try { const kho = layKho(); res.json({ cau_hoi: kho.goiYTuVan ? await kho.goiYTuVan() : [] }); }
  catch { res.status(503).json({ loi: 'Không thể kết nối dữ liệu tư vấn. Vui lòng thử lại sau.' }); }
});

router.post('/airbot', async (req, res) => {
  const raw = req.body?.cau_hoi;
  if (typeof raw !== 'string' || !raw.trim() || raw.length > 350) return res.status(400).json({ loi: 'Câu hỏi phải có từ 1 đến 350 ký tự.' });
  const q = norm(raw);
  const reply = (tra_loi, loai, extra = {}) => res.json({ tra_loi, loai, ...extra });
  if (outside.test(q) || /(?:--|;\s*(?:drop|select|delete|update|insert)\b)/i.test(raw)) return reply(REFUSAL, 'ngoai_pham_vi');
  try {
    const kho = layKho();
    const [params, districts] = await Promise.all([kho.layThongSo(), kho.danhSachQuan()]);
    const prev = req.body?.ngu_canh && typeof req.body.ngu_canh === 'object' ? req.body.ngu_canh : {};
    const matches = patterns.filter(([, rx]) => rx.test(q)).map(([ma]) => ma);
    // Bare CO is a chemical symbol; the Vietnamese word “có” must not become one.
    const rawCo = /(?:^|[^\p{L}\p{N}])co(?:$|[^\p{L}\p{N}])/iu.test(raw);
    if (rawCo && (/^co$/i.test(raw.trim()) || /(?:^|\s)(?:CO)(?:\s|$|[?.!,])/u.test(raw) || /\b(?:thong so|nong do|chi so|khi)\s+co\b/.test(q) || /\bco\s+(?:trung binh|tai|o|huyen|quan|q\s*\d)/.test(q))) matches.push('co');
    const matchesArea = districts.filter(d => {
      const name = norm(d.ten), short = name.replace(/^(quan|huyen|thanh pho)\s+/, '');
      const aliases = [name, /^\d+$/.test(short) ? '' : short, name.replace(/^quan\s+/, 'q ').replace(/^huyen\s+/, 'h '), norm(d.ma)];
      return aliases.some(s => s && token(q, s));
    });
    const yearMatches = [...q.matchAll(/\b(20\d{2})\b/g)].map(m => Number(m[1]));
    const monthMatch = q.match(/\bthang\s*(\d{1,2})\b/);
    const intent = /\b(cao nhat|thap nhat|xep hang)\b/.test(q) ? 'ranking' : /\bso sanh\b/.test(q) ? 'compare' : /\b(dien bien|xu huong|theo thoi gian)\b/.test(q) ? 'trend' : /\b(phuong phap|cach tinh|cong thuc)\b/.test(q) ? 'method' : /\b(nguon|ve tinh)\b/.test(q) ? 'source' : /\b(don vi)\b/.test(q) ? 'unit' : /\b(huong dan|cach su dung)\b/.test(q) ? 'help' : /\b(la gi|dinh nghia|y nghia)\b/.test(q) ? 'definition' : 'lookup';
    const prevParam = params.some(p => p.ma === prev.thong_so) ? prev.thong_so : null;
    const prevArea = districts.find(d => d.ma === prev.ma_quan);
    const ma = matches.length === 1 ? matches[0] : matches.length ? null : prevParam;
    const param = params.find(p => p.ma === ma);
    const area = matchesArea.length === 1 ? matchesArea[0] : matchesArea.length ? null : prevArea;
    const year = yearMatches.length ? yearMatches[yearMatches.length - 1] : validYear(prev.nam) ? prev.nam : null;
    const month = monthMatch ? Number(monthMatch[1]) : (yearMatches.length || /\b(ca nam|theo nam)\b/.test(q) ? null : Number.isInteger(prev.thang) ? prev.thang : null);
    const context = { thong_so: ma, ma_quan: area?.ma || null, nam: year, thang: month, nam_truoc: yearMatches.length ? (validYear(prev.nam) && prev.nam !== year ? prev.nam : validYear(prev.nam_truoc) ? prev.nam_truoc : null) : validYear(prev.nam_truoc) ? prev.nam_truoc : null };
    const result = (text, type, source, choices) => reply(text, type, { ngu_canh: context, ...(source ? { nguon: source } : {}), ...(choices ? { goi_y: suggestions } : {}) });
    if (/\bdu bao\b/.test(q) || (yearMatches.some(y=>y>=2026&&y<=2035) && ['trend','compare','ranking'].includes(intent))) {
      if (!param || !year || year < 2026 || year > 2035 || (month !== null && (month < 1 || month > 12))) return result('Vui lòng cung cấp thông số và năm dự báo 2026–2035; có thể chọn quận/huyện và tháng.', 'can_bo_sung');
      const file=path.join(__dirname,'..','..','data','du_bao','ket_qua_du_bao.json');
      const all=JSON.parse(fs.readFileSync(file,'utf8')).filter(r=>r.thong_so===ma);
      const value=(y,region)=>{const rows=all.filter(r=>r.nam===y&&(!region||r.ma_quan===region)&&(!month||r.thang===month));return rows.length===(month?1:12)*(region?1:districts.length)?rows.reduce((sum,r)=>sum+r.gia_tri,0)/rows.length:null;};
      const source='data/du_bao/ket_qua_du_bao.json',limit=' Năm 2026 thuộc chân trời 12 tháng đã đánh giá; 2027–2030 là ngoại suy dài hạn và 2031–2035 là ngoại suy mở rộng chỉ để tham khảo, chưa được kiểm định ở chân trời tương ứng.';
      if(intent==='ranking') {const ranked=districts.map(d=>({...d,value:value(year,d.ma)}));if(ranked.some(d=>d.value===null))return result(NO_DATA,'thieu_du_lieu');ranked.sort((a,b)=>/\bthap nhat\b/.test(q)?a.value-b.value:b.value-a.value);const d=ranked[0];return result(`${param.ten} dự báo ${year}: ${d.ten} ${/\bthap nhat\b/.test(q)?'thấp nhất':'cao nhất'}, ${format(d.value)} ${param.don_vi}.`+limit,'du_bao',source);}
      if(intent==='trend'||intent==='compare'){const years=yearMatches.length>=2?[yearMatches[0],yearMatches[1]]:[2026,year];if(years.some(y=>y<2026||y>2035))return result('Vui lòng chọn các năm dự báo từ 2026 đến 2035.','can_bo_sung');const selectedYears=intent==='trend'?Array.from({length:Math.abs(years[1]-years[0])+1},(_,i)=>Math.min(...years)+i):years;const vals=selectedYears.map(y=>({y,v:value(y,area?.ma)}));if(vals.some(x=>x.v===null))return result(NO_DATA,'thieu_du_lieu');return result(`${param.ten} ${area?.ten||'toàn TP.HCM (trung bình không trọng số 24 quận/huyện)'}, ${month?'tháng '+month+', ':''}trung bình dự báo: `+vals.map(x=>`${x.y}: ${format(x.v)}`).join('; ')+` ${param.don_vi}.`+limit,'du_bao',source);}
      if(!area)return result('Vui lòng cung cấp quận/huyện để tra cứu giá trị dự báo.','can_bo_sung');
      const v=value(year,area.ma);if(v===null)return result(NO_DATA,'thieu_du_lieu');
      return result(`Dự báo ${param.ten} tại ${area.ten}, ${month?'tháng '+month+'/':'năm '}${year}: ${format(v)} ${param.don_vi}.`+limit,'du_bao',source);
    }
    const related = matches.length || matchesArea.length || yearMatches.length || /\b(khong khi|o nhiem|bui min|thong so|tra cuu|khu vuc|thang|nam|so sanh|dien bien|phuong phap|don vi|huong dan)\b/.test(q);
    if (!related && !(/^co$/i.test(raw.trim()))) return reply(REFUSAL, 'ngoai_pham_vi');
    if (intent === 'help') return result('Chọn Bản đồ để xem phân bố, Tra cứu để chọn khu vực và thời gian, hoặc Thống kê và So sánh để xem kết quả theo kỳ.', 'huong_dan', 'Giao diện hệ thống');
    if (!param) return result('Vui lòng cung cấp một thông số: PM2.5, PM10, NO₂, CO, SO₂ hoặc O₃.', 'can_bo_sung');
    const bare = matches.length === 1 && !yearMatches.length && !matchesArea.length && /^(?:pm\s*2[.,]?\s*5|pm\s*10|no\s*2|so\s*2|co|o\s*3|ozon(?:e)?|nitrogen dioxide|carbon monoxide|sulfur dioxide|nito dioxit|cacbon monoxit|luu huynh dioxit|bui min pm\s*2[.,]?\s*5|bui pm\s*10)$/.test(q);
    if (intent === 'definition' || intent === 'source' || intent === 'method' || intent === 'unit' || bare) {
      const info = intent === 'source' ? param.nguon : intent === 'method' ? param.cong_thuc : intent === 'unit' ? param.don_vi : param.mo_ta;
      return result(info ? `${param.ten}: ${info}${intent === 'definition' || bare ? '\nĐơn vị: ' + param.don_vi + '.' : ''}` : NO_DATA, info ? 'thong_tin' : 'thieu_du_lieu', info ? 'Danh mục thông số của hệ thống' : null, !!info);
    }
    if (monthMatch && (month < 1 || month > 12) || year && !validYear(year) || yearMatches.some(y => !validYear(y))) return result(NO_DATA, 'thieu_du_lieu');
    if (/\bthang\b/.test(q) && !monthMatch && !/theo thang/.test(q)) return result('Vui lòng cung cấp tháng cần tra cứu.', 'can_bo_sung');
    if (matchesArea.length > 1 && intent !== 'compare') return result('Vui lòng chọn một khu vực.', 'can_bo_sung');
    const values = async (n, m) => (await kho.giaTriQuan(ma, n, m)).filter(r => r.gia_tri !== null && r.gia_tri !== undefined);
    if (intent === 'ranking') {
      if (!year) return result('Vui lòng cung cấp năm để xếp hạng.', 'can_bo_sung');
      const rows = (await values(year, month)).sort((a,b) => /thap nhat/.test(q) ? a.gia_tri-b.gia_tri : b.gia_tri-a.gia_tri);
      return rows.length ? result(`${param.ten} ${month ? 'tháng '+month+'/' : 'năm '}${year}: ${rows[0].ten} ${/thap nhat/.test(q) ? 'thấp nhất' : 'cao nhất'} trong các khu vực có dữ liệu, ${format(rows[0].gia_tri)} ${param.don_vi}.`, 'xep_hang', 'thong_ke_thang') : result(NO_DATA, 'thieu_du_lieu');
    }
    if (intent === 'trend') {
      if (!area) return result('Vui lòng cung cấp quận hoặc huyện để xem diễn biến.', 'can_bo_sung');
      const rows = await Promise.all([2020,2021,2022,2023,2024,2025].map(async y => ({ y, r: (await values(y, null)).find(x => x.ma === area.ma) })));
      return result(`${param.ten} tại ${area.ten}, trung bình năm:\n` + rows.map(({y,r}) => `${y}: ${r ? format(r.gia_tri)+' '+param.don_vi : 'không có dữ liệu'}`).join('\n'), 'dien_bien', 'thong_ke_thang');
    }
    if (intent === 'compare') {
      if (/\b(cac khu vuc|hai khu vuc|cac quan|hai quan)\b/.test(q) && matchesArea.length !== 2) return result('Vui lòng cung cấp hai quận hoặc huyện và năm để so sánh.', 'can_bo_sung');
      if (matchesArea.length === 2) {
        if (!year) return result('Vui lòng cung cấp năm để so sánh các khu vực.', 'can_bo_sung');
        const rows = await values(year, month), [a,b] = matchesArea.map(d => rows.find(r => r.ma === d.ma));
        return a && b ? result(`${param.ten} ${year}: ${a.ten} ${format(a.gia_tri)}; ${b.ten} ${format(b.gia_tri)} ${param.don_vi}. Chênh lệch ${format(b.gia_tri-a.gia_tri)} ${param.don_vi} (${b.ten} trừ ${a.ten}).`, 'so_sanh', 'thong_ke_thang') : result(NO_DATA, 'thieu_du_lieu');
      }
      if (!area) return result('Vui lòng cung cấp quận hoặc huyện để so sánh.', 'can_bo_sung');
      const years = yearMatches.length >= 2 ? yearMatches.slice(0,2) : [context.nam_truoc, year].filter(validYear);
      if (years.length < 2 || years[0] === years[1]) return result('Vui lòng cung cấp hai năm khác nhau để so sánh.', 'can_bo_sung');
      const rows = await Promise.all(years.map(async y => (await values(y, month)).find(r => r.ma === area.ma)));
      if (!rows[0] || !rows[1]) return result(NO_DATA, 'thieu_du_lieu');
      return result(`${param.ten} tại ${area.ten}${month ? ', tháng '+month : ''}: ${years[0]}: ${format(rows[0].gia_tri)}; ${years[1]}: ${format(rows[1].gia_tri)} ${param.don_vi}. Chênh lệch ${format(rows[1].gia_tri-rows[0].gia_tri)} ${param.don_vi} (${years[1]} trừ ${years[0]}).`, 'so_sanh', 'thong_ke_thang');
    }
    if (!area || !year) return result('Vui lòng cung cấp ' + [!area ? 'quận hoặc huyện' : '', !year ? 'năm' : ''].filter(Boolean).join(' và ') + ' để tra cứu.', 'can_bo_sung');
    const answer = kho.timTuVanTheoKy ? await kho.timTuVanTheoKy(ma, area.ma, year, month) : null;
    if (answer) return result(answer.cau_tra_loi, 'tu_van', answer.nguon);
    const row = (await values(year, month)).find(r => r.ma === area.ma);
    if (!row) return result(NO_DATA, 'thieu_du_lieu');
    return result(`${param.ten} tại ${area.ten}, ${month ? 'tháng '+month+'/' : 'trung bình năm '}${year}: ${format(row.gia_tri)} ${param.don_vi}. ${['co','no2','so2','o3'].includes(ma) ? 'Đây là mật độ cột khí vệ tinh, không phải nồng độ mặt đất.' : 'Đây là giá trị ước tính từ vệ tinh, không thay thế số đo trạm.'}`, 'thong_ke', 'thong_ke_thang');
  } catch (err) { console.error('[airbot]', err.message); return res.status(503).json({ loi: 'Không thể kết nối dữ liệu tư vấn. Vui lòng thử lại sau.' }); }
});
module.exports = router;
