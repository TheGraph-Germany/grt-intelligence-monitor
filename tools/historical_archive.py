"""Normalize completed Coinbase and OKX spot candles; bounded deterministic archive."""
import json
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
from pathlib import Path
import sys

STEP = 3600
LIMIT = 2160  # 90 days of hourly records per source/pair

def number(x):
    d = Decimal(str(x))
    if not d.is_finite() or d < 0:
        raise ValueError("invalid numeric value")
    return str(d.normalize())

def utc(t):
    return datetime.fromtimestamp(t, timezone.utc).isoformat()

def normalize(report, previous=None):
    records = {}
    for r in (previous or {}).get("records", []):
        records[(r["venue"], r["pair"], r["timestamp"])] = r
    derivatives = {(r["metric"],r["timestamp"]):r for r in (previous or {}).get("derivatives",[])}
    sources = []
    for s in report["results"]:
        venue, pair = s["venue"], s["pair"]
        status = dict(venue=venue, pair=pair, metric=s["metric"], source=s["url"], status=s["status"], accepted=0, rejected=0, incomplete=0)
        sources.append(status)
        if s["status"] == "candidate_data" and venue == "okx" and s["metric"] in {"funding","aggregate_oi"}:
            metric=s["metric"]
            cutoff=datetime.fromisoformat(s["checked_at"]).timestamp()
            for row in s["raw"]["data"]:
                try:
                    ms=int(row["fundingTime"] if metric=="funding" else row[0])
                    if ms % 1000 or not 0 < ms/1000 <= cutoff: raise ValueError("timestamp")
                    if metric=="funding":
                        if row["instId"] != "GRT-USDT-SWAP": raise ValueError("instrument")
                        rate=Decimal(row["realizedRate"])
                        if not rate.is_finite(): raise ValueError("rate")
                        values=dict(value=str(rate.normalize()),unit="fraction",market="swap")
                    else:
                        if ms % 3600000: raise ValueError("interval")
                        values=dict(value=number(row[1]),unit="unverified",market="aggregate_contracts",reported_volume=number(row[2]),volume_unit="unverified")
                    item=dict(metric=metric,venue=venue,pair=pair,timestamp=utc(ms/1000),source=s["url"],**values)
                    key=(metric,item["timestamp"])
                    if key in derivatives and derivatives[key]!=item:
                        status["rejected"]+=1
                        continue
                    derivatives[key]=item
                    status["accepted"]+=1
                except (ValueError,TypeError,KeyError,IndexError,InvalidOperation,OverflowError,OSError):
                    status["rejected"]+=1
            status["status"]=("unit_unverified" if metric=="aggregate_oi" else "validated_sample") if status["accepted"] else "no_valid_rows"
            continue
        if s["status"] != "candidate_data" or s["metric"] != "spot_ohlcv":
            continue
        if (venue,pair) not in {("coinbase","GRT/USD"),("okx","GRT/USDT"),("kraken","GRT/USD")}:
            status["status"] = "normalizer_pending"
            continue
        cutoff = datetime.fromisoformat(s["checked_at"]).timestamp()
        rows = s["raw"] if venue == "coinbase" else s["raw"]["result"]["GRTUSD"][:-1] if venue == "kraken" else s["raw"]["data"]
        if venue == "kraken": status["incomplete"] += 1
        for row in rows:
            try:
                if venue == "coinbase":
                    t, low, high, op, close, volume = row
                    t = int(t)
                elif venue == "kraken":
                    t, op, high, low, close, _, volume, _ = row
                    t = int(t)
                else:
                    t, op, high, low, close, volume, _, _, confirmed = row
                    t = int(t)
                    if t % 1000: raise ValueError("fractional timestamp")
                    t //= 1000
                    if confirmed != "1":
                        status["incomplete"] += 1
                        continue
                if t <= 0 or t % STEP or t > cutoff: raise ValueError("invalid timestamp")
                if t + STEP > cutoff:
                    status["incomplete"] += 1
                    continue
                op,high,low,close,volume = map(number,(op,high,low,close,volume))
                if Decimal(low) <= 0 or not Decimal(low) <= min(Decimal(op),Decimal(close)) <= max(Decimal(op),Decimal(close)) <= Decimal(high):
                    raise ValueError("invalid OHLC")
                r = dict(venue=venue,pair=pair,market="spot",interval_seconds=STEP,timestamp=utc(t),open=op,high=high,low=low,close=close,volume=volume,volume_unit="GRT",price_unit=pair.split("/")[1],source=s["url"])
                key=(venue,pair,r["timestamp"])
                if key in records and records[key] != r:
                    status["rejected"] += 1
                    continue
                records[key]=r
                status["accepted"] += 1
            except (ValueError,TypeError,InvalidOperation,OverflowError,OSError):
                status["rejected"] += 1
        status["status"]="validated_sample" if status["accepted"] else "no_valid_rows"
    groups={}
    for key,r in sorted(records.items()):
        groups.setdefault(key[:2],[]).append(r)
    kept=[]; gaps=[]
    for (venue,pair),rows in sorted(groups.items()):
        rows=rows[-LIMIT:]
        kept.extend(rows)
        for a,b in zip(rows,rows[1:]):
            delta=int((datetime.fromisoformat(b["timestamp"])-datetime.fromisoformat(a["timestamp"])).total_seconds())
            if delta>STEP:
                gaps.append(dict(venue=venue,pair=pair,after=a["timestamp"],before=b["timestamp"],missing=delta//STEP-1))
    derived=[]; derivative_gaps=[]
    for metric in ("funding","aggregate_oi"):
        series=[r for (m,t),r in sorted(derivatives.items()) if m==metric][-LIMIT:]
        derived.extend(series)
        expected=3600 if metric=="aggregate_oi" else 28800
        for a,b in zip(series,series[1:]):
            delta=int((datetime.fromisoformat(b["timestamp"])-datetime.fromisoformat(a["timestamp"])).total_seconds())
            if delta != expected:
                derivative_gaps.append(dict(metric=metric,after=a["timestamp"],before=b["timestamp"],observed_seconds=delta,reference_seconds=expected,status="gap" if metric=="aggregate_oi" else "cadence_deviation_unverified"))
    return dict(schema_version=1,records=kept,derivatives=derived,derivative_gaps=derivative_gaps,gaps=gaps,sources=sources,limit_per_series=LIMIT)

if __name__=="__main__":
    report=Path(sys.argv[1] if len(sys.argv)>1 else "historical-probe-report.json")
    output=Path(sys.argv[2] if len(sys.argv)>2 else "historical-archive.json")
    previous=json.loads(output.read_text()) if output.exists() else None
    archive=normalize(json.loads(report.read_text()),previous)
    output.write_text(json.dumps(archive,indent=2,sort_keys=True)+"\n")
    print("Archived",len(archive["records"]),"spot candles;",len(archive["gaps"]),"gap ranges")
    if not archive["records"]: sys.exit("No validated spot records")
