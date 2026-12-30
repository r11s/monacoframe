# MonacoFrame Handbuch

- [Was MonacoFrame ist](#was-monacoframe-ist)
- [Der erste Start](#der-erste-start)
- [Das Fenster](#das-fenster)
- [Tasten](#tasten)
- [Dateien und Ordner](#dateien-und-ordner)
- [Ansicht und Quellcode von Markdown und SVG](#ansicht-und-quellcode-von-markdown-und-svg)
- [Browser und Drucken](#browser-und-drucken)
- [Bilder und Hex](#bilder-und-hex)
- [Farbschemas](#farbschemas)
- [Eigene Farbschemas](#eigene-farbschemas)
- [Plugins](#plugins)
- [Einstellungen](#einstellungen)
- [Was gespeichert wird](#was-gespeichert-wird)
- [Grenzen](#grenzen)

## Was MonacoFrame ist

MonacoFrame ist ein einfacher Editor in einem eigenen Fenster. Das Bearbeiten übernimmt Monaco, der Editor von VS Code. Tippen,
Auswählen, Suchen und Ersetzen funktionieren also so, wie du es kennst. MonacoFrame fügt das Fenster darum herum hinzu:
Menüleiste, Dateibaum, Tabs, eine Statusleiste, eine Ansicht für Markdown und SVG und Einstellungen. Erweiterungen, ein Terminal und eine Git-Ansicht
gibt es mit Absicht nicht.

## Der erste Start

Beim ersten Start zeigt das Fenster eine Startansicht mit ein paar Knöpfen (Ordner öffnen, Datei öffnen, Neue Datei, Zuletzt
geöffnete Ordner), keine leere Datei. Wähle mit **Datei > Ordner öffnen …** einen Ordner: Seine Dateien erscheinen links im
Dateibaum, und ein Klick öffnet eine Datei in einem Tab. Du kannst MonacoFrame auch mit einem Ordner oder Dateien in der
Kommandozeile starten:

```
monacoframe C:\work\project
monacoframe notes.md todo.txt
```

Ordner und Dateien aus der Kommandozeile kommen zur letzten Sitzung dazu.

## Das Fenster

### Menüleiste

Datei, Bearbeiten, Ansicht, Gehe zu und Hilfe. Die Menüs sind Teil der Seite und sehen deshalb unter Windows, Linux und macOS gleich
aus. Klicke darauf, oder drücke Alt und einen Buchstaben (Alt+D, Alt+B und so weiter unter Windows und Linux; der Buchstabe wird
unterstrichen, solange Alt gedrückt ist). Danach gehst du mit den Pfeiltasten, Enter und Esc weiter.
**Hilfe > Tastenkürzel** listet alle Kürzel auf. Die Liste wird aus den Menüs gebaut und stimmt deshalb immer.
**Hilfe > Handbuch** zeigt dieses Handbuch in deinem Browser, in der Sprache des Programms.

### Dateibaum

Ein Klick öffnet eine Datei in einem Tab. Im Baum funktionieren Pfeiltasten, Enter und Leertaste. Die Ordner `.git`,
`node_modules`, `.svn` und `.hg` werden nicht gezeigt. Der Baum liest die Ordner neu, wenn das Fenster den Fokus bekommt, und mit der
Schaltfläche zum Neuladen. Die Seitenleiste zeigst oder versteckst du mit **Ansicht > Seitenleiste** (Strg/Cmd+B).

### Tabs

Jede offene Datei ist ein Tab, markiert, wenn sie ungespeicherte Änderungen hat. Strg+Tab und Strg+Umschalt+Tab wechseln zwischen den
Tabs.

### Statusleiste

Zeile und Spalte, die Kodierung, das Zeilenende und die Sprache der Datei.

### Kontextmenüs

Der Rechtsklick funktioniert wie in VS Code. **Ein Tab:** Schließen, Andere schließen, Rechts schließen, Gespeicherte schließen,
Alle schließen, Pfad kopieren, Relativen Pfad kopieren, Im Datei-Explorer anzeigen (Finder, Dateimanager), In der Seitenleiste
anzeigen. **Der Baum:** Neue Datei, Neuer Ordner, Im Datei-Explorer anzeigen, Ausschneiden, Kopieren, Einfügen, Pfad kopieren,
Relativen Pfad kopieren, Umbenennen (F2) und Löschen. Ein neuer Name wird in der Zeile selbst getippt. Löschen fragt vorher und
verschiebt den Eintrag in den Papierkorb des Systems; wo das nicht geht, fragt es noch einmal, bevor es endgültig löscht. Offene Tabs
folgen einem Umbenennen oder Verschieben. Ausschneiden und Kopieren funktionieren im Baum, ein Eintrag nach dem anderen.
**Der Editor:** die üblichen Aktionen der Zwischenablage, Zeilenumbruch und die Einträge für Ansicht und Browser weiter unten.

## Tasten

Strg unter Windows und Linux, Cmd unter macOS. MonacoFrame hat keine besonderen Tasten über die der Menüs hinaus.

| Taste | Was sie tut |
| --- | --- |
| `Strg+N` | Neue Datei |
| `Strg+Umschalt+N` | Neues Fenster |
| `Strg+O` | Datei öffnen |
| `Strg+S`, `Strg+Umschalt+S` | Speichern, Speichern unter |
| `Strg+W` | Datei (den Tab) schließen |
| `Strg+Tab`, `Strg+Umschalt+Tab` | Nächster, vorheriger Tab (auch `Strg+Bild ab`, `Strg+Bild auf`) |
| `Strg+P` | Schnell öffnen |
| `Strg+G` | Gehe zu Zeile |
| `Strg+B` | Seitenleiste zeigen oder verstecken |
| `Strg+,` | Einstellungen |
| `Strg+K`, dann `Strg+T` | Farbdesigns des gezeigten Aussehens |
| `Strg+Umschalt+V` | Ansicht oder Quellcode von Markdown oder SVG |
| `Strg+F`, `Strg+H` | Suchen, Ersetzen (unter macOS `Alt+Cmd+F` für Ersetzen) |
| `Alt+Hoch`, `Alt+Runter` | Zeile verschieben |
| `Umschalt+Alt+Runter` | Zeile duplizieren |
| `Umschalt+Alt+F` | Dokument formatieren (JSON-Dateien) |
| `Alt+Klick`, `Strg+Alt+Hoch/Runter` | Mehrere Cursor |
| `Strg+Plus`, `Strg+-`, `Strg+0` | Schrift größer, kleiner, normal |
| `F2` | Umbenennen im Dateibaum |
| `Strg+Q` | Alle Fenster beenden (Linux; Cmd+Q unter macOS) |

Alles andere ist Monaco mit seinen üblichen Tasten: `Strg+Z` Rückgängig, `Strg+D` nächster Treffer, `Strg+/` Kommentar und so weiter.

## Dateien und Ordner

### Schnell öffnen

`Strg+P` öffnet ein kleines Fenster: Tippe ein paar Buchstaben eines Dateinamens oder seines Pfads (`js/set`), und die Dateien des
offenen Ordners erscheinen, der beste Treffer zuerst. Hoch und Runter wählen, Enter öffnet, Esc schließt. Bei leerem Feld stehen die
Dateien der offenen Tabs oben. Die Liste wird jedes Mal neu gelesen, neue Dateien werden also gefunden. Durchsucht werden höchstens
20000 Dateien.

### Zuletzt geöffnet

**Datei > Zuletzt geöffnete Ordner …** und **Zuletzt geöffnete Dateien …** listen die Ordner oder die Dateien auf, die du zuletzt
geöffnet hast, die neuesten zuerst. Tippe ein paar Buchstaben zum Suchen, Enter öffnet. Ein Ordner ersetzt den offenen (die offenen
Dateien werden vorher geschlossen, mit einer Frage zu ungespeicherten Änderungen); eine Datei öffnet sich in einem Tab. Was schon
offen ist, steht nicht in der Liste, und was gerade nicht gefunden wird, auch nicht. **Beide Listen leeren** am Ende leert beide
Listen.

### Ein anderer Ordner

Wenn du einen anderen Ordner öffnest (Datei > Ordner öffnen oder Zuletzt geöffnete Ordner), werden die offenen Dateien zuerst geschlossen.
Haben einige ungespeicherte Änderungen, nennt ein einziger Dialog sie: Alle speichern, Nicht speichern oder Abbrechen. Abbrechen
lässt alles, wie es war. Zwei offene Dateien mit gleichem Namen zeigen im Tab ihren Ordner neben dem Namen (`main.go  src`).

### Dateien und Ordner schließen

**Datei > Datei schließen** (`Strg+W`) schließt den gezeigten Tab. Es bleibt keine leere Datei „Unbenannt“ zurück: Nach der letzten
Datei zeigt das Fenster die Startansicht (ohne Ordner) oder eine leere Fläche (mit Ordner). **Datei > Ordner schließen** schließt alle
Dateien (mit einer Frage zu ungespeicherten Änderungen, wie beim Öffnen eines anderen Ordners) und leert den Dateibaum. Beides ist
ausgegraut, wenn nichts zu schließen ist.

### Schließen und ungespeicherte Dateien

Beim Schließen eines Fensters (und beim Beenden, Cmd+Q unter macOS) fragt MonacoFrame einmal, in einem Dialog, der die Dateien mit
ungespeicherten Änderungen nennt: Alle speichern, Nicht speichern oder Abbrechen. Ohne ungespeicherte Änderungen fragt es
„Dieses Fenster schließen?“ oder „MonacoFrame beenden?“.

### Mehrere Fenster

**Datei > Neues Fenster** (`Strg+Umschalt+N`) öffnet ein weiteres Fenster neben diesem, ohne Ordner. **Datei > Ordner in neuem Fenster
öffnen …** fragt nach einem Ordner und zeigt ihn in einem eigenen Fenster. In der Liste **Zuletzt geöffnete Ordner …** tut
`Umschalt+Enter` dasselbe. Zeigt schon ein anderes Fenster diesen Ordner, kommt dieses Fenster nach vorn. So kannst du in zwei Ordnern
nebeneinander arbeiten: Ordne die Fenster mit den Mitteln deines Systems nebeneinander an (unter Windows `Win` + Pfeiltasten). Bis zu 12
Fenster können offen sein.

Jedes Fenster hat seinen eigenen Ordner, seine Tabs und seine Seitenleiste. Gemeinsam sind die Einstellungen (eine Änderung in einem Fenster
übernehmen die anderen sofort), die Listen der zuletzt geöffneten Ordner und Dateien und die Farbschemata. Der Titel eines Fensters nennt die
Datei und den Ordner. Ist dieselbe Datei in zwei Fenstern offen und du speicherst in beiden, merkt das zweite Fenster, dass die Datei geändert wurde
(siehe „Dateien, die ein anderes Programm geändert hat“), und fragt, bevor es etwas überschreibt.

- **Ein Fenster schließen** mit seinem Schließknopf (`Alt+F4` unter Windows) schließt nur dieses Fenster; es kommt beim nächsten Start nicht wieder.
  Das letzte Fenster beendet MonacoFrame.
- **Datei > Beenden** (`Cmd+Q` unter macOS, `Strg+Q` unter Linux) fragt jedes Fenster der Reihe nach, dieses zuerst, nach ungespeicherten Änderungen. Alle
  Fenster kommen beim nächsten Start wieder. Abbrechen in einem Fenster hält das Beenden an.
- **MonacoFrame noch einmal starten** (eine Datei oder einen Ordner aus dem Dateimanager öffnen, oder `monacoframe C:\work\site` in einer Shell) öffnet
  ein Fenster in dem Programm, das schon läuft, statt ein zweites Programm zu starten.
- **Ansicht > Im Browser öffnen** hat immer nur einen Ordner als Website: den des Fensters, das zuletzt einen Ordner geöffnet oder es benutzt hat.

### Dateien, die ein anderes Programm geändert hat

Jede Datei hat einen Fingerabdruck von dem Moment an, in dem sie gelesen oder gespeichert wurde. Vor dem Speichern vergleicht
MonacoFrame ihn mit der Datei auf der Platte. Hat ein anderes Programm die Datei inzwischen geändert, fragt ein Dialog:
Überschreiben, Speichern unter oder Abbrechen. Geprüft wird nur beim Speichern; offene Tabs werden nicht von selbst neu geladen.

### Die Sitzung

Beim nächsten Start zeigt MonacoFrame die Fenster dort, wo sie waren (wenn dieser Platz noch auf einem Bildschirm liegt), jedes mit dem Ordner
des Baums, der Seitenleiste und den Tabs mit ihren Dateien und Cursorn. Dateien, die es nicht mehr gibt, bleiben weg. Nicht
gespeicherte Texte werden nicht gemerkt: Beim Schließen wird danach gefragt. Die Einstellung **Fenster beim Start** sagt, welche Fenster
wiederkommen: alle, nur das zuletzt benutzte oder keines (ein leeres Fenster).

## Ansicht und Quellcode von Markdown und SVG

Eine Datei mit der Endung `.md`, `.markdown` oder `.svg` zeigt entweder ihren **Quellcode** (den Editor) oder ihre **gerenderte
Ansicht**. **Ansicht > Quellcode anzeigen** / **Gerenderte Ansicht anzeigen** (`Strg+Umschalt+V`), der Knopf „Ansicht“ / „Quellcode“
rechts in der Statusleiste und die Kontextmenüs des Editors, des Tabs und der Ansicht schalten um. Eine Datei, die du öffnest,
beginnt in der Ansicht; ein neuer Tab ohne Datei beginnt im Quellcode. Jeder Tab merkt sich seine Wahl, auch über einen Neustart, und
die Stelle im Text bleibt beim Umschalten erhalten.

- **Markdown:** Ein Doppelklick auf einen Block führt zum Quellcode, mit dem Cursor in seiner Zeile.
- **Links:** `#name` scrollt zu einer Stelle in der Seite, eine Webadresse öffnet sich im Browser des Systems, ein Link auf eine
  Datei daneben (zum Beispiel eine `.md`-Datei) öffnet sie in einem neuen Tab.
- **Front Matter:** Die Felder am Anfang einer Datei (`---` ... `---`, `+++` ... `+++` oder ein JSON-Objekt, wie Hugo und Jekyll sie
  verwenden) erscheinen als eingeklappter Kasten mit dem Titel.
- **HTML in Markdown:** Eine kurze Liste sicherer Tags bleibt (`<details>`, Tabellen, ausgerichtete Bilder, Kontrollkästchen von
  Aufgabenlisten); Skripte, Ereignis-Attribute, Stile und Formulare werden entfernt.
- **SVG** ist Text und wird als Text bearbeitet. Enthält eine Datei, die du öffnest oder speicherst, Skripte, Ereignis-Attribute,
  eingebettetes HTML oder Webadressen, nennt sie eine Meldung oben, und ein **\*** steht hinter ihrem Namen im Tab und im Dateibaum; die Ansicht führt nichts davon aus und lädt nichts. **Bearbeiten >
  SVG bereinigen** entfernt es (und Editor-Daten, etwa von Inkscape) in einem Schritt, den du rückgängig machen kannst.
- **HTML-Dateien** haben keine Ansicht; **Ansicht > Im Browser öffnen** zeigt sie.

In der Ansicht kann nichts laufen. Sie hat keine Skripte und eine strenge Inhaltsrichtlinie, und was nachladen oder irgendwohin
führen würde, wird entfernt. Stylesheets, Bilder und Schriften neben der Datei werden aus dem offenen Ordner (oder dem Ordner der
Datei) gelesen und in die Seite gelegt; Bilder aus dem Web werden nie geladen, stattdessen steht ihre Beschreibung da.

## Browser und Drucken

Zwei Einträge des Menüs Ansicht (auch in den Kontextmenüs des Editors und des Tabs, und **Im Browser öffnen** in dem einer Datei im
Baum) zeigen eine Datei in deinem Browser.

### Im Browser öffnen

Zeigt die gespeicherte Datei unter ihrer Adresse auf einem kleinen **Webserver**, wie er bei einem Hoster läuft. Der Ordner im
Dateibaum ist die Seite (`http://localhost:8080/`; ist der Port belegt, nimmt MonacoFrame den nächsten freien bis 8099, und die
Meldung oben sagt welchen). Jeder Unterordner ist eine eigene Seite: `shop/` liegt unter `http://shop.localhost:8080/`. Links wie
`/css/style.css` funktionieren so, wie sie beim Hoster funktionieren werden, Skripte laufen, und `fetch()` geht. Ein Ordner zeigt seine
`index.html`, aufgelistet wird nichts. Eine Markdown-Datei wird als Seite gezeigt, mit ihren lokalen Bildern; `?raw` am Ende der
Adresse liefert den Text. Der Browser zeigt die Datei auf der Platte: Ungespeicherte Änderungen sind nicht darin, und eine Änderung
zeigt sich nach dem Neuladen.

Der Server hört nur auf `127.0.0.1`, antwortet nur auf die Namen `localhost`, `127.0.0.1` und `*.localhost`, liest Dateien und
schreibt nichts. Dateien und Ordner, deren Name mit einem Punkt beginnt (`.git`, `.env`), werden nie ausgeliefert, und kein Link führt
aus dem Ordner hinaus. Er startet bei der ersten Benutzung und endet mit MonacoFrame.

### Als HTML anzeigen (zum Drucken)

Macht eine Seite **zum Drucken** und zeigt sie im Browser, wo du sie druckst oder als PDF speicherst. Bei einer Markdown- oder
SVG-Datei ist es die Seite, wie die Ansicht sie zeigt. Bei jeder anderen Datei ist es der Text mit den Farben des Editors und mit
Zeilennummern; lange Zeilen werden umbrochen. Auf Papier ist es schwarz auf weiß; bei einem dunklen Farbschema entfallen auch die
Syntaxfarben, ein helles Schema behält sie. Die Seite ist eine Kopie: Zeige sie nach einer Änderung noch einmal an.

## Bilder und Hex

Eine Datei mit der Endung .png, .jpg, .jpeg, .gif, .bmp, .ico, .webp, oder .avif öffnet sich in einem Tab als Bild, ganz im Fenster
und nie größer, als sie ist. Ein Klick zeigt die wirkliche Größe, ein zweiter geht zurück. Ein Schachbrett zeigt die durchsichtigen
Stellen, und die Statusleiste nennt den Typ und die Größe. Ein Bild kann nicht bearbeitet werden. (SVG ist Text: siehe oben.)

Eine Datei, die kein Text ist (Programme, Archive, Dokumente), öffnet sich als **Hex und ASCII**, nur lesbar:

```
00000000  25 50 44 46 2d 31 2e 37  0a 25 e2 e3 cf d3 0a 31  |%PDF-1.7.%.....1|
```

Schaltflächen bewegen sich durch die Datei, die abschnittsweise gelesen wird; eine Datei jeder Größe öffnet sich deshalb sofort.
Steuerzeichen sind rot, und die Bytes ab 80 (Umlaute, Byte-Order-Mark, geschütztes Leerzeichen) sind orange, damit versteckte Zeichen
auffallen. **Ansicht > Hex-Ansicht** zeigt jede Datei so, auch Text oder Bild, und nimmt es wieder zurück.

## Farbschemas

**Datei > Farbdesign hell …** und **Farbdesign dunkel …** öffnen je eine Liste der Farbschemas dieses Aussehens, nach Namen
sortiert. `Strg+K`, dann `Strg+T` öffnet die Liste des gerade gezeigten Aussehens. Hoch und Runter zeigen das Thema sofort im ganzen
Fenster, Enter behält es, Esc bringt das alte zurück. Tippen sucht. Ein Thema aus der Liste des anderen Aussehens schaltet auch das
Aussehen um.

Die 34 Farbschemas sind die von [Vim](https://www.vim.org) (`desert`, `evening`, `habamax`, `retrobox` und so weiter, mit den Namen,
die Vim ihnen gibt), dazu **MonacoFrame** als Standard. Sie färben den Editor, die Tabs, die Seitenleiste und die Dialoge. Weil die
Farben aus Vim kommen, das sich nicht um dieses Fenster kümmert, berechnet MonacoFrame die Farben einer gewählten Zeile, von
Meldungen und von abgeblendetem Text so, dass sie immer gut lesbar sind (Kontrast von mindestens 4,5:1). Die Farben des Codes bleiben,
wie Vim sie hat.

**Syntaxfarben wie Vim** (eine Einstellung unter Editor): Ist ein Farbschema von Vim gewählt, wird der Code mit den Syntaxregeln von
Vim selbst gefärbt und sieht aus wie in gVim. Vim muss dafür nicht installiert sein. Das geht für 87 Sprachen und Formate; jede andere
Datei behält die Farben von Monaco. Die Regeln sind das Plugin **Syntax colors like Vim**, das nicht zum Programm gehört (siehe Plugins);
ohne es bewirkt die Einstellung nichts.

### Eigene Farbschemas

**Datei > Eigenes Farbschema aus dem aktuellen …** kopiert das gezeigte Schema (eines der 34 oder MonacoFrame) in eine neue Datei. Es
fragt zuerst nach einem Namen; der Name steht in den Listen und ist der Name der Datei (`Mein Desert` wird zu `Mein-Desert.json`).
Danach wird das Schema gewählt, und die Datei öffnet sich in einem Tab. Ändere eine Farbe und speichere: Editor und Fenster ändern
sich sofort. Hat die Datei einen Fehler, bleiben die letzten guten Farben, und die Meldungsleiste nennt die Datei und die Stelle.
Deine Schemas stehen in den Listen von Farbdesign hell … / dunkel … und in den Einstellungen, markiert mit „eigenes (vim)“ oder „eigenes (monaco)“.

Die Dateien liegen in deinem Home-Ordner, wie die von VS Code: `~/.monacoframe/themes/vim` und `~/.monacoframe/themes/monaco` (unter
Windows `C:\Users\<Name>\.monacoframe\themes`). Die Ordner werden mit der ersten Datei angelegt. Eine neue Datei ersetzt nie eine
andere (ein Name, der schon vergeben ist, wird abgelehnt). MonacoFrame liest nur normale `.json`-Dateien, höchstens 50 jeder Art und
je 64 KB.

**vim/ – die Farben eines Farbschemas von Vim.**

```
{
  "name": "desert eigenes",
  "type": "dark",
  "base": "desert",
  "colors": { "background": "#333333", "foreground": "#ffffff" },
  "syntax": { "Comment": "87ceeb", "Statement": "f0e68c b", "Constant": "ffa0a0" }
}
```

`base` ist eines der 34 Schemas: Was die Datei weglässt, kommt von dort. So ist
`{ "base": "desert", "syntax": { "Comment": "ff0000 i" } }` schon ein ganzes Schema. Ohne `base` braucht die Datei `type`
(`light` oder `dark`). Die weiteren Schlüssel von `colors` sind `selection`, `lineHighlight`, `lineNumber` und `cursor`; `window`
setzt `bar`, `line`, `accent`, `errorBg` und `errorFg` (die Tabs, die Linien und die Hervorhebung des Fensters). Eine Farbe in
`syntax` ist `rrggbb` und danach `b` (fett), `i` (kursiv) oder `u` (unterstrichen). Sie wirkt mit „Syntaxfarben wie Vim“ und auch bei
den Sprachen, die nur Monaco kennt.

| Gruppe | Färbt |
| --- | --- |
| `Normal` | Text, den nichts anderes färbt |
| `Comment` | Kommentare |
| `Constant` | Zeichenketten, Zahlen, Konstanten |
| `Special` | Escape-Folgen in Zeichenketten, reguläre Ausdrücke |
| `Statement` | Schlüsselwörter, Tags, Schlüssel in JSON und YAML |
| `PreProc` | Direktiven, Annotationen, Meta |
| `Type` | Typen, Attributnamen |
| `Identifier` | Variablen, vordefinierte Namen |
| `Underlined` | Links |
| `Error` | ungültiger Text |

**monaco/ – was `defineTheme` von Monaco nimmt.** Eine Kopie von MonacoFrame selbst ist so eine Datei:

```
{
  "name": "MonacoFrame eigenes",
  "base": "vs-dark",
  "inherit": true,
  "rules": [{ "token": "comment", "foreground": "6a9955" }],
  "colors": { "editor.background": "#1e1e1e", "editor.foreground": "#d4d4d4" }
}
```

`base` ist `vs`, `vs-dark`, `hc-black` oder `hc-light` und entscheidet, ob das Schema hell oder dunkel ist. `rules` färben die Tokens
von Monaco (`token`, `foreground` als `rrggbb`, `background`, `fontStyle`), `colors` sind die Farben des Editors
(`editor.selectionBackground`, `editorLineNumber.foreground` und so weiter, die Namen von VS Code und Monaco). `window` funktioniert
wie oben. Ein solches Schema färbt mit den eigenen Regeln von Monaco, nicht mit denen von Vim.

## Plugins

Ein Plugin bringt etwas Zusätzliches in MonacoFrame. Die 34 Farbschemas von Vim sind das Plugin **Vim color schemes**, das helle Schema
**NetBeans Earth** (weißer Grund, dunkelblaue Schlüsselwörter, orange Strings) ist auch ein Plugin; beide
werden mit dem Programm geliefert. **Hilfe > Plugins …** zeigt die geladenen Plugins, wo deine eigenen Plugins liegen und
was an einem Plugin nicht stimmt, falls etwas nicht stimmt.

In diesem Fenster hat jedes Plugin einen Knopf **Ausschalten** (oder **Einschalten**); die mitgelieferten Plugins
lassen sich nicht löschen, aber ausschalten. Eigene Plugins haben zusätzlich **Entfernen** (fragt vorher und löscht den Ordner). Mit **Aus Ordner installieren …**
und **Aus ZIP installieren …** unten holst du ein Plugin aus einem Ordner oder einer `.zip`-Datei in deinen Plugin-Ordner; ein Plugin mit
derselben id wird ersetzt, so aktualisierst du auch eines. Eine Änderung gilt sofort, in allen Fenstern. Ist ein Farbschema, das du benutzt,
weg, weil sein Plugin aus ist oder entfernt wurde, kommen die Standardfarben zurück. Eigene Farbschemas, die ein Schema eines
Plugins als `base` nennen (zum Beispiel `"base": "delek"`), werden nicht angeboten, solange das Plugin aus ist; sie kommen zurück, wenn du es einschaltest.

Ein Plugin ist ein Ordner mit einer Datei `plugin.json`. Eigene Plugins kommen nach `~/.monacoframe/plugins`
(unter Windows `C:\Users\<Name>\.monacoframe\plugins`), je Plugin ein Ordner:

```json
{ "api": 1, "id": "mine", "name": "Meine Farben", "version": "1.0.0",
  "contributes": { "schemes": "schemes.json" } }
```

`id` ist der Name des Ordners (Kleinbuchstaben, Ziffern und `-`). Ein Plugin mit der id eines mitgelieferten ersetzt dieses.
Die meisten Plugins bringen nur Daten (Farbschemas), sie können keinen Code
ausführen. Ein Plugin, das Text färbt, bringt Programmcode mit (ein JavaScript-Modul): MonacoFrame fragt vor der Installation, und es sollten nur
Plugins installiert werden, denen du traust. Hat ein Plugin oder eines seiner Schemas einen Fehler, sagt die Meldungsleiste das beim Start, und
**Hilfe > Plugins …** zeigt die Stelle; der Rest funktioniert weiter.

Das Plugin **Syntax colors like Vim** liegt im Ordner `optional-plugins/vim-syntax` des MonacoFrame-Repositorys (6,6 MB, es gehört nicht zum Programm). Installiere es mit
**Hilfe > Plugins … > Aus Ordner installieren …**; schaltest du es aus oder entfernst es, gelten wieder die Farben von Monaco.

Fehlt das Plugin **Vim color schemes**, gibt es nur die Standardfarben, und eine Einstellung, die ein Schema des Plugins
nennt, geht auf die Standardfarben zurück.

## Einstellungen

**Datei > Einstellungen …** (`Strg+,`) öffnet die Einstellungsseite, wie in VS Code. Sie hat einen eigenen Tab (schließe ihn mit Esc,
`Strg+W` oder dem × des Tabs). Oben ist ein Suchfeld, links sind die Kategorien, und jede Einstellung hat einen Titel, eine
Erklärung und ihr Bedienelement. Eine Einstellung, die vom Standard abweicht, hat einen Balken am linken Rand und einen Link
„Zurücksetzen“; „Alle zurücksetzen“ stellt die Standardwerte wieder her. Änderungen wirken sofort.

| Einstellung | Was sie tut |
| --- | --- |
| Erscheinungsbild | Wie das System, hell oder dunkel |
| Farbschema (hell), Farbschema (dunkel) | Eines für das helle und eines für das dunkle Aussehen, auch deine eigenen |
| Sprache | Automatisch, Deutsch oder English (die eingebauten Menüs und das Suchfeld von Monaco bleiben englisch) |
| Fenster beim Start | Welche Fenster beim nächsten Start wiederkommen: alle, das zuletzt benutzte oder keines |
| Schriftgröße | 8 bis 40 Pixel (auch Strg+Plus, Strg+-, Strg+0) |
| Schriftart | Eine Liste bekannter Schriften, die Schrift des Systems oder ein eigener Name. Sie gilt im Editor, in der Hex-Ansicht und auf der Druckseite. Eine Schrift, die nicht installiert ist, ergibt die Standardschrift. |
| Zeilenabstand | Der Abstand der Zeilen in Prozent der Schriftgröße, 100 bis 250 (Standard 150: bei Schriftgröße 14 ist eine Zeile 21 Pixel hoch). Er gilt im Editor und in der Hex-Ansicht. |
| Tab-Breite, Leerzeichen, Einrückung erkennen | Wie ein Tab gezeigt wird und was die Tab-Taste einfügt |
| Zeilenumbruch | Auch im Menü Ansicht und im Kontextmenü des Editors |
| Minimap | Die kleine Übersicht am rechten Rand |
| Scrollbalken | Kann versteckt werden; Scrollen mit Rad, Touchpad und Tasten geht weiter |
| Leerzeichen anzeigen | Nie, in der Auswahl oder immer |
| Syntaxfarben wie Vim | An oder aus |

## Was gespeichert wird

Drei Dateien im Einstellungsordner deines Benutzers: `settings.json`, `session.json` und `recent.json` (die Listen von Datei > Zuletzt
geöffnete Ordner / Dateien). Deine eigenen Farbschemas liegen nicht dort, sondern in `.monacoframe/themes` in deinem Home-Ordner (siehe
[Eigene Farbschemas](#eigene-farbschemas)).

| System | Ordner |
| --- | --- |
| Windows | `%AppData%\MonacoFrame` |
| Linux | `~/.config/MonacoFrame` |
| macOS | `~/Library/Application Support/MonacoFrame` |

Ein falscher oder fehlender Wert in `settings.json` wird durch den Standard ersetzt. Löschst du `session.json`, beginnt MonacoFrame
sauber. Die Sitzung wird eine Sekunde nach einer Änderung geschrieben; ein Absturz verliert so fast nichts.

## Grenzen

- Textdateien in UTF-8, bis 20 MB. Eine Datei mit gemischten Zeilenenden bekommt beim Speichern nur eine Art.
- Bilder bis 32 MB. Bilder und Hex werden gezeigt, nicht bearbeitet.
- Keine Erweiterungen, kein Terminal, keine Git-Ansicht, keine Suche in allen Dateien. Nimm dafür dein Terminal (`git`, `grep`);
  starte MonacoFrame noch einmal für einen anderen Ordner.
- MonacoFrame steht unter der MIT-Lizenz. Die Farbschemas und die Vim-Färbung stammen von Vim und stehen unter der Vim-Lizenz. Alle
  Bestandteile sind in
  [THIRD-PARTY-NOTICES.md](https://github.com/r11s/monacoframe/blob/main/THIRD-PARTY-NOTICES.md) aufgeführt.
