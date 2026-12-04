const {test}=require('node:test');
const assert=require('node:assert/strict');
const {metrics,predict,evaluate}=require('../scripts/danh-gia-airforecast');
test('không biến dữ liệu thiếu thành 0',()=>{assert.deepEqual(predict('seasonal_naive',Array(11).fill(2).concat(null)).slice(-1),[null]);assert.equal(metrics([null],[0],[0]),null);});
test('MAE, RMSE và MASE theo dữ liệu kiểm định',()=>{const m=metrics([2,4],[1,6],Array(12).fill(1).concat(Array(12).fill(2)));assert.equal(m.n,2);assert.equal(m.mae,1.5);assert.equal(m.rmse,Math.sqrt(2.5));assert.equal(m.mase,1.5);});
test('thiếu năm kiểm thử không công bố kết quả',()=>assert.equal(evaluate([]).status,'khong_du_du_lieu'));
