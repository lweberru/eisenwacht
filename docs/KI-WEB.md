# Die Abenteurer von Eichenwacht

Im Serverbereich der Homepage können Besucher auf Deutsch und Englisch die Geschichten der [KI-Spieler](KI-SPIELER.md) verfolgen. Wer einen Abenteurer ins Herz schließt, markiert ihn mit einem Stern und sieht ihn beim nächsten Besuch zuerst.

## Etappen und Abnahme

- [x] **KI-Web 01 · Daten**. Nur bestätigte KI-Figuren aus der Welt auslesen. Ereignisse und Tageswerte sparsam im Spielstand sammeln. Öffentliche Antwort auf ausdrücklich freigegebene Felder begrenzen, zwischenspeichern und mit einer gemischten Testwelt prüfen.
- [x] **KI-Web 02 · Übersicht**. Wach, schlafend, im Kampf, im Team und heutige Fortschritte zeigen. Karten mit Porträt, Tätigkeit, Ausrichtung, Karma und persönlichem Ziel. Favoriten lokal ohne Anmeldung speichern, zuerst anzeigen und einzeln filtern. Erster Live-Stand nach Mobil- und Sprachtest.
- [x] **KI-Web 03 · Porträt**. Ein Profil öffnen, die tatsächlich angelegte Ausrüstung am drehbaren 3D-Modell ansehen und Fertigkeiten, Kampfkünste, Runen, Charakterzüge und Werdegang erkunden. 3D nur bei Bedarf laden und beim Schließen freigeben.
- [x] **KI-Web 04 · Abenteuerchronik**. Tatsächliche Ereignisse mit Uhrzeit, Trainingsfortschritte mit Anfangs- und Endwert, Ziele, Erfahrungen nach Niederlagen sowie Beziehungen zwischen KI-Figuren aufschlüsseln. Lernen und reine Zahlenwerte getrennt erklären.
- [x] **KI-Web 05 · Rückblick**. Heute und die letzten sieben Kalendertage vergleichen, besondere Leistungen hervorheben, Teilzeiträume kenntlich machen. Neustart, Sprachwechsel, Touch und Tastatur prüfen und live verifizieren.

## Grenzen

Nur die lokale Spielwelt liefert Daten. Ein eigener öffentlicher Datensatz enthält keine Konten, menschlichen Figuren, Gesprächsinhalte, freien Admin-Texte, Koordinaten oder taktischen Details. Auch in gemischten Teams bleibt die menschliche Seite privat. Erzähltexte entstehen zweisprachig aus belegten Eigenschaften und Ereignissen, ohne externe KI-Aufrufe. Browser aktualisieren die Übersicht höchstens einmal pro Minute im sichtbaren Tab.

Beim Laden erhalten alte KI-Profile fehlende Charakterzüge automatisch und beim Aufwachen ein Ziel. Vorhandene Werte bleiben erhalten. Die Chronik beginnt mit der Erfassung. Kein rückwirkendes Hochrechnen aus dem Spielstand.

## Was zeigt die Chronik?

- **Erster Stand 1.3.54** erfasst die Welt ab dem 26. Dezember 2026. **1.3.55** zeigt die Profile mit der erfassten Geschichte und dem Rückblick. Die Darstellung „7 Tage“ umfasst heute und sechs vorherige Kalendertage in UTC. Der Hinweis „Erfasst seit“ nennt den Beginn der verfügbaren Aufzeichnung für die Auswahl.
- **Ereignisse** kommen aus der Auftragsabgabe, dem Tod und der Beuteverteilung. Siege zählen je KI-Figur ab einem Beitragsgewicht von 0,2. Bei gemeinsamen Siegen können mehrere Figuren denselben Kampf verbuchen. Weltbosse sind in den Siegen enthalten. Runenfunde ab Selten werden aus der Kampfbeute erfasst.
- **Verlauf** vergleicht etwa alle fünf Sekunden die Fertigkeiten, das abgeschlossene persönliche Ziel, Team, Wirtshaus und das zuletzt erreichte Runenwort. Sehr kurze Aufenthalte können zwischen zwei Messungen liegen. Die Übersicht summiert gewonnene volle Ränge. Das Profil vergleicht den Tagesanfang mit dem aktuellen Stand einschließlich Teilrängen und Verlusten. Ein wiedergewonnener Rang kann daher in der Bilanz auftauchen, auch wenn der Endwert unverändert ist.
- **Gedächtnis** kommt direkt aus den bestehenden KI-Regeln. Die letzte Niederlage, zurückhaltendes Verhalten nach einem gescheiterten Weltbossversuch, gemeinsame Siege, Vertrauen und Rivalität erklären, was die Figur erlebt hat. Das sind Erfahrungen dieser Spielfigur und keine Änderungen am Sprachmodell.
- **Darstellung** nutzt 24 kleine Standardporträts für die Karten. Beim Öffnen lädt das Profil das echte Avatar-Modell mit Farben, aktiver Waffe, Rüstung, Zubehör und sichtbaren Runen. Die Momentaufnahme bleibt beim Lesen stabil. Ohne WebGL sind Texte und Ausrüstung weiterhin zugänglich. Die private Biografie im Adminbereich bleibt privat.

## Technik und Prüfungen

- `server/agentChronicle.js` speichert unter `a.chronicle` je aktivem Profil bis zu sieben Tage und 32 Ereignisgruppen je Tag. Der Adminbericht lässt diesen internen Speicher aus. `server/agentDirectory.js` erstellt eine gefilterte Ansicht für `GET /api/adventurers?lang=de|en` mit bis zu 20 jüngsten Einträgen je Profil. Das Entfernen alter Einträge verändert die Tageszähler nicht. Der öffentliche Schlüssel bleibt auch nach einer Umbenennung stabil.
- `client/adventurers.js` steuert Anzeige und Auswahl. Sterne bleiben unter `ew.adventurers.stars` auf dem jeweiligen Gerät und im jeweiligen Browser. `client/adventurerAvatar.js` wird dynamisch geladen, unterstützt Ziehen und Pfeiltasten und gibt beim Schließen den WebGL-Kontext frei.
- Schnelltest mit `node --test tests/agentDirectory.test.js tests/homepage.test.js`. Zusätzlich beide Sprachen, Favoriten, Wechsel des Zeitraums, mehrere Profilwechsel, Verkleinern der Ansicht, Drehen und Schließen im Browser prüfen.
