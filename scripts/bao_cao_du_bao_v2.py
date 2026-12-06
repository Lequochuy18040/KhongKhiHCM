"""Compare the fixed 2025 test scores with stage 1 and seasonal-naive baselines."""
import json, statistics
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
old=json.loads((ROOT/'data/du_bao/nghien_cuu/giai_doan_1/chi_so_mo_hinh.json').read_text(encoding='utf8'))
new=json.loads((ROOT/'data/du_bao/chi_so_mo_hinh.json').read_text(encoding='utf8'))
baseline={(r['thong_so'],r['ma_quan']):r for r in old}
details=[]
for r in new:
    prev=baseline[(r['thong_so'],r['ma_quan'])]['test'];test=r['test'];season=r['test_by_model']['seasonal_naive']['12']
    details.append({'thong_so':r['thong_so'],'ma_quan':r['ma_quan'],'selected':r['selected'],'old_test':prev,'new_test':test,'seasonal_naive_test':season,'mase_over_one':test['mase'] is not None and test['mase']>1})
summary={}
for code in sorted({r['thong_so'] for r in details}):
    group=[r for r in details if r['thong_so']==code];old_mae=[r['old_test']['mae'] for r in group];new_mae=[r['new_test']['mae'] for r in group];season=[r['seasonal_naive_test']['mae'] for r in group]
    summary[code]={'n':len(group),'old_median_mae':statistics.median(old_mae),'new_median_mae':statistics.median(new_mae),'seasonal_naive_median_mae':statistics.median(season),'pooled_mae_improvement_vs_seasonal_percent':(1-sum(new_mae)/sum(season))*100 if sum(season) else None,'mase_above_one':sum(r['mase_over_one'] for r in group),'improved_vs_seasonal_count':sum(a<b for a,b in zip(new_mae,season))}
report={'method':'2025 12-step test; the test was viewed in stage 1. MASE > 1 is a warning, not a claim of statistical significance.','summary':summary,'series':details}
(ROOT/'data/du_bao/so_sanh_mo_hinh.json').write_text(json.dumps(report,ensure_ascii=False,separators=(',',':'),allow_nan=False),encoding='utf8')
print('Comparison saved for',len(details),'series')
