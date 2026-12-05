"""Train and evaluate per-series forecasts without modifying historical data."""
import hashlib
import json
import math
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'data' / 'thong_ke_thang.json'
OUT = ROOT / 'data' / 'du_bao'
MODELS = ('naive', 'seasonal_naive', 'holt')

def forecast(model, history, horizon):
    if model == 'naive':
        return [history[-1]] * horizon
    if model == 'seasonal_naive':
        return [history[-12 + i % 12] for i in range(horizon)]
    level, trend = history[0], history[1] - history[0]
    for value in history[1:]:
        previous = level
        level = .3 * value + .7 * (level + trend)
        trend = .1 * (level - previous) + .9 * trend
    return [level + (i + 1) * trend for i in range(horizon)]

def metrics(actual, predicted, training):
    errors = [p - a for a, p in zip(actual, predicted)]
    mae = sum(abs(e) for e in errors) / len(errors)
    denominator = sum(abs(training[i] - training[i-12]) for i in range(12, len(training))) / (len(training)-12)
    mean = sum(actual) / len(actual)
    total = sum((v-mean)**2 for v in actual)
    return {'n': len(errors), 'mae': mae, 'rmse': math.sqrt(sum(e*e for e in errors)/len(errors)),
            'mase': mae / denominator if denominator else None,
            'r2': 1 - sum(e*e for e in errors)/total if total else None,
            'bias': sum(errors)/len(errors)}

def main():
    raw = SOURCE.read_bytes()
    rows = json.loads(raw)
    series = defaultdict(dict)
    for row in rows:
        series[(row['thong_so'], row['ma_quan'])][(row['nam'], row['thang'])] = row['tb']
    predictions, evaluations, selections = [], [], []
    for (pollutant, district), indexed in sorted(series.items()):
        seq = [indexed.get((y,m)) for y in range(2020,2026) for m in range(1,13)]
        if len(indexed) != 72 or any(not isinstance(v,(int,float)) or not math.isfinite(v) for v in seq):
            selections.append({'thong_so':pollutant,'ma_quan':district,'status':'insufficient_data'})
            continue
        candidates = []
        for model in MODELS:
            rolling = [forecast(model, seq[:48+i], 1)[0] for i in range(12)]
            candidates.append({'model':model,'validation':metrics(seq[48:60],rolling,seq[:48])})
        chosen = min(candidates, key=lambda m:m['validation']['mae'])['model']
        test = metrics(seq[60:72], forecast(chosen,seq[:60],12), seq[:60])
        future = forecast(chosen,seq,60)
        status = 'validated' if all(math.isfinite(x) and x >= 0 for x in future) else 'invalid_projection'
        selections.append({'thong_so':pollutant,'ma_quan':district,'status':status,'model':chosen,'test':test})
        evaluations.append({'thong_so':pollutant,'ma_quan':district,'selected':chosen,'validation':candidates,'test':test})
        if status != 'validated':
            continue
        for i,value in enumerate(future):
            predictions.append({'thong_so':pollutant,'ma_quan':district,'nam':2026+i//12,'thang':1+i%12,'gia_tri':value,'model':chosen})
    metadata = {'created_at':datetime.now(timezone.utc).isoformat(),'source':'data/thong_ke_thang.json',
                'source_sha256':hashlib.sha256(raw.replace(b'\r\n',b'\n')).hexdigest(),'source_hash_method':'sha256-lf','source_rows':len(rows),'series':len(series),
                'prediction_rows':len(predictions),'models_tested':list(MODELS),
                'model_notes':'Naive, seasonal naive and additive Holt with fixed alpha=0.3, beta=0.1. Other requested models unavailable in the local Python environment.',
                'validation':'Rolling-origin one-step forecasts during 2024; origin moves monthly and uses only earlier observations.',
                'test':'Independent 12-step forecast for 2025 from data through December 2024; model selected using 2024 only.',
                'final_fit':'Refit selected model using 2020–2025, forecast 60 months.',
                'limitations':'2026 is a forecast; 2027–2030 are long-range extrapolations, not independently validated at these horizons. Satellite-derived estimates or column densities; not AQI or ground-level gas concentrations. No prediction intervals are claimed.',
                'selection_counts':dict(Counter(x.get('model') for x in selections if x['status']=='validated'))}
    OUT.mkdir(parents=True,exist_ok=True)
    for name,data in [('ket_qua_du_bao.json',predictions),('chi_so_mo_hinh.json',evaluations),('lua_chon_mo_hinh.json',selections),('thong_tin_du_bao.json',metadata)]:
        (OUT/name).write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),encoding='utf8')
    print(json.dumps({'rows':len(predictions),'selection':metadata['selection_counts'],'excluded':sum(s['status']!='validated' for s in selections)}))

if __name__ == '__main__':
    main()
