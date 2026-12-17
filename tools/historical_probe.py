"""Bounded public historical endpoint discovery; no credentials or retries."""
import json
import urllib.request
import urllib.error
from datetime import datetime, timezone
from pathlib import Path

TESTS = [
 ("coinbase","GRT/USD","spot_ohlcv","https://api.exchange.coinbase.com/products/GRT-USD/candles?granularity=3600"),
 ("kraken","GRT/USD","spot_ohlcv","https://api.kraken.com/0/public/OHLC?pair=GRTUSD&interval=60"),
 ("kraken","GRT/USDT","spot_ohlcv","https://api.kraken.com/0/public/OHLC?pair=GRTUSDT&interval=60"),
 ("okx","GRT/USDT","spot_ohlcv","https://www.okx.com/api/v5/market/history-candles?instId=GRT-USDT&bar=1H&limit=100"),
 ("okx","GRT-USDT-SWAP","funding","https://www.okx.com/api/v5/public/funding-rate-history?instId=GRT-USDT-SWAP&limit=100"),
 ("okx","GRT","aggregate_oi","https://www.okx.com/api/v5/rubik/stat/contracts/open-interest-volume?ccy=GRT&period=1H"),
]
def probe(test):
    venue,pair,metric,url=test
    result=dict(venue=venue,pair=pair,metric=metric,url=url,checked_at=datetime.now(timezone.utc).isoformat())
    try:
        with urllib.request.urlopen(urllib.request.Request(url,headers={"User-Agent":"GRT-Research-Probe/1.1"}),timeout=15) as response:
            result["http_status"]=response.status
            raw=response.read(2_000_001)
        if len(raw)>2_000_000: raise ValueError("response exceeds bound")
        data=json.loads(raw)
        result["raw"]=data
        if venue=="okx":
            if data.get("code")!="0": raise ValueError("provider error")
            rows=data.get("data")
        elif venue=="kraken":
            if data.get("error"): raise ValueError("provider error")
            pairs={k:v for k,v in data["result"].items() if k!="last"}
            if len(pairs)!=1: raise ValueError("unexpected pair count")
            result["returned_pair"]=next(iter(pairs))
            rows=next(iter(pairs.values()))
        else: rows=data
        result["status"]="candidate_data" if isinstance(rows,list) and rows else "empty_or_unexpected"
        result["records"]=len(rows) if isinstance(rows,list) else 0
    except urllib.error.HTTPError as e:
        result.update(status="http_error",http_status=e.code)
    except (ValueError,TypeError,KeyError,OSError) as e:
        result.update(status="error",error=str(e))
    return result

if __name__=="__main__":
    results=[probe(t) for t in TESTS]
    Path("historical-probe-report.json").write_text(json.dumps({"schema_version":1,"results":results},indent=2),encoding="utf-8")
    for r in results:
        print(json.dumps({k:v for k,v in r.items() if k!="raw"}))
