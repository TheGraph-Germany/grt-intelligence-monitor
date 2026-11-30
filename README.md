# GRT Intelligence Monitor 1.0
The Graph Germany Community – unabhängiges Recherchewerkzeug.

## Installation
1. ZIP entpacken. Alle Dateien zusammen in ein Verzeichnis legen.
2. Lokal am PC: Python 3 installieren, im Verzeichnis `python -m http.server 8000` ausführen und http://localhost:8000 öffnen. Nicht per file:// öffnen.
3. Smartphone: Dateien in ein GitHub-Repository hochladen, unter Settings > Pages > Deploy from a branch den Branch und Ordner auswählen. Die bereitgestellte HTTPS-Adresse aufrufen. Öffentliche Repositories machen den App-Code öffentlich, nicht die lokalen Browserdaten. Keine Schlüssel oder persönlichen Berichte hochladen. Alternativ einen eigenen HTTPS-Webhost verwenden.
4. Android Chrome: Menü > Zum Startbildschirm hinzufügen / App installieren. iOS Safari: Teilen > Zum Home-Bildschirm. Installation hängt vom Browser ab.

## Funktionen und Grenzen
Marktdaten werden auf Knopfdruck direkt von CoinGecko ohne API-Schlüssel angefragt. Rate-Limits, CORS oder geänderte API-Bedingungen können den Abruf verhindern. Keine Ersatzwerte. Historie entsteht aus eigenen Abrufen. On-Chain, Wallets, Institutionen, Entwickler und Regulierung sind Recherchemodule mit Quellenlinks und manueller Erfassung, keine automatischen Blockchain-Scanner oder Newsfeeds. Keine automatische Wallet-Zuordnung. Keine Verbindung zu ChatGPT-Automatisierungen; Berichte manuell importieren. Keine bezahlten Dienste eingebunden. Hosting und API-Kontingente können sich ändern.

IndexedDB speichert lokal je Browser und Origin. JSON-Export regelmäßig sichern, insbesondere vor Gerätewechsel oder Löschen von Browserdaten. Import ergänzt Datensätze, überspringt identische IDs und Inhaltsduplikate; keine Überschreibung. Abweichende Versionen mit gleicher ID werden übersprungen. CSV dient der Analyse, nicht der Wiederherstellung. PDF über Browser-Druckdialog (Zeitleiste). Offline-App-Shell nach erfolgreichem Erstaufruf; externe Quellen und Kursabruf benötigen Internet.

## JSON-Format für ChatGPT
Fordere die Rechercheberichte in folgendem Format an. Nur tatsächliche belegte Werte eintragen, keine Platzhalter als Messwerte. Für Textberichte metric/value/unit weglassen. Kategorie: On-Chain, Wallets, Institutionen, Entwickler, Regulierung, Archiv. kind: Verifiziert, Dokumentierte Aussage, Indiz, Hypothese, Gegenbeleg, Datenlücke. hypothesis: A/B/C/D oder leer. date ISO-Datum, source HTTP(S)-URL. Für mehrere Quellen getrennte Einträge oder zusätzliche URLs im body. Beispielstruktur ohne erfundene Daten: siehe import-vorlage.json. IDs optional; vorhandene IDs bei erneutem Export beibehalten.

## Tests
JavaScript-Syntax mit Node geprüft. Live-API, Browser-Installation und Gerätekompatibilität müssen im Zielbrowser geprüft werden. Keine automatisierte Browserprüfung durchgeführt.
