# Die Abenteurer von Eichenwacht

Im Serverbereich der Homepage können Besucher auf Deutsch und Englisch die Geschichten der [KI-Spieler](KI-SPIELER.md) verfolgen. Wer einen Abenteurer ins Herz schließt, markiert ihn mit einem Stern und sieht ihn beim nächsten Besuch zuerst.

## Etappen und Abnahme

- [x] **KI-Web 01 · Daten**. Nur bestätigte KI-Figuren aus der Welt auslesen. Ereignisse und Tageswerte sparsam im Spielstand sammeln. Öffentliche Antwort auf ausdrücklich freigegebene Felder begrenzen, zwischenspeichern und mit einer gemischten Testwelt prüfen.
- [x] **KI-Web 02 · Übersicht**. Wach, schlafend, im Kampf, im Team und heutige Fortschritte zeigen. Karten mit Porträt, Tätigkeit, Ausrichtung, Karma und persönlichem Ziel. Favoriten lokal ohne Anmeldung speichern, zuerst anzeigen und einzeln filtern. Erster Live-Stand nach Mobil- und Sprachtest.
- [ ] **KI-Web 03 · Porträt**. Ein Profil öffnen, die tatsächlich angelegte Ausrüstung am drehbaren 3D-Modell ansehen und Fertigkeiten, Kampfkünste, Runen, Charakterzüge und Werdegang erkunden. 3D nur bei Bedarf laden und beim Schließen freigeben.
- [ ] **KI-Web 04 · Abenteuerchronik**. Tatsächliche Ereignisse mit Uhrzeit, Trainingsfortschritte mit Anfangs- und Endwert, Ziele, Erfahrungen nach Niederlagen sowie Beziehungen zwischen KI-Figuren aufschlüsseln. Lernen und reine Zahlenwerte getrennt erklären.
- [ ] **KI-Web 05 · Rückblick**. Heute und die letzten sieben Kalendertage vergleichen, besondere Leistungen hervorheben, Teilzeiträume kenntlich machen. Neustart, Sprachwechsel, Touch und Tastatur prüfen und live verifizieren.

## Grenzen

Nur die lokale Spielwelt liefert Daten. Ein eigener öffentlicher Datensatz enthält keine Konten, menschlichen Figuren, Gesprächsinhalte, freien Admin-Texte, Koordinaten oder taktischen Details. Auch in gemischten Teams bleibt die menschliche Seite privat. Erzähltexte entstehen zweisprachig aus belegten Eigenschaften und Ereignissen, ohne externe KI-Aufrufe. Browser aktualisieren die Übersicht höchstens einmal pro Minute im sichtbaren Tab.

Beim Laden erhalten alte KI-Profile fehlende Charakterzüge automatisch und beim Aufwachen ein Ziel. Vorhandene Werte bleiben erhalten. Die Chronik beginnt mit der Erfassung. Kein rückwirkendes Hochrechnen aus dem Spielstand.
