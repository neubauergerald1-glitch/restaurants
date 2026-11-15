# Geralds Restaurants – App

Eigenständige Web-App (PWA) mit allen Lokalen aus „Geralds Restaurantliste“ auf claude.ai
(Google-Maps-Liste „Restaurants“ und Instagram-Sammlung „Restaurants“).
Läuft offline, lässt sich am iPhone/Android wie eine normale App auf den Home-Bildschirm legen
und braucht keinen Server und keine Datenbank: Eigene Angaben werden lokal im Browser gespeichert.

## Funktionen
- Liste nach Region gruppiert (Wien nach Bezirk, Rund um Wien, Bundesländer, Ausland nach Stadt)
- Karte mit allen Lokalen (OpenStreetMap), Farben: orange = passt zu mir, gelb = gemerkt, blass = schon besucht
- Suche über Name, Adresse, Ort, Bezirk, Küche und eigene Notizen
- Filter: Region, Stadt im Ausland, Küche, Art, Preis (€–€€€€), „Passt zu mir“, aus Instagram,
  Gemerkt, Besucht / noch nicht besucht, eigene Bewertung ab 4 Sternen, mit Notiz; geschlossene ausblenden
- Sortierung: nach Region, in der Nähe (Standort), beste Google-Bewertung, Name, neu dazugekommen
- Detailansicht: Google-Bewertung, Preisspanne, Entfernung, „In Google Maps“, Route, Instagram-Beiträge, Teilen
- Eigene Angaben: merken, Besuche mit Datum, eigene Sternebewertung, Notizen
- Neue Lokale aus dem wöchentlichen Abgleich sind mit „Neu“ markiert
- Sicherung der eigenen Angaben als JSON-Datei herunterladen und wieder einspielen

## Dateien
| Datei | Inhalt |
|---|---|
| `index.html` | Seitengerüst |
| `styles.css` | Gestaltung (hell/dunkel automatisch) |
| `app.js` | gesamte App-Logik |
| `data/restaurants.json` | die Lokale (aus dem Artefakt erzeugt) |
| `data/meta.json` | Stand, Anzahl und Prüfsumme der Daten |
| `tools/build_data.py` | erzeugt `data/` aus dem Artefakt |
| `vendor/leaflet/` | Kartenbibliothek Leaflet 1.9.4 (BSD-2-Lizenz) |
| `sw.js` | Service Worker für den Offline-Betrieb |
| `manifest.webmanifest`, `icons/` | App-Name und Icons für den Home-Bildschirm |

## Starten

Lokal am Computer (im Ordner der App):

```bash
python3 -m http.server 8000
```

Dann im Browser `http://localhost:8000` öffnen.

## Aufs Handy bringen
GitHub Pages: Settings → Pages → „Deploy from a branch“, Branch `main`, Ordner `/ (root)`.
Danach die Adresse `https://neubauergerald1-glitch.github.io/restaurants/` am iPhone in Safari öffnen
→ Teilen → „Zum Home-Bildschirm“.

## Wöchentlicher Abgleich mit der Restaurantliste auf claude.ai
Die geplante Aufgabe „Restaurantliste-Sync“ gleicht das Artefakt
https://claude.ai/artifact/XnGHpRzr9UMTsTmYgTUH5c jeden Donnerstag gegen 17:40 mit Google Maps
und Instagram ab. Danach (Donnerstag ca. 20 Uhr) holt eine zweite geplante Aufgabe den
aktualisierten Stand hierher:

1. Artefakt mit dem Artifact-Tool lesen (action `read`); die Seite wird als HTML-Datei gespeichert.
2. `python3 tools/build_data.py build --html <datei>` – liest das Array `const D=[…];`
   und schreibt `data/restaurants.json` und `data/meta.json` (nur wenn sich etwas geändert hat).
3. Bei Änderungen committen und auf `main` pushen.

Die App prüft bei jedem Öffnen `data/meta.json` und lädt bei einem neuen Stand die Lokale neu.
Eigene Angaben hängen an einer festen Kennung (Google-Maps-CID bzw. Name + Adresse)
und bleiben beim Abgleich erhalten.
