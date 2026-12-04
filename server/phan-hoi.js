function guiJson(res, ketQua) {
  if (typeof ketQua === 'string') return res.type('application/json; charset=utf-8').send(ketQua);
  return res.json(ketQua);
}

module.exports = { guiJson };
