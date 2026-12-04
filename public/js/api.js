(function () {
  const API_BASE = window.API_BASE || (location.protocol === 'file:' ? 'http://localhost:3000/api' : '/api');
  const TOKEN_KEY = 'khk_token';
  const NAME_KEY = 'khk_ho_ten';

  function buildUrl(path, params) {
    const url = API_BASE + path;
    if (!params) return url;
    const qs = new URLSearchParams();
    Object.keys(params).forEach((k) => {
      const v = params[k];
      if (v !== undefined && v !== null && v !== '') qs.append(k, v);
    });
    const s = qs.toString();
    return s ? url + '?' + s : url;
  }

  function readToken() {
    try { return localStorage.getItem(TOKEN_KEY); } catch (e) { return null; }
  }

  async function request(method, path, { params, body, auth, raw } = {}) {
    const headers = {};
    let payload;
    if (body instanceof FormData) {
      payload = body;
    } else if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    if (auth) {
      const t = readToken();
      if (t) headers.Authorization = 'Bearer ' + t;
    }
    let res;
    try {
      res = await fetch(buildUrl(path, params), { method, headers, body: payload });
    } catch (e) {
      const err = new Error('Không kết nối được máy chủ API. Kiểm tra server tại cổng 3000.');
      err.network = true;
      throw err;
    }
    if (raw) {
      if (!res.ok) throw new Error('Yêu cầu thất bại (' + res.status + ')');
      return res;
    }
    const text = await res.text();
    let data = null;
    if (text) {
      try { data = JSON.parse(text); } catch (e) { data = text; }
    }
    if (!res.ok) {
      const msg = (data && data.loi) || 'Yêu cầu thất bại (' + res.status + ')';
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  const cache = new Map();
  function cached(path, params) {
    const key = buildUrl(path, params);
    if (!cache.has(key)) {
      cache.set(key, request('GET', path, { params }).catch((e) => { cache.delete(key); throw e; }));
    }
    return cache.get(key);
  }

  const nf = {};
  function numFmt(d) {
    if (!nf[d]) nf[d] = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: d, maximumFractionDigits: d });
    return nf[d];
  }
  function autoDigits(v) {
    const a = Math.abs(v);
    if (a >= 1000) return 0;
    if (a >= 100) return 1;
    if (a >= 10) return 1;
    if (a >= 1) return 2;
    return 3;
  }

  const fmt = {
    num(v, digits) {
      if (v === null || v === undefined || v === '' || Number.isNaN(Number(v))) return '–';
      const n = Number(v);
      return numFmt(digits === undefined ? autoDigits(n) : digits).format(n);
    },
    int(v) { return fmt.num(v, 0); },
    pct(v, digits = 1, signed = false) {
      if (v === null || v === undefined || Number.isNaN(Number(v))) return '–';
      const n = Number(v);
      const s = numFmt(digits).format(Math.abs(n));
      if (!signed) return numFmt(digits).format(n) + '%';
      if (n > 0) return '+' + s + '%';
      if (n < 0) return '−' + s + '%';
      return s + '%';
    },
    signed(v, digits) {
      if (v === null || v === undefined || Number.isNaN(Number(v))) return '–';
      const n = Number(v);
      const s = fmt.num(Math.abs(n), digits);
      if (n > 0) return '+' + s;
      if (n < 0) return '−' + s;
      return s;
    },
    month(m) { return 'Tháng ' + m; },
    monthShort(m) { return 'T' + m; },
    ym(nam, thang) { return String(thang).padStart(2, '0') + '/' + nam; },
    coord(v) { return Number(v).toFixed(4).replace('.', ','); }
  };

  window.API = {
    base: API_BASE,
    url: buildUrl,
    get: (path, params) => request('GET', path, { params }),
    cached,
    post: (path, body, auth = true) => request('POST', path, { body, auth }),
    put: (path, body) => request('PUT', path, { body, auth: true }),
    del: (path) => request('DELETE', path, { auth: true }),
    upload: (path, formData) => request('POST', path, { body: formData, auth: true }),
    authGet: (path, params) => request('GET', path, { params, auth: true }),
    token: {
      get: readToken,
      set(t, name) {
        try { localStorage.setItem(TOKEN_KEY, t); if (name) localStorage.setItem(NAME_KEY, name); } catch (e) {}
      },
      name() { try { return localStorage.getItem(NAME_KEY) || ''; } catch (e) { return ''; } },
      clear() { try { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(NAME_KEY); } catch (e) {} }
    }
  };
  window.fmt = fmt;
})();
