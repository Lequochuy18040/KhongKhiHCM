"""Build a candidate forecast from completed validation; never changes production files."""
import hashlib, json, math, os, tempfile
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
import numpy as np
from danh_gia_du_bao_v2 import scalar, shared_predictions, DATA, OUT, HORIZONS

ROOT=Path(__file__).resolve().parents[1]
HORIZON=120
def main():
    raw=DATA.read_bytes();rows=json.loads(raw);metrics=OUT/'metrics.json';metrics=metrics if metrics.exists() else ROOT/'data/du_bao/nghien_cuu/giai_doan_2/ket_qua_kiem_dinh.json';results=json.loads(metrics.read_text(encoding='utf8'))
    if len(results)!=144:raise ValueError('Evaluation incomplete; no candidate generated')
    grouped=defaultdict(dict)
    for r in rows:grouped[(r['thong_so'],r['ma_quan'])][(r['nam'],r['thang'])]=r['tb']
    predictions=[];selections=[];evaluations=[]
    for code in sorted({r['thong_so'] for r in results}):
        selected={r['ma_quan']:r for r in results if r['thong_so']==code}
        series=[(area,[grouped[(code,area)][(y,m)] for y in range(2020,2026) for m in range(1,13)]) for area in sorted(selected)]
        shared={m:shared_predictions(m,series,72,HORIZON) for m in ('random_forest_shared','xgboost_shared') if any(v['selected']==m for v in selected.values())}
        for index,(area,values) in enumerate(series):
            result=selected[area];model=result['selected'];status='validated';future=None
            try:
                if model in shared:future=shared[model][index]
                elif model=='ensemble':future=np.mean([scalar(m,values,HORIZON) for m in ('seasonal_naive','holt_winters','ets')],axis=0)
                else:future=scalar(model,values,HORIZON)
                if not np.isfinite(future).all() or any(x<0 for x in future):status='invalid_projection'
            except Exception:status='failed_refit'
            test=result['test'].get(model,{}).get('12')
            if test is None:status='test_unavailable'
            validations=[]
            for name,items in result['validation'].items():
                if name not in result['selection_score']:continue
                # Equal weight for each horizon; mean metrics from the same eligible origins.
                v={k:float(np.mean([np.mean([i[k] for i in items if i['horizon']==h and i[k] is not None]) for h in HORIZONS])) if all(any(i['horizon']==h and i[k] is not None for i in items) for h in HORIZONS) else None for k in ('mae','rmse','mase','r2','bias')}
                v['n']=len(items);validations.append({'model':name,'validation':v,'horizons':items})
            evaluations.append({'thong_so':code,'ma_quan':area,'selected':model,'validation':validations,'test':test,'test_by_model':result['test']})
            selections.append({'thong_so':code,'ma_quan':area,'status':status,'model':model,'test':test})
            if status=='validated':
                predictions.extend({'thong_so':code,'ma_quan':area,'nam':2026+i//12,'thang':i%12+1,'gia_tri':float(value),'model':model} for i,value in enumerate(future))
    metadata={'created_at':datetime.now(timezone.utc).isoformat(),'source':'data/thong_ke_thang.json','source_sha256':hashlib.sha256(raw.replace(b'\r\n',b'\n')).hexdigest(),'source_hash_method':'sha256-lf','source_rows':len(rows),'series':len(results),'prediction_rows':len(predictions),'selection_counts':dict(Counter(s['model'] for s in selections if s['status']=='validated')),'models_tested':['naive','seasonal_naive','holt','holt_winters','ets','arima','sarima','random_forest_shared','xgboost_shared','ensemble'],'validation':'Expanding origins Dec 2023, Mar/Jun/Sep 2024; horizons 1, 3, 6, 12 months are scored only when the complete horizon is within 2024. Equal weighting across horizon-specific MAE.','test':'2025 was not used for model selection; its results were already inspected in the prior study, so it is not a pristine holdout.','limitations':'One 12-month validation origin; 2027–2030 are extrapolations beyond the tested horizon. Intervals have not been calibrated and are not published. Column densities are not surface concentrations or AQI. Prophet binary blocked by Windows Application Control.','excluded':sum(s['status']!='validated' for s in selections)}
    metadata['limitations'] += ' 2031–2035 are extended long-term extrapolations for reference; a 120-month horizon was not validated. Seasonal naive repeats the observed seasonal cycle.'
    metadata['forecast_start']=2026;metadata['forecast_end']=2035;metadata['forecast_horizon_months']=HORIZON
    out=Path(os.environ.get('AIRHCM_FORECAST_CANDIDATE_DIR', Path(tempfile.gettempdir())/'airhcm_forecast_candidate'));out.mkdir(parents=True,exist_ok=True)
    for name,data in [('ket_qua_du_bao.json',predictions),('chi_so_mo_hinh.json',evaluations),('lua_chon_mo_hinh.json',selections),('thong_tin_du_bao.json',metadata)]: (out/name).write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'),allow_nan=False),encoding='utf8')
    print(json.dumps({'predictions':len(predictions),'excluded':metadata['excluded'],'models':metadata['selection_counts']}))
if __name__=='__main__':main()
