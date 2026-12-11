"""Synthetic fixtures only: test archive invariants, not live market data."""
import unittest
from historical_archive import normalize, LIMIT

def report(rows):
    return {"results":[dict(venue="coinbase",pair="GRT/USD",metric="spot_ohlcv",url="fixture",status="candidate_data",checked_at="2026-01-02T00:00:00+00:00",raw=rows)]}

class ArchiveTests(unittest.TestCase):
    def test_gap_duplicate_invalid_and_open(self):
        t=1767225600
        row=[t,1,3,2,2,5]
        r=report([row,row,[t+7200,1,3,2,2,5],[t+3600,3,1,2,2,5],[t+82800,1,3,2,2,-1],[t+86400,1,3,2,2,5]])
        a=normalize(r)
        self.assertEqual(len(a["records"]),2)
        self.assertEqual(a["gaps"][0]["missing"],1)
        self.assertEqual(a["sources"][0]["rejected"],2)
        self.assertEqual(a["sources"][0]["incomplete"],1)
        self.assertEqual(a,normalize(r,a))
    def test_derivative_gap(self):
        t=1767225600000
        s=dict(venue="okx",pair="GRT",metric="aggregate_oi",url="fixture",status="candidate_data",checked_at="2026-01-02T00:00:00+00:00",raw={"data":[[str(t),"10","2"],[str(t+7200000),"11","3"]]})
        a=normalize({"results":[s]})
        self.assertEqual(len(a["derivatives"]),2)
        self.assertEqual(a["derivative_gaps"][0]["observed_seconds"],7200)
        self.assertEqual(a["derivatives"][0]["unit"],"unverified")
    def test_retention(self):
        t=1767225600
        r=report([[t-i*3600,1,3,2,2,5] for i in range(LIMIT+10)])
        self.assertEqual(len(normalize(r)["records"]),LIMIT)

if __name__=="__main__":
    unittest.main()
