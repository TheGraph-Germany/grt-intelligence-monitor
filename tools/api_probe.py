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
        out.update(status="data_present" if valid else "empty_or_unexpected",records=len(valid),sample=valid if venue=="okx" else valid[:2])
        if venue=="okx":
            out["units"]={"instrument":"contract specification; ctValCcy determines denomination","open_interest":"oi: contracts; oiCcy: base currency; oiUsd: USD","funding":"fraction per funding interval, not percent","orderbook":"price: USDT; size: contracts"}[metric]
        if metric=="funding":
            out["sample_only"]=venue!="okx"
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


def validate_okx(results, now):
    from decimal import Decimal
    rows = {r["metric"]: r for r in results if r["venue"] == "okx"}
    def number(x, positive=False):
        n = Decimal(str(x))
        if not n.is_finite() or (positive and n <= 0):
            raise ValueError("invalid numeric value")
        return n
    def require(condition, message):
        if not condition:
            raise ValueError(message)
    def fresh(value, max_age):
        t = datetime.fromtimestamp(int(value)/1000, timezone.utc)
        require(-5 <= (now-t).total_seconds() <= max_age, "timestamp outside tolerance")
    def data(metric):
        return rows[metric]["sample"][0]
    factor = None
    for metric in ("instrument", "open_interest", "funding", "orderbook"):
        r = rows[metric]
        if r["status"] != "data_present":
            continue
        try:
            s = data(metric)
            if metric == "instrument":
                require(s["instId"] == "GRT-USDT-SWAP" and s["ctValCcy"] == "GRT" and s["ctType"] == "linear" and s["settleCcy"] == "USDT" and s["state"] == "live", "unexpected contract")
                require(number(s["ctMult"]) == 1, "unsupported multiplier")
                factor = number(s["ctVal"], True)
                r["grt_per_contract"] = str(factor)
            elif metric == "open_interest":
                require(factor is not None, "contract metadata unavailable")
                require(s["instId"] == "GRT-USDT-SWAP", "wrong instrument")
                require(number(s["oi"]) >= 0 and number(s["oiUsd"]) >= 0 and number(s["oi"])*factor == number(s["oiCcy"]), "OI unit mismatch")
                fresh(s["ts"], 120)
            elif metric == "funding":
                times = []
                for item in r["sample"]:
                    require(item["instId"] == "GRT-USDT-SWAP", "wrong instrument")
                    number(item["fundingRate"])
                    t = int(item["fundingTime"])
                    require(0 < t <= int(now.timestamp()*1000), "invalid funding timestamp")
                    times.append(t)
                require(len(set(times)) == len(times), "duplicate funding timestamp")
                fresh(max(times), 86400)
                require(len(times) == r["records"], "incomplete retained funding records")
            else:
                require(factor is not None, "contract metadata unavailable")
                fresh(s["ts"], 120)
                sides = {}
                for side in ("bids", "asks"):
                    levels = [(number(x[0], True), number(x[1], True)) for x in s[side]]
                    require(bool(levels), "empty book side")
                    prices = [p for p,q in levels]
                    require(len(set(prices)) == len(prices) and prices == sorted(prices, reverse=side=="bids"), "unordered or duplicate prices")
                    sides[side] = levels
                require(sides["bids"][0][0] < sides["asks"][0][0], "crossed book")
                r["grt_per_contract"] = str(factor)
            r["status"] = "validated"
        except (ValueError, KeyError, TypeError, ArithmeticError, IndexError, OverflowError) as e:
            r["status"] = "validation_failed"
            r["validation_error"] = str(e)


if __name__=="__main__":
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        results=list(pool.map(probe,TESTS))
    validate_okx(results, datetime.now(timezone.utc))
    report={"schema_version":2,"symbol":"GRT","generated_at":datetime.now(timezone.utc).isoformat(),"results":results,"limitations":"Public unauthenticated probes only; data_present is not proof of completeness or free long-term access. No liquidation heatmap is measured."}
    Path("api-probe-report.json").write_text(json.dumps(report,indent=2),encoding="utf-8")
    print(json.dumps(report,indent=2))
