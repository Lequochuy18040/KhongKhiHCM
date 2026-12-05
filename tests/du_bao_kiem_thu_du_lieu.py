"""Read-only checks for the published forecast and its time-ordered features."""
import hashlib, json, math, sys
from collections import Counter, defaultdict
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from huan_luyen_du_bao import metrics
from danh_gia_du_bao_v2 import feature, shared_predictions

read=lambda name:json.loads((ROOT/name).read_text(encoding='utf8'))
history=read('data/thong_ke_thang.json'); predictions=read('data/du_bao/ket_qua_du_bao.json'); metadata=read('data/du_bao/thong_tin_du_bao.json');selection=read('data/du_bao/lua_chon_mo_hinh.json');evaluations=read('data/du_bao/chi_so_mo_hinh.json')
districts={f['properties']['ma'] for f in read('data/ranh_gioi.geojson')['features']};codes={'pm25','pm10','no2','co','so2','o3'}
assert len(history)==10368 and len(districts)==24 and len(selection)==len(evaluations)==144 and len(predictions)==17280
source=(ROOT/'data/thong_ke_thang.json').read_bytes().replace(b'\r\n',b'\n')
hashes=[hashlib.sha256(source).hexdigest()]
if not metadata.get('source_hash_method'): hashes.append(hashlib.sha256(source.replace(b'\n',b'\r\n')).hexdigest())
assert metadata['source_sha256'] in hashes
keys=[(r['thong_so'],r['ma_quan'],r['nam'],r['thang']) for r in predictions]
assert len(set(keys))==len(keys) and set(keys)=={(c,d,y,m) for c in codes for d in districts for y in range(2026,2036) for m in range(1,13)}
assert all(math.isfinite(r['gia_tri']) and r['gia_tri']>=0 for r in predictions)
assert all(s['status']=='validated' for s in selection)
out=metrics([2,4,6],[3,2,6],list(range(24)))
assert math.isclose(out['mae'],1) and math.isclose(out['rmse'],math.sqrt(5/3)) and math.isclose(out['mase'],1/12) and math.isclose(out['bias'],-1/3) and math.isclose(out['r2'],.375)
series=defaultdict(dict)
for r in history:series[(r['thong_so'],r['ma_quan'])][(r['nam'],r['thang'])]=r['tb']
sample=[(d,[series[('pm25',d)][(y,m)] for y in range(2020,2026) for m in range(1,13)]) for d in sorted(districts)]
perturbed=[(d,arr[:48]+[v+99999 for v in arr[48:]]) for d,arr in sample]
assert feature(sample[0][1][:48],48,0)==feature(perturbed[0][1][:48],48,0)
for model in ('random_forest_shared','xgboost_shared'):
    one=shared_predictions(model,sample,48,3);two=shared_predictions(model,perturbed,48,3)
    assert all(math.isclose(a,b,rel_tol=1e-12,abs_tol=1e-12) for x,y in zip(one,two) for a,b in zip(x,y)),model
for r in evaluations:
    candidates=r['validation'];selected=next(x for x in candidates if x['model']==r['selected'])
    assert len(candidates)==10 and selected['validation']['mae']<=min(x['validation']['mae'] for x in candidates)+1e-10
    assert set(r['test_by_model'])=={x['model'] for x in candidates}
    for candidate in r['validation']:
        assert candidate['validation']['rmse']+1e-10>=candidate['validation']['mae']>=0
        for x in candidate['horizons']:
            assert x['origin'] in (48,51,54,57) and x['origin']+x['horizon']<=60
            assert x['rmse']+1e-10>=x['mae']>=0
        for horizon in ('1','3','6','12'):
            t=r['test_by_model'][candidate['model']][horizon]
            assert t['n']==int(horizon) and t['rmse']+1e-10>=t['mae']>=0
groups=defaultdict(list)
for r in predictions:groups[(r['thong_so'],r['ma_quan'])].append(r['gia_tri'])
repeated=[k for k,v in groups.items() if all(math.isclose(v[i],v[i+12],rel_tol=0,abs_tol=1e-8) for i in range(len(v)-12))]
models={ (s['thong_so'],s['ma_quan']):s['model'] for s in selection}
print(json.dumps({'source_rows':len(history),'series':len(groups),'forecast_rows':len(predictions),'negative':0,'duplicates':0,'repeated_year_series':len(repeated),'repeated_models':dict(Counter(models[k] for k in repeated)),'checks':'PASS'},ensure_ascii=False))
