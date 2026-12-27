# Affen suchen Bananenbäume 🍌

Ein kleines Browser-Spiel zum **unüberwachten Lernen** für den Informatikunterricht
(etwa ab Klasse 9 bis zur Oberstufe). Online: **https://affen.tinfo.space**

## Worum geht es?

Im Dschungel wachsen Bananenbäume in Gruppen. Drei (Einfach) bzw. vier (Fortgeschritten)
Affenfamilien wollen ihr Schlafnest möglichst mitten in „ihrer“ Baumgruppe bauen.
Kundschafter melden nacheinander, wo sie einen Baum gesehen haben – jede **Sichtungskarte**
(x, y) ist nur einmal zu sehen und wird danach wieder verdeckt. Notizen sind nicht erlaubt.
Nach jeder Karte dürfen die Spielenden ein Nest verschieben.

Ablauf einer Runde (ca. 5–8 Minuten):

1. **Start** – Geschichte, Wahl des Modus, Kurzanleitung.
2. **Spielen** – Nester (zufällig gesetzt, vor dem Start verschiebbar) nach jeder Karte ziehen
   (Maus, Finger oder Pfeiltasten). Keine Hilfslinien, keine Abstände.
3. **Auswertung** – alle Bäume werden aufgedeckt und dem nächsten Nest zugeordnet. Bewertung:
   durchschnittlicher Weg vom Baum zum nächsten Nest, Sterne im Vergleich zum Bestwert (k-Means).
   Danach **„Wie hätte der Computer es gemacht?“**: Dieselben Karten, in derselben Reihenfolge,
   von denselben Startpositionen – Schritt für Schritt mit der Regel der
   Vektorquantisierung. Varianten zum Ausprobieren: kleiner werdende Schritte, zwei Durchgänge.
4. **Erklärung** – Merke-Kasten (Daten ohne Labels und ohne Belohnung, Cluster, Prototypen),
   der Algorithmus in drei Schritten, Leitfragen mit Tipps, Ausblick auf k-Means.

## Didaktische Idee

Das Spiel ist eine digitale, neu eingekleidete Fassung der Unplugged-Aktivität **„Goldrausch“**
aus dem Projekt **SnAIp** von Stefan Seegerer
(<https://computingeducation.de/proj-snaip-B/>). Die Lernenden erfinden zuerst selbst ein
Verfahren und vergleichen es dann mit dem des Computers:

> Setze die Nester zufällig. Für jede neue Karte: Suche das nächste Nest und
> verschiebe es um die **Hälfte** des Weges zum Baum.

Gesprächsanlässe: Abhängigkeit von Startpositionen und Reihenfolge, Nester „zwischen“
zwei Gruppen, Verbesserungen (mehrere Durchgänge, kleiner werdende Schritte), Wahl von *k*.

**Gleicher Kartenstapel für alle:** Auf der Startseite unter „Für Lehrkräfte“ eine Nummer
eingeben oder einen Link wie `https://affen.tinfo.space/?stapel=1234` teilen – dann bekommen
alle dieselben Karten in derselben Reihenfolge.

## Technik

- Vite + Vanilla-JavaScript (ES-Module) + CSS, keine Frameworks, keine externen Ressourcen,
  kein Tracking. Alle Grafiken sind selbst gezeichnete Inline-SVGs.
- `src/model.js` – Zufallsgenerator mit Startwert, Datenerzeugung, VQ-Schritt, Bewertung, k-Means
- `src/svg.js` – Affen, Nester, Bananenstauden, Kartengitter
- `src/main.js` – Bildschirme, Ziehen der Nester, Auswertung und Wiederholung
- `test/vq.test.mjs` – kleine Tests ohne Abhängigkeiten

```bash
npm install
npm run dev      # Entwicklungsserver
npm test         # Tests (VQ-Schritt, Bewertung, Daten)
npm run build    # erzeugt dist/
npm run preview  # gebaute Seite lokal ansehen
```

## Veröffentlichung

Bei jedem Push auf `main` baut `.github/workflows/deploy.yml` die Seite und veröffentlicht sie
über GitHub Pages.

- Im Repository einmalig: **Settings → Pages → Source: GitHub Actions**.
- `public/CNAME` enthält `affen.tinfo.space`.
- Beim DNS-Anbieter: **CNAME-Eintrag `affen` → `hanstydecks.github.io`**.
- Danach unter Settings → Pages „Enforce HTTPS“ aktivieren.

## Credits

- Idee und Unterrichtsmaterial: „Goldrausch“ aus SnAIp von Stefan Seegerer,
  [computingeducation.de](https://computingeducation.de/proj-snaip-B/).
- Umsetzung als Web-Spiel für [tinfo.space](https://tinfo.space/) ·
  [Kontakt](https://contact.tinfo.space/) · [Impressum](https://tinfo.space/about/impressum) ·
  [Datenschutz](https://tinfo.space/about/privacy)
