import json, time, urllib.request, urllib.error, concurrent.futures
from datetime import datetime, timezone
from pathlib import Path

B = "https://fapi.binance.com"
Y = "https://api.bybit.com/v5/market"
O = "https://www.okx.com/api/v5"
TESTS = [
 ("binance","open_interest", B+"/fapi/v1/openInterest?symbol=GRTUSDT"),
 ("binance","funding", B+"/fapi/v1/fundingRate?symbol=GRTUSDT&limit=100"),
 ("binance","oi_history", B+"/futures/data/openInterestHist?symbol=GRTUSDT&period=1h&limit=168"),
 ("binance","long_short", B+"/futures/data/globalLongShortAccountRatio?symbol=GRTUSDT&period=1h&limit=24"),
 ("binance","orderbook", B+"/fapi/v1/depth?symbol=GRTUSDT&limit=100"),
 ("bybit","open_interest", Y+"/open-interest?category=linear&symbol=GRTUSDT&intervalTime=1h&limit=168"),
 ("bybit","funding", Y+"/funding/history?category=linear&symbol=GRTUSDT&limit=100"),
 ("bybit","orderbook", Y+"/orderbook?category=linear&symbol=GRTUSDT&limit=50"),
 ("okx","instrument", O+"/public/instruments?instType=SWAP&instId=GRT-USDT-SWAP"),
 ("okx","open_interest", O+"/public/open-interest?instType=SWAP&instId=GRT-USDT-SWAP"),
 ("okx","funding", O+"/public/funding-rate-history?instId=GRT-USDT-SWAP&limit=100"),
 ("okx","orderbook", O+"/market/books?instId=GRT-USDT-SWAP&sz=50"),
]
def probe(test):
    venue, metric, url = test
    start = time.monotonic()
    out = dict(venue=venue, metric=metric, url=url, checked_at=datetime.now(timezone.utc).isoformat())
    try:
        with urllib.request.urlopen(urllib.request.Request(url,headers={"User-Agent":"GRT-Research-Probe/1.0"}),timeout=15) as response:
            out["http_status"]=response.status
            raw=json.load(response)
        if venue=="bybit":
            if raw.get("retCode")!=0: raise ValueError(str(raw.get("retMsg")))
            result=raw.get("result",{})
            data=result.get("list",result)
        elif venue=="okx":
            if raw.get("code")!="0": raise ValueError(str(raw.get("msg")))
            data=raw.get("data")
        else:
            if isinstance(raw,dict) and raw.get("code",0)<0: raise ValueError(str(raw.get("msg")))
            data=raw
        rows=data if isinstance(data,list) else [data] if isinstance(data,dict) else []
        fields={"instrument":["ctVal"],"open_interest":["openInterest","oi"],"oi_history":["sumOpenInterest"],"funding":["fundingRate"],"long_short":["longShortRatio"],"orderbook":["bids","b"]}[metric]
        valid=[r for r in rows if isinstance(r,dict) and any(k in r and r[k] not in (None,"",[]) for k in fields)]
        if venue=="okx" and metric!="orderbook":
            valid=[r for r in valid if r.get("instId")=="GRT-USDT-SWAP"]
        out.update(status="data_present" if valid else "empty_or_unexpected",records=len(valid),sample=valid[:2])
        if venue=="okx":
            out["units"]={"instrument":"contract specification; ctValCcy determines denomination","open_interest":"oi: contracts; oiCcy: base currency; oiUsd: USD","funding":"fraction per funding interval, not percent","orderbook":"price: USDT; size: contracts"}[metric]
        if metric=="funding":
            out["sample_only"]=True
        times=[]
        for r in valid:
            for k in ("timestamp","fundingTime","time","ts","T"):
                try:
                    v=int(r[k])
                    if 1000000000000<=v<10000000000000: times.append(v)
                except (KeyError,ValueError,TypeError): pass
        if times:
            out["observed_from"]=datetime.fromtimestamp(min(times)/1000,timezone.utc).isoformat()
            out["observed_to"]=datetime.fromtimestamp(max(times)/1000,timezone.utc).isoformat()
    except urllib.error.HTTPError as e:
        out.update(status="http_error",http_status=e.code,error=str(e),access_class={451:"legal_restriction_response",403:"forbidden",429:"rate_limit"}.get(e.code,"other_http_error"))
    except Exception as e:
        out.update(status="error",error=str(e))
    out["latency_ms"]=round((time.monotonic()-start)*1000)
    return out

if __name__=="__main__":
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        results=list(pool.map(probe,TESTS))
    report={"schema_version":1,"symbol":"GRT","generated_at":datetime.now(timezone.utc).isoformat(),"results":results,"limitations":"Public unauthenticated probes only; data_present is not proof of completeness or free long-term access. No liquidation heatmap is measured."}
    Path("api-probe-report.json").write_text(json.dumps(report,indent=2),encoding="utf-8")
    print(json.dumps(report,indent=2))
