"""Time-ordered multi-horizon model comparison; writes candidates, never production data."""
import json, math, warnings, sys, os, tempfile
from collections import defaultdict
from pathlib import Path
import numpy as np
from statsmodels.tsa.holtwinters import ExponentialSmoothing
from statsmodels.tsa.arima.model import ARIMA
from sklearn.ensemble import RandomForestRegressor
from xgboost import XGBRegressor
from huan_luyen_du_bao import forecast as baseline, metrics

warnings.filterwarnings('ignore')
ROOT=Path(__file__).resolve().parents[1]
DATA=ROOT/'data'/'thong_ke_thang.json'
OUT=Path(os.environ.get('AIRHCM_FORECAST_WORK_DIR', Path(tempfile.gettempdir())/'airhcm_forecast_evaluation'))
MODELS=['naive','seasonal_naive','holt','holt_winters','ets','arima','sarima','random_forest_shared','xgboost_shared','ensemble']
HORIZONS=[1,3,6,12]
# Expanding origins, only observations through December 2024 are scored.
ORIGINS=[48,51,54,57]

def scalar(model,history,h):
    if model in ('naive','seasonal_naive','holt'):
        return np.asarray(baseline(model,history,h),dtype=float)
    y=np.asarray(history,dtype=float)
    if model=='holt_winters':
        return np.asarray(ExponentialSmoothing(y,trend='add',seasonal='add',seasonal_periods=12,initialization_method='estimated').fit(optimized=True).forecast(h))
    if model=='ets':
        return np.asarray(ExponentialSmoothing(y,trend='add',damped_trend=True,initialization_method='estimated').fit(optimized=True).forecast(h))
    if model=='arima':
        return np.asarray(ARIMA(y,order=(1,1,0)).fit().forecast(h))
    if model=='sarima':
        return np.asarray(ARIMA(y,order=(0,1,1),seasonal_order=(0,1,0,12)).fit().forecast(h))
    raise ValueError(model)

def feature(values,t,district):
    return [values[-1],values[-3],values[-6],values[-12],math.sin(2*math.pi*(t%12)/12),math.cos(2*math.pi*(t%12)/12),district]

def shared_predictions(model,series,origin,horizon):
    X,y=[],[]
    for idx,(_,values) in enumerate(series):
        for t in range(12,origin):
            X.append(feature(values[:t],t,idx));y.append(values[t])
    estimator=(RandomForestRegressor(n_estimators=60,min_samples_leaf=3,max_features=.8,random_state=42,n_jobs=1) if model=='random_forest_shared'
               else XGBRegressor(n_estimators=80,max_depth=3,learning_rate=.05,subsample=.9,colsample_bytree=.9,random_state=42,n_jobs=1,objective='reg:squarederror'))
    estimator.fit(np.asarray(X),np.asarray(y)); histories=[list(v[:origin]) for _,v in series]; result=[[] for _ in histories]
    for t in range(origin,origin+horizon):
        predicted=estimator.predict(np.asarray([feature(v,t,i) for i,v in enumerate(histories)]))
        for i,value in enumerate(predicted):histories[i].append(float(value));result[i].append(float(value))
    return result

def score(actual,predicted,training):
    return metrics(list(actual),list(predicted),list(training))

def main():
    rows=json.loads(DATA.read_text(encoding='utf8'));grouped=defaultdict(dict)
    for row in rows:grouped[(row['thong_so'],row['ma_quan'])][(row['nam'],row['thang'])]=row['tb']
    all_results=[];OUT.mkdir(parents=True,exist_ok=True)
    for pollutant in sorted({k[0] for k in grouped}):
        series=[]
        for (code,area),data in sorted(grouped.items()):
            if code!=pollutant:continue
            values=[data.get((year,month)) for year in range(2020,2026) for month in range(1,13)]
            if len(data)!=72 or any(v is None or not math.isfinite(v) for v in values):continue
            series.append((area,values))
        val=defaultdict(lambda:defaultdict(list))
        print('Starting',pollutant,'series',len(series),flush=True)
        for origin in ORIGINS:
            hmax=min(12,60-origin)
            shared={m:shared_predictions(m,series,origin,hmax) for m in ('random_forest_shared','xgboost_shared')}
            for idx,(area,values) in enumerate(series):
                predictions={}
                for model in MODELS[:7]:
                    try: predictions[model]=scalar(model,values[:origin],hmax)
                    except Exception: pass
                for model in shared:predictions[model]=shared[model][idx]
                if all(k in predictions for k in ('seasonal_naive','holt_winters','ets')):
                    predictions['ensemble']=np.mean([predictions[k] for k in ('seasonal_naive','holt_winters','ets')],axis=0)
                for model,pred in predictions.items():
                    if len(pred)!=hmax or not np.isfinite(pred).all():continue
                    for h in HORIZONS:
                        if h<=hmax:val[area][model].append({'origin':origin,'horizon':h,**score(values[origin:origin+h],pred[:h],values[:origin])})
            print('  validation origin',origin,flush=True)
        shared={m:shared_predictions(m,series,60,12) for m in ('random_forest_shared','xgboost_shared')}
        for idx,(area,values) in enumerate(series):
            scores=val[area]
            expected={h:sum(h<=min(12,60-origin) for origin in ORIGINS) for h in HORIZONS}
            eligible={m:s for m,s in scores.items() if all(sum(x['horizon']==h for x in s)==expected[h] for h in HORIZONS)}
            if not eligible:continue
            # Equal weight per horizon; each model is compared on identical origins.
            rank={m:sum(np.mean([x['mae'] for x in s if x['horizon']==h]) for h in HORIZONS)/len(HORIZONS) for m,s in eligible.items()}
            selected=min(rank,key=rank.get)
            testpred={}
            for m in MODELS[:7]:
                try:testpred[m]=scalar(m,values[:60],12)
                except Exception:pass
            for m in shared:testpred[m]=shared[m][idx]
            if all(k in testpred for k in ('seasonal_naive','holt_winters','ets')):testpred['ensemble']=np.mean([testpred[k] for k in ('seasonal_naive','holt_winters','ets')],axis=0)
            tests={m:{str(h):score(values[60:60+h],pred[:h],values[:60]) for h in HORIZONS} for m,pred in testpred.items() if len(pred)==12 and np.isfinite(pred).all()}
            all_results.append({'thong_so':pollutant,'ma_quan':area,'selected':selected,'validation':dict(scores),'selection_score':rank,'test':tests})
        (OUT/'metrics.partial.json').write_text(json.dumps(all_results,ensure_ascii=False),encoding='utf8')
        print('Completed',pollutant,'total',len(all_results),flush=True)
    (OUT/'metrics.json').write_text(json.dumps(all_results,ensure_ascii=False),encoding='utf8')
    print('Complete:',len(all_results),'series',flush=True)

if __name__=='__main__':main()
