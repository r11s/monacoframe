# Plan: Hugo-Plugin für MonacoFrame

Stand: 28.12.2026. Dieser Plan ist ein Arbeitsdokument. Es ist noch nichts davon gebaut.

## Ziel

Eine einfache Bedienung für Hugo-Websites. Der **Entwickler** baut die Basis (Layouts, CSS, Looks).
Der **Anwender** bearbeitet Seiten, fügt Bilder ein, baut die Seite und lädt sie hoch, ohne Hugo,
Git oder die Kommandozeile zu kennen. Gedacht als einfache Alternative zu WordPress und Co.

## Entschieden

| Thema | Entscheidung |
|---|---|
| Aktivierung | Hugo ist ein **Plugin**, das sich an- und ausschalten lässt. Das Menü „Hugo“ gibt es nur bei aktivem Plugin. |
| Erkennung | Ein Ordner ist ein Hugo-Projekt, wenn `hugo.toml`, `hugo.yaml`, `hugo.json` oder `config/` vorhanden ist. Ohne Projekt sind die Punkte abgeschaltet. |
| Statusleiste | Ein Eintrag „Hugo“, nur bei aktivem Plugin und erkanntem Projekt. Er zeigt die Version („Hugo 0.xxx“), bei einem Problem „Hugo fehlt“ in Warnfarbe, bei laufender Vorschau „Vorschau läuft“. Ein Klick schaltet die Ansicht um. |
| Ansicht | **Entwickler** oder **Benutzer**, einfach umschaltbar und **pro Fenster**. Sie wird mit der Sitzung des Fensters gemerkt. Ein neues Fenster beginnt als Entwickler. Beim Umschalten bleiben offene Tabs offen, nur Dateibaum und Menüs werden gefiltert. Die Benutzeransicht ist eine Erleichterung, kein Schutz. |
| Hugo-Ausgabe | Die normale Ausgabe, **nicht** „extended“. Es gibt nur CSS, kein SCSS. |
| Hugo fehlt | MonacoFrame fragt, ob es geladen werden soll. Feste Version, Prüfsumme (SHA-256) wird verglichen, nur die Programmdatei wird in einen Ordner im Benutzerverzeichnis entpackt, ohne Administratorrechte. Bei Fehlern gibt es eine verständliche Meldung und die Anleitung, Hugo von Hand dorthin zu legen. |
| Go und Wails | Sind Voraussetzung zum **Bauen von MonacoFrame** (MSI), nicht Teil des Plugins. Anwender brauchen sie nicht. |
| Programme starten | Nur `hugo`, mit Argumenten als Liste, ohne Shell, im Projektordner. Keine frei einstellbaren Befehle. Pakete (M5) dürfen nie etwas starten. |
| Passwörter | **Es werden keine Passwörter und keine Passphrasen gespeichert**, weder in Dateien, Einstellungen, Paketen noch auf der Kommandozeile. |
| Hochladen | Zunächst **außerhalb von MonacoFrame mit FileZilla** und SSH-Schlüsseln. Der Anwender bekommt eine Anleitung. Ein eigener SFTP-Upload kommt später, falls nötig. |
| Schlüssel | MonacoFrame erzeugt sie (Schritt 8). Passphrase wird im Dialog abgefragt und nie gespeichert. Der private Schlüssel liegt in `.ssh`, der öffentliche Teil **getrennt** davon als Textdatei in „Dokumente\MonacoFrame“. |

## Arbeitsweise

- Ich baue, du testest im echten Fenster und committest selbst. Ich committe und pushe nie.
- Geübt wird in `test-monaco`. `sarah-hugo` wird nur gelesen (`.htpasswd` und `kontakt-config.php` werden nicht geöffnet).
- Nichts wird überschrieben: neue Dateien nur in leeren Zielen, Schlüssel nie über vorhandene.
- Zu jedem Schritt: Tests (Node, bei Go-Teilen Go-Tests, im Browser mit Ersatz-Backend), de- und en-Texte,
  Eintrag in `TESTING.md`, kurzer Bericht mit ehrlichem Hinweis, was nur im echten Fenster prüfbar ist.
- Weiter geht es jeweils auf dein „weiter mit Schritt N“.

## Schritte

### Schritt 0: Lesen (nichts verändern)
- Wie werden Plugins an- und ausgeschaltet, wie bekommt ein Plugin Menüs, einen Statusleisten-Eintrag und einen Ausgabebereich?
- `sarah-hugo` als Vorbild lesen: Ordnerstruktur, Konfiguration, CSS, Layouts.
- Ergebnis: ein kurzer Bericht mit offenen Punkten, noch kein Code.

### Schritt 1: Gerüst
- Plugin „Hugo“ an/aus, Menü „Hugo“ nur bei aktivem Plugin.
- Projekt erkennen, `hugo` finden (Ordner des Plugins, dann Pfad des Systems), Version lesen.
- Statusleisten-Eintrag mit Version, „Hugo fehlt“ und Klick zum Umschalten der Ansicht.
- Meldung, wenn Hugo fehlt (noch ohne Installation).
- Prüfen: Plugin an/aus, Ordner mit und ohne Hugo-Konfiguration, Hugo vorhanden/fehlt.

### Schritt 1b: Hugo installieren, wenn es fehlt (Go)
- Abfrage, Download der festen Version von GitHub, Prüfsumme, Entpacken in den Benutzerordner.
- Windows (ZIP), macOS und Linux (tar.gz). Ohne Internet oder hinter Proxy: klare Meldung.
- Prüfen mit Go-Tests (Ersatzserver, falsche Prüfsumme, beschädigtes Archiv, Pfade mit `..` im Archiv).
- Auf einem echten Mac prüfen, ob das Starten ohne Sicherheitswarnung geht.

### Schritt 2: Programme sicher starten (Go)
- `hugo` mit Argumentliste starten, Ausgabe zeilenweise in einen Bereich unter dem Editor, Abbrechen, sauberes Aufräumen beim Schließen des Fensters oder Beenden.
- Prüfen mit Go-Tests und einem Ersatzprogramm.

### Schritt 3: Vorschau und Bauen
- „Vorschau starten/beenden“ (`hugo server`, nur lokal erreichbar, freier Port) und „Bauen“.
- Fehler mit Datei und Zeile: ein Klick öffnet die Stelle.
- „Ordner mit der fertigen Seite öffnen“ (`public/`) und der Hinweis, dass vor dem Hochladen gebaut werden muss.
- „Vorschau läuft“ in der Statusleiste.

### Schritt 4: Schreiben für Anwender
- **4a Neue Seite:** Formular (Titel, Bereich, Datum, Entwurf, Schlagwörter), legt die `.md` mit Front Matter an. Front Matter lässt sich später als Formular bearbeiten.
- **4b Bild einfügen:** Datei wählen oder hineinziehen, wird an die richtige Stelle kopiert (Namensregeln, Größenwarnung), Alternativtext wird abgefragt, der Verweis steht am Cursor.
- **4c Kleine Leiste** für Markdown (Fett, Überschrift, Link, Liste), falls der Test sie nötig zeigt.

### Schritt 5: Benutzeransicht
- Schalter Entwickler/Benutzer pro Fenster (Statusleiste und Menü).
- Benutzer: Dateibaum nur `content/` und Bilder, reduzierte Menüs.

### Schritt 6: Starter
- Formular (Titel, Sprache, `baseURL`, Look, Blog ja/nein) legt eine neue Hugo-Struktur mit dem eigenen Grundthema, CSS und Beispielseiten an.
- Schreibt nie in einen Ordner mit Inhalt. Zuerst in `test-monaco` erproben.

### Schritt 7: Looks und Einstellungen
- Looks sind CSS-Dateien, die nur Variablen setzen (Farben, Schrift, Abstände). „Look wählen“ ändert nur einen Wert in der Konfiguration.
- Einstellungsformular (Titel, Sprache, Seitenmenü mit Reihenfolge über `weight`). Es ändert nur bekannte Werte und lässt Kommentare und den Rest der Konfiguration stehen.

### Schritt 8: SSH-Schlüssel
- Dialog mit Name und Passphrase (zweimal). Go erzeugt einen `ed25519`-Schlüssel mit Passphrase im OpenSSH-Format. Die Passphrase geht nie an ein anderes Programm und wird nie gespeichert.
- Der private Schlüssel kommt in `.ssh`, wird nur neu angelegt und nie überschrieben.
- Der öffentliche Teil wird angezeigt, lässt sich kopieren und liegt als Textdatei in „Dokumente\MonacoFrame“, nicht neben dem privaten. „Öffentlichen Schlüssel erneut anzeigen“ liest ihn aus dem privaten Schlüssel.
- Neue Abhängigkeit: `golang.org/x/crypto/ssh`.

### Schritt 9: Anleitungen
- Anwenderanleitung mit Bildern: Schlüssel erzeugen und weitergeben, FileZilla einrichten (Schlüsseldatei, „Neuere überschreiben“, Passphrase dort nicht speichern), vor dem Hochladen bauen, Hinweis zu Rechnerwechsel und verlorener Passphrase.
- Kurze Entwickleranleitung: Starter, Looks, Zugänge pro Anwender, Sperren eines Schlüssels.

## Offene Punkte
- Welche Hugo-Version wird festgelegt, welche ist die Mindestversion?
- Wohin im Fenster kommt der Ausgabebereich?
- Was soll der Starter enthalten, und wie viele Looks werden mitgeliefert?
- Klick auf den Statusleisten-Eintrag: Ansicht umschalten (Vorschlag) oder Menü öffnen?
- Mit der Version von FileZilla prüfen, ob OpenSSH-Schlüssel direkt gelesen werden.
- macOS: Hugo-Download auf einem echten Mac testen.

## Später und getrennt

- Eigener SFTP-Upload und Veröffentlichen-Dialog, wenn FileZilla nicht reicht.
- **Daten-Linie:** Formulare gestalten, Formulare über Abfragen als bearbeitbarer Ausschnitt, Verweise und eindeutige Spalten (Auftragskopf mit Kundennummer als eigenem Feld neben der `id`, Textbausteine nach Sprache), Aktionen/Bedienformulare. Dazu sammelt Rainer konkrete Beispiele.
