# GRT Intelligence Engine – The Graph Germany

## Ziel
Kostenlose, reproduzierbare GRT-Marktdaten als Grundlage für technische und fundamentale Analysen. Bestehende PWA bleibt unverändert bis zur geprüften Integration.

## Meilensteine
- [x] Öffentliche API-Probes für Binance, Bybit und OKX implementiert.
- [ ] CI-Live-Test und Prüfung der Antwortschemas, Zeitstempel, GRT-Instrumente und Einheiten.
- [ ] Alternative Anbieter und historische Spot-/Futures-Daten prüfen.
- [ ] Normalisiertes JSON-Archiv mit UTC-Zeitstempeln, Herkunft, Einheiten, Qualitätsstatus und Lücken.
- [ ] Orderbuch-Heatmap aus zeitlich erfassten Snapshots; keine vollständige Live-Historie behaupten.
- [ ] Liquidationsmodell mit expliziten Annahmen und Unsicherheit; keine tatsächlichen Positionen vortäuschen.
- [ ] Elliott-/Wyckoff-Hypothesenregister mit Invalidierungen und Out-of-sample-Prüfung.
- [ ] PWA und lesende JSON-Schnittstelle für Analyseberichte.

## Abnahme V1
Jede Quelle liefert überprüfbare GRT-Daten oder einen dokumentierten Fehler. HTTP 200 allein reicht nicht. Historische Reichweite zunächst nur für tatsächlich gelieferte Stichprobe angeben. Keine Schlüssel, Handelsrechte, kostenpflichtigen Dienste oder automatischen Trades. CI-Berichte als Artefakte, keine automatische Veröffentlichung von unvalidierten Marktdaten. Kostenlose Kontingente vor Dauerbetrieb prüfen.

## Betrieb
`python3 tools/api_probe.py` erzeugt `api-probe-report.json`. GitHub Actions führt die Diagnose bei relevanten Pull Requests aus. Der Workflow ist kein Dauercollector. Datenpräsenz ist noch keine vollständige Qualitätsvalidierung.

## Testprotokoll 2026-12-10 – Run 48552838750
Joblogs und ZIP-Bericht 16407699391 geprüft. 3/11 Datenantworten: OKX OI, Funding, Orderbuch. Binance 5/5 HTTP 451; Bybit 3/3 HTTP 403. Keine Umgehung von Zugriffsbeschränkungen. OKX OI 3825853 Kontrakte, oiCcy 38258530, oiUsd 570817.2676; implizit 10 GRT/Kontrakt, noch durch Instrumentenmetadaten zu bestätigen. Funding 100 Datensätze, beobachtete Spanne 2026-11-07 08:00 bis 2026-12-10 08:00 UTC, nur zwei Rohdatensätze im Artefakt. Orderbuch Zeit 13:07:47.100 UTC, Bid 0.01492, Ask 0.01493 USDT. Keine vollständige Historie oder Heatmap. Nächster Test ergänzt OKX-Instrumentenmetadaten, Einheitenkennzeichnung und Fehlerklassen. V1 noch nicht abgenommen: numerische Validierung, Zeitstempelprüfung und Kontraktabgleich offen.
