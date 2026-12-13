# GRT Intelligence Engine – The Graph Germany

## Ziel
Kostenlose, reproduzierbare GRT-Marktdaten als Grundlage für technische und fundamentale Analysen. Bestehende PWA bleibt unverändert bis zur geprüften Integration.

## Meilensteine
- [x] Öffentliche API-Probes für Binance, Bybit und OKX implementiert.
- [x] CI-Live-Test und Prüfung der Antwortschemas, Zeitstempel, GRT-Instrumente und Einheiten (OKX; andere Anbieter mit dokumentiertem HTTP-Fehler).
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

## Testprotokoll 2026-12-10 – Runs 48561004284 und 48561035705
Beide Joblogs und ZIP-Artefakte 16413001607 und 16412189753 geprüft. Je 4/12 Datenantworten; Binance 451 (5), Bybit 403 (3). OKX bestätigt ctVal=10 GRT, ctMult=1, linear, USDT settlement. Run 3: OI 3823855 Kontrakte = 38238550 GRT, 570136.7805 USD; 13:52:02.086 UTC. Book 50 Levels je Seite, Bid 0.01491, Ask 0.01492, 13:52:02.254 UTC. Funding weiterhin 100 gemeldet, nur 2 gespeichert. Schema 2 ergänzt numerische Prüfung, vollständige OKX-Funding-Stichprobe, Zeitgrenzen (120s Snapshot, 24h Funding, 5s Zukunftstoleranz Snapshot), OI-Kontraktabgleich und Book-Sortierung. Grenzen sind vorläufige Diagnoseparameter, keine Börsen-SLA. CI für neue Validierung ausstehend; V1 noch nicht abgenommen. Keine weiteren Anbieter vor Abschluss dieser Prüfung.

## V1-Abnahme 2026-12-10 – Runs 48572991007 und 48573015377
Joblogs und vollständige ZIP-Artefakte 16418132913 und 16418128002 geprüft. Beide CI erfolgreich; je 4/12 validiert (OKX), 5 Binance HTTP 451, 3 Bybit HTTP 403. Run 5 Schema 2, 14:52:02 UTC: GRT-USDT-SWAP linear, ctVal 10 GRT, ctMult 1, USDT settlement, live; OI 3834896 Kontrakte = 38348960 GRT, 569865.5456 USD; Zeit 14:52:02.053 UTC. Orderbuch 14:52:02.259 UTC, 50 Levels je Seite, Bid 0.01485 (313 Kontrakte), Ask 0.01487 (420 Kontrakte). Funding 100 vollständig gespeicherte eindeutige Datensätze, 99 Intervalle à 8h, 2026-11-07 08:00 bis 2026-12-10 08:00 UTC; letzter Satz -0.0001847493049859 als Bruch. Snapshot-Zeitstempel unter 1s vor Berichtserstellung. ZIP SHA256 Run 5 stimmt mit GitHub-Metadaten überein. V1-Abnahmekriterium für Diagnose erfüllt: jede Quelle validierte Daten oder dokumentierter Fehler. Kein Nachweis der langfristigen Verfügbarkeit, keine vollständige Marktdeckung, keine Live-Heatmap; OKX-Orderbuch Instrument aus Anfrage-URL, nicht unabhängig im Antwortkörper bestätigt. Artefakte 7 Tage verfügbar. Entwicklungsstopp vor V1.1; nächste Freigabe: alternative öffentliche Quellen, historische Spot-/Futures-Daten und normalisiertes Archiv, kostenlose Kontingente prüfen. Kein Merge, keine Produktionsänderung.

## V1.1 – Historical Data Engine: Freigabe 2026-12-10
Andy hat V1.1 freigegeben. Zuerst öffentliche Spot-OHLCV-Endpunkte für GRT/USD und GRT/USDT prüfen (Kandidaten Kraken, Coinbase, OKX; Verfügbarkeit nicht vorausgesetzt). UTC, Quelle, Paar, Marktart, Intervall und Volumeneinheit explizit speichern; offene Kerzen markieren oder ausschließen. Historische Funding- und OI-Daten getrennt von Spotdaten erfassen, tatsächliche Reichweite dokumentieren. Archivimport deterministisch und idempotent, Lücken sichtbar, keine künstlichen Kerzen, Speicher begrenzen. Abnahme: mindestens eine validierte historische Spotquelle, reproduzierbarer Archivimport mit Deduplizierung und Lückenprüfung, verfügbare Derivatehistorie mit dokumentierten Grenzen, erfolgreiche CI und Dokumentation; fehlende Paare explizit ausweisen. Keine kostenpflichtigen Dienste, kein Merge, keine Produktionsänderung. Bei Abnahme Entwicklungsstopp vor V1.2.

## V1.1 – Abnahmeprotokoll 2026-12-11
Run 48854001621 erfolgreich: drei synthetische Regressionstests und byteidentischer Wiederimport. ZIP 16559812251 lokal geprüft, CRC fehlerfrei, SHA256 eac5e7b89eecfeadbe03d68ddd39c6ef3345f013ebd893ca3ffd7e3350346b1d. Archiv: Coinbase 350, Kraken USD 720, OKX USDT 99 abgeschlossene Stundenkerzen; Funding 100, aggregiertes OI 720. Keine internen Spot- oder Derivate-Intervallabweichungen gemeldet. Kraken USDT Anbieterfehler. OI und Volumeneinheiten unverified: keine quantitative Anzeige oder Interpretation bis Quellenbestätigung. Funding 8h nur Referenz, Abweichungen nicht automatisch Lücken. Limit 2160 Datensätze je Serie, keine garantierte 90-Tage-Abdeckung. CI-Artefakte 7 Tage, kein persistenter Collector zwischen Runs. V1.1-Abnahmekriterien für begrenzten Archivprototyp erfüllt, mit dokumentierten Einschränkungen; kein Produktionsrelease.

## V1.2 – Freigabevorlage
Lesendes Dashboard im Entwicklungszweig: getrennte Spotserien USD/USDT und Börsen, Zeitfilter nach tatsächlicher Abdeckung, Quellen und Lücken, Funding als Prozent aus Bruch, OI nur bei bestätigter Einheit; andernfalls Hinweis statt Chart. Validierter JSON-Import, keine Überschreibung bestehender IndexedDB-Daten, Android/PWA/Offline- und Migrationstests. Danach Research Intelligence und automatischer Datenabgleich separat freigeben. Keine privaten Berichte öffentlich veröffentlichen. Kein Merge oder Produktionsänderung. Telegram Smoke-Test 48808089640 erfolgreich; separate Persistenz und geschützte Berichtsübergabe bleiben offen. Keine erneute Testzustellung.

## V1.2 – Entwicklungsstand 2026-12-11
Browser-Run 48861381590: 2 Tests erfolgreich (mobile Chromium-Emulation, Offline-Reload, Forschungsdaten-Sentinel, simulierter Serverabruf, HTTP 503 und abgebrochener Ersatz). RC2-Build 48861170650, Artefakt 16561819176. RC1 auf separatem Cloudflare-Testworker auf Xiaomi sichtbar; RC2-Upload im Dashboard noch offen. Keine echte Android-Installationsabnahme. RC3 ergänzt UTC-Achsen, numerische Skala und isolierte Messpunkte; CI ausstehend. OI weiterhin nicht quantitativ angezeigt. Keine Produktion oder Merge. Telegram keine erneute Zustellung.

## V1.3 – Abnahmestand 2026-12-12
Head 7ce797649ee2529c4daa7770acdc81112e597a0e: GitHub meldet Build 48889018096, Research browser validation 48889018113 und API-Test 48889026621 erfolgreich. Joblogs in diesem Schritt nicht erneut ausgewertet. Android-Import, Update und Backup laut Nutzerbestätigung erfolgreich. Wiederherstellung, Offline und Evidenzbewertung auf Android bleiben offen. Keine vollständige historische Berichtsabdeckung.

## V1.4 – Synchronisierung: Freigabe und Architekturentwurf 2026-12-12
Andy hat V1.4 am 11.12. freigegeben. Ausschließlich Entwicklungszweig und isolierte Testumgebung. Vorgeschlagener Vertrag: authentifizierter HTTPS-Schreibendpunkt mit separater Leseberechtigung, stabile Berichts-ID und monotone Revision, Schema- und Größenvalidierung, idempotenter Import, Konflikt bei gleicher Revision mit abweichendem Inhalt, atomare lokale Transaktion; bei Netzwerkfehler bisherige IndexedDB unverändert lassen. Keine Löschungen durch fehlende Remote-Einträge. Testdaten ausschließlich synthetisch. Private Inhalte weder in Git noch in Actions-Inputs, Artefakten oder Logs. Cloudflare Worker/D1 als Kandidat, kostenlose Kontingente und Zugriffsschutz vor Bereitstellung prüfen. GitHub-Schreibzugriff allein ist kein Nachweis eines privaten Transfers aus geplanten ChatGPT-Aufgaben. Erst autorisierten Ende-zu-Ende-Transfer mit synthetischem Bericht nachweisen; keine automatische Telegram-Zustellung. Keine Produktion, kein Merge. V1.3 Android-Resttests weiterführen. Architektur ist Entwurf, keine implementierte oder abgenommene Synchronisierung.

## V1.4 – CI-Nachweis 2026-12-13
PR #1 offen, Draft, nicht gemergt. Geprüfter Head 7a5273a476eaf26cc23dec1ea598aac7438d5b44. Security-CI Run 48978601980 und API-CI Run 48978605343 erfolgreich. Diese CI-Ergebnisse sind kein Nachweis eines privaten Live-Transfers oder dauerhafter D1-Persistenz. Abnahme bleibt offen: autorisierter synthetischer Ende-zu-Ende-Transfer in isolierter Testumgebung, Persistenz über getrennte Requests, tatsächliche Übergabemöglichkeit aus geplanten ChatGPT-Aufgaben, Android-Offline-/Konflikt-/Wiederherstellungstests. Keine privaten Berichte in GitHub oder CI. Keine erneute Telegram-Testsendung, kein Merge, keine Produktion.
