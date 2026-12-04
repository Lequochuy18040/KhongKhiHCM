// Chỉ thay lưới khi cơ sở dữ liệu chưa có giá trị lưới nào.
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });
const dir = path.join(__dirname, '..', 'data');
const read = (name) => JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
async function main() {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query('LOCK TABLE o_luoi, gia_tri_luoi_nam, gia_tri_luoi_thang IN ACCESS EXCLUSIVE MODE');
    const check = await client.query('SELECT (SELECT count(*) FROM gia_tri_luoi_nam) + (SELECT count(*) FROM gia_tri_luoi_thang) AS n');
    if (Number(check.rows[0].n)) throw new Error('Cơ sở dữ liệu đã có giá trị lưới; dừng để tránh ghi đè.');
    const cells = read('luoi.geojson').features;
    await client.query('DELETE FROM o_luoi');
    for (const f of cells) await client.query('INSERT INTO o_luoi (id, ma_quan, geom) VALUES ($1, $2, ST_SetSRID(ST_GeomFromGeoJSON($3), 4326))', [f.properties.id, f.properties.ma_quan, JSON.stringify(f.geometry)]);
    for (const [file, table, monthly] of [['luoi_gia_tri_nam.json', 'gia_tri_luoi_nam', false], ['luoi_gia_tri_thang.json', 'gia_tri_luoi_thang', true]]) {
      const rows = [];
      for (const [parameter, periods] of Object.entries(read(file))) for (const [period, values] of Object.entries(periods)) {
        const [year, month] = period.split('-').map(Number);
        values.forEach((v, i) => { if (v !== null) rows.push([cells[i].properties.id, parameter, year, month, v]); });
      }
      for (let i = 0; i < rows.length; i += 5000) {
        const batch = rows.slice(i, i + 5000);
        const args = [batch.map(r => r[0]), batch.map(r => r[1]), batch.map(r => r[2])];
        if (monthly) args.push(batch.map(r => r[3]));
        args.push(batch.map(r => r[4]));
        const columns = monthly ? 'o_luoi_id, thong_so, nam, thang, gia_tri' : 'o_luoi_id, thong_so, nam, gia_tri';
        const types = monthly ? '$1::int[], $2::varchar[], $3::smallint[], $4::smallint[], $5::float8[]' : '$1::int[], $2::varchar[], $3::smallint[], $4::float8[]';
        await client.query(`INSERT INTO ${table} (${columns}) SELECT * FROM UNNEST(${types})`, args);
      }
    }
    await client.query('COMMIT');
    console.log(`Đã nạp ${cells.length} ô lưới và giá trị mẫu vào PostGIS.`);
  } catch (e) { await client.query('ROLLBACK'); throw e; }
  finally { await client.end(); }
}
main().catch((e) => { console.error(e.message); process.exitCode = 1; });
