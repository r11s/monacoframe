// The example projects of daten/ (kunden-demo, grenzfaelle-demo) and what each file must give: the cases for
// tools/test-daten.mjs, and the files for node tools/make-daten-demo.mjs <folder>.
// Nothing here is read from disk: the texts are made here, so the tests need no files and the same
// texts end up in the example folders.
import { canon } from "../frontend/js/daten/write.js";

const MF = ".monacoframe/";

export function makeCases() {
const files = new Map(); // "project/rel" -> { project, rel, text }
const put = (proj, rel, text) => files.set(proj + "/" + rel, { project: proj, rel, text });

const expect = { "kunden-demo": {}, "grenzfaelle-demo": {} };
const why = {};
const E = (proj, key, e = {}, text = "") => { expect[proj][key] = e; why[proj + "|" + key] = text; };

const tabelle = (proj, name, obj, text, e) => {
  put(proj, `${MF}tabellen/${name}.tabelle.json`, canon("tabelle", obj));
  E(proj, `tabelle/${name}`, e, text);
};
const daten = (proj, name, obj, cols, text, e) => {
  put(proj, `${MF}daten/${name}.daten.json`, canon("daten", obj, cols));
  E(proj, `daten/${name}`, e, text);
};
const sonst = (proj, kind, dir, name, obj, text, e) => {
  put(proj, `${MF}${dir}/${name}.${kind}.json`, canon(kind, obj));
  E(proj, `${kind}/${name}`, e, text);
};
const roh = (proj, kind, dir, name, text, why_, e) => {
  put(proj, `${MF}${dir}/${name}.${kind}.json`, text);
  E(proj, `${kind}/${name}`, e, why_);
};

// =====================================================================
// kunden-demo: sauberes Beispiel
// =====================================================================
{
  const P = "kunden-demo";
  const kCols = [
    { key: "name", label: "Name", type: "text", required: true },
    { key: "status", label: "Status", type: "choice", choices: ["neu", "aktiv", "archiviert"], default: "neu" },
    { key: "since", label: "Kunde seit", type: "date" },
    { key: "rating", label: "Bewertung", type: "number", min: 1, max: 5, integer: true, hint: "1 = schwach, 5 = sehr gut" },
    { key: "vip", label: "VIP", type: "bool", default: false },
    { key: "notes", label: "Notizen", type: "longtext" },
    { key: "tags", label: "Tags", type: "list" },
  ];
  tabelle(P, "kunden", { api: 1, title: "Kunden", columns: kCols }, "Alle sieben Typen");
  daten(P, "kunden", {
    api: 1, nextId: 9, rows: [
      { id: 1, name: "Anna Müller", status: "aktiv", since: "2024-03-12", rating: 5, vip: true, notes: "Seit Jahren Stammkundin.\nMag Rechnungen per E-Mail.", tags: ["Handel", "Süd"] },
      { id: 2, name: "Bruno Keller", status: "aktiv", since: "2025-01-20", rating: 4, vip: false, tags: ["Handwerk"] },
      { id: 3, name: "Çiğdem Öztürk", status: "neu", since: "2026-11-03", vip: false, notes: "Erstgespräch am 3.11.", tags: ["Gastronomie"] },
      { id: 4, name: "Dörte Schmidt-Großmann", status: "archiviert", since: "2023-06-30", rating: 2, notes: "Geschäft aufgegeben." },
      { id: 5, name: "Emil Fischer", status: "aktiv", since: "2025-09-01", rating: 3, vip: false },
      { id: 6, name: "Fatima Al-Hassan", status: "neu", since: "2026-12-01", vip: true, tags: ["Beratung", "Nord"] },
      { id: 7, name: "Georg \"Schorsch\" Bauer", status: "aktiv", since: "2022-02-14", rating: 5, notes: "Sagt: \"Lieber persönlich.\"", tags: ["Handwerk", "Süd"] },
      { id: 8, name: "Hannah Weiß", status: "neu" },
    ],
  }, kCols, "acht Datensätze, leere Werte, Umlaute, Anführungszeichen, Zeilenumbruch");

  const aCols = [
    { key: "title", label: "Aufgabe", type: "text", required: true },
    { key: "status", label: "Status", type: "choice", choices: ["offen", "in-arbeit", "erledigt"], default: "offen" },
    { key: "due", label: "Fällig", type: "date" },
    { key: "priority", label: "Priorität", type: "number", min: 1, max: 3, integer: true, default: 2 },
    { key: "customer", label: "Kunde", type: "text", hint: "Name des Kunden (noch keine Verknüpfung)" },
  ];
  tabelle(P, "aufgaben", { api: 1, title: "Aufgaben", columns: aCols }, "zweite Tabelle, später für Abläufe");
  daten(P, "aufgaben", {
    api: 1, nextId: 7, rows: [
      { id: 1, title: "Angebot für Müller schreiben", status: "in-arbeit", due: "2026-12-30", priority: 1, customer: "Anna Müller" },
      { id: 2, title: "Rechnung Keller prüfen", status: "offen", due: "2027-01-10", priority: 2, customer: "Bruno Keller" },
      { id: 3, title: "Erstgespräch vorbereiten", status: "erledigt", due: "2026-11-02", priority: 2, customer: "Çiğdem Öztürk" },
      { id: 4, title: "Archiv ordnen", status: "offen", priority: 3 },
      { id: 5, title: "Rückruf Fischer", status: "offen", due: "2026-12-28", priority: 1, customer: "Emil Fischer" },
      { id: 6, title: "Website-Texte überarbeiten", status: "in-arbeit", due: "2027-02-01" },
    ],
  }, aCols, "sechs Aufgaben");

  const q = (name, obj, text) => sonst(P, "abfrage", "abfragen", name, { api: 1, ...obj }, text, {});
  q("aktive-kunden", {
    table: "kunden", title: "Aktive Kunden seit 2025", columns: ["name", "status", "since"],
    filter: { all: [{ field: "status", op: "in", value: ["neu", "aktiv"] }, { field: "since", op: ">=", value: "2025-01-01" }] },
    sort: [{ field: "since", dir: "desc" }], limit: 100,
  }, "Filter all, in, >=, Sortierung, Limit");
  q("offene-aufgaben", {
    table: "aufgaben", title: "Offene Aufgaben", columns: ["title", "status", "due", "priority"],
    filter: { all: [{ field: "status", op: "!=", value: "erledigt" }] },
    sort: [{ field: "due", dir: "asc" }, { field: "priority", dir: "asc" }],
  }, "!=, zwei Sortierfelder, leere Fälligkeit steht am Ende");
  q("kunden-pro-status", {
    table: "kunden", title: "Kunden pro Status", groupBy: "status", sort: [{ field: "count", dir: "desc" }],
  }, "groupBy mit Anzahl");
  q("vip-kunden", {
    table: "kunden", title: "VIP-Kunden", columns: ["name", "status", "rating"],
    filter: { all: [{ field: "vip", op: "=", value: true }] }, sort: [{ field: "name", dir: "asc" }],
  }, "bool, Textsortierung");
  q("handwerk", {
    table: "kunden", title: "Handwerk", columns: ["name", "tags"],
    filter: { all: [{ field: "tags", op: "contains", value: "Handwerk" }] },
  }, "contains auf einer Liste");

  sonst(P, "formular", "formulare", "kunden", {
    api: 1, table: "kunden", title: "Kunde",
    groups: [{ title: "Allgemein", fields: ["name", "status", "vip"] }, { title: "Weiteres", fields: ["since", "rating", "notes", "tags"] }],
    readonly: ["since"],
  }, "ENTWURF, noch nicht umgesetzt", {});
  sonst(P, "vorlage", "vorlagen", "neue-aufgabe", {
    api: 1, table: "aufgaben", title: "Neue Aufgabe", values: { status: "offen", due: "{heute}" },
  }, "ENTWURF, noch nicht umgesetzt", {});

  put(P, "LIESMICH.txt",
`kunden-demo: sauberes Beispielprojekt für Tabellen, Abfragen und Formulare.

Alles liegt in .monacoframe\\ (Format: siehe daten\\FORMAT.md im MonacoFrame-Projekt).
Zwei Tabellen (kunden, aufgaben), fünf Abfragen, ein Formular und eine Vorlage.
Alle Dateien sind gültig und im festen Schreibformat.

Dieser Ordner ist zum Üben. Bitte hier keine echten Daten ablegen.
`);
  put(P, "notizen.md", "# Notizen\n\nEine normale Datei im Projekt, damit der Ordner wie ein echtes Projekt aussieht.\n");
}

// =====================================================================
// grenzfaelle-demo: Sonderfälle und absichtlich kaputte Dateien
// =====================================================================
{
  const P = "grenzfaelle-demo";
  const A = [{ key: "a", label: "A", type: "text" }];
  const small = { api: 1, title: "Klein", columns: A };
  const dOk = (rows) => ({ api: 1, nextId: rows.length + 1, rows });

  // --- gültig ---
  const uCols = [
    { key: "text", label: "Text", type: "text" },
    { key: "note", label: "Notiz", type: "longtext" },
    { key: "tags", label: "Tags", type: "list" },
  ];
  tabelle(P, "umlaute", { api: 1, title: "Zeichen", columns: uCols }, "Tabelle für Sonderzeichen");
  daten(P, "umlaute", dOk([
    { id: 1, text: "ÄÖÜ äöü ß", note: "Zeile 1\nZeile 2\n\nZeile 4", tags: ["Größe", "Café"] },
    { id: 2, text: "Smiley 😀 und 𝄞 (Zeichen außerhalb der Grundebene)" },
    { id: 3, text: "Anführungszeichen \" und Rückstrich \\ und Tab\tdazwischen" },
    { id: 4, text: "<b>fett</b> & \"gut\" > 3" },
    { id: 5, text: "Steuerzeichen \u0001 und \u001f mitten drin" },
    { id: 6, text: "日本語 العربية Ελληνικά" },
  ]), uCols, "Umlaute, Zeichen über U+FFFF, Maskierung, <>&, Steuerzeichen", {});

  tabelle(P, "leer", small, "Tabelle ohne Datendatei = leere Tabelle", {});

  const ukCols = [{ key: "a", label: "A", type: "text", "x-hinweis": "unbekannte Spaltenangabe" }];
  tabelle(P, "unbekannt", { api: 1, title: "Unbekannte Schlüssel", columns: ukCols, zusatz: { wichtig: true } }, "unbekannte Schlüssel oben und in der Spalte bleiben erhalten");
  daten(P, "unbekannt", {
    api: 1, nextId: 3, rows: [{ id: 1, a: "eins", legacy: "alte Spalte", z: [1, 2] }, { id: 2, a: "zwei" }], rest: "bleibt",
  }, ukCols, "unbekannte Schlüssel oben und im Datensatz bleiben erhalten", {});

  // CRLF und BOM: gültig, aber nicht im Schreibformat
  tabelle(P, "crlf", small, "wird mit CRLF gelesen", {});
  put(P, `${MF}tabellen/crlf.tabelle.json`, canon("tabelle", small).replace(/\n/g, "\r\n"));
  expect[P]["tabelle/crlf"] = { canonical: false };
  daten(P, "crlf", dOk([{ id: 1, a: "x" }]), A, "CRLF-Zeilenenden werden gelesen, beim Speichern entsteht LF", {});
  put(P, `${MF}daten/crlf.daten.json`, canon("daten", dOk([{ id: 1, a: "x" }]), A).replace(/\n/g, "\r\n"));
  expect[P]["daten/crlf"] = { canonical: false };
  tabelle(P, "bom", small, "wird mit BOM gelesen", {});
  put(P, `${MF}tabellen/bom.tabelle.json`, "\ufeff" + canon("tabelle", small));
  expect[P]["tabelle/bom"] = { canonical: false };
  daten(P, "bom", dOk([{ id: 1, a: "x" }]), A, "BOM wird ignoriert, beim Speichern entfällt er", {});
  put(P, `${MF}daten/bom.daten.json`, "\ufeff" + canon("daten", dOk([{ id: 1, a: "x" }]), A));
  expect[P]["daten/bom"] = { canonical: false };

  const gCols = [{ key: "n", label: "N", type: "number", integer: true }];
  tabelle(P, "gross", { api: 1, title: "20000 Zeilen", columns: gCols }, "genau am Zeilenlimit", {});
  daten(P, "gross", dOk(Array.from({ length: 20000 }, (_, i) => ({ id: i + 1, n: i + 1 }))), gCols, "genau 20 000 Datensätze: erlaubt", {});

  // --- Wertwarnungen ---
  const wCols = [
    { key: "titel", label: "Titel", type: "text", required: true },
    { key: "art", label: "Art", type: "choice", choices: ["a", "b", "c"] },
    { key: "zahl", label: "Zahl", type: "number", integer: true, min: 1, max: 10 },
    { key: "datum", label: "Datum", type: "date" },
    { key: "ja", label: "Ja", type: "bool" },
    { key: "liste", label: "Liste", type: "list" },
  ];
  tabelle(P, "werte", { api: 1, title: "Werte", columns: wCols }, "alle Typen für Wertprüfung und Abfragen", {});
  const wRows = [
    { id: 1, titel: "Gültig", art: "a", zahl: 5, datum: "2026-12-27", ja: true, liste: ["x", "y"] },
    { id: 2, art: "b" },
    { id: 3, titel: "Auswahl", art: "x" },
    { id: 4, titel: "Zu groß", zahl: 11 },
    { id: 5, titel: "Kommazahl", zahl: 2.5 },
    { id: 6, titel: "Zahl als Text", zahl: "5" },
    { id: 7, titel: "Datum falsch", datum: "2026-02-30" },
    { id: 8, titel: "Datum Text", datum: "morgen" },
    { id: 9, titel: "Datum Zahl", datum: 20261227 },
    { id: 10, titel: "Zeile1\nZeile2" },
    { id: 11, titel: "x".repeat(1001) },
    { id: 12, titel: "Ja als Text", ja: "ja" },
    { id: 13, titel: "Liste als Text", liste: "a" },
    { id: 14, titel: "Liste mit Zahl", liste: ["a", 1] },
    { id: 15, titel: "Leere Werte", art: null, zahl: "", datum: "", liste: [] },
    { id: 16, titel: "Liste zu lang", liste: Array.from({ length: 101 }, (_, i) => "e" + i) },
  ];
  daten(P, "werte", { api: 1, nextId: 5, rows: wRows }, wCols, "16 Datensätze mit je einer Warnung (Nr. 1 und 15 sind gültig); nextId absichtlich zu klein", {
    warnings: [
      ["nextid-zu-klein"], ["pflicht-fehlt", 2, "titel"], ["wert-auswahl", 3, "art"], ["wert-bereich", 4, "zahl"],
      ["wert-bereich", 5, "zahl"], ["wert-typ", 6, "zahl"], ["wert-datum", 7, "datum"], ["wert-datum", 8, "datum"],
      ["wert-typ", 9, "datum"], ["wert-lang", 10, "titel"], ["wert-lang", 11, "titel"], ["wert-typ", 12, "ja"],
      ["wert-typ", 13, "liste"], ["wert-typ", 14, "liste"], ["wert-lang", 16, "liste"],
    ],
  });

  // --- Datei-Fehler in Daten (je eine gültige Tabelle dazu) ---
  const dCase = (name, text, code, why_, ro) => {
    tabelle(P, name, small, "gültige Tabelle für den Datenfehler", {});
    roh(P, "daten", "daten", name, text, why_, { errors: [code], readonly: !!ro });
  };
  dCase("d-json-kaputt", '{"api": 1, "nextId": 2, "rows": [\n    {"id": 1, "a": "x"},\n  ]\n}\n', "json-ungueltig", "Komma vor der schließenden Klammer");
  dCase("d-ohne-api", '{\n  "nextId": 2,\n  "rows": []\n}\n', "api-fehlt", "kein api");
  dCase("d-api-neuer", '{\n  "api": 2,\n  "nextId": 1,\n  "rows": []\n}\n', "api-neuer", "api 2: schreibgeschützt anzeigen", true);
  dCase("d-ohne-rows", '{\n  "api": 1,\n  "nextId": 1\n}\n', "zeilen-fehlen", "rows fehlt");
  dCase("d-zeile-kein-objekt", '{\n  "api": 1,\n  "nextId": 3,\n  "rows": [\n    1,\n    2\n  ]\n}\n', "zeile-kein-objekt", "Datensätze sind Zahlen");
  dCase("d-id-fehlt", '{\n  "api": 1,\n  "nextId": 2,\n  "rows": [\n    {"a": "x"}\n  ]\n}\n', "id-ungueltig", "Datensatz ohne id");
  dCase("d-id-doppelt", '{\n  "api": 1,\n  "nextId": 3,\n  "rows": [\n    {"id": 1, "a": "x"},\n    {"id": 1, "a": "y"}\n  ]\n}\n', "id-doppelt", "zwei Datensätze mit id 1");
  dCase("d-zu-viele-zeilen", canon("daten", dOk(Array.from({ length: 20001 }, (_, i) => ({ id: i + 1 }))), A), "zu-viele-zeilen", "20 001 Datensätze");

  // --- Datei-Fehler in Tabellen ---
  const tCase = (name, text, code, why_, ro) => roh(P, "tabelle", "tabellen", name, text, why_, { errors: [code], readonly: !!ro });
  tCase("t-json-kaputt", '{\n  "api": 1,\n  "columns": [\n', "json-ungueltig", "Datei bricht ab");
  tCase("t-ohne-api", '{\n  "columns": [\n    {"key": "a", "type": "text"}\n  ]\n}\n', "api-fehlt", "kein api");
  tCase("t-api-neuer", '{\n  "api": 2,\n  "columns": [\n    {"key": "a", "type": "text"}\n  ]\n}\n', "api-neuer", "api 2: schreibgeschützt anzeigen", true);
  tCase("t-ohne-spalten", '{\n  "api": 1,\n  "columns": []\n}\n', "spalten-fehlen", "keine Spalte");
  tCase("t-spalte-ungueltig", '{\n  "api": 1,\n  "columns": [\n    {"key": "Name", "type": "text"}\n  ]\n}\n', "spalte-ungueltig", "Schlüssel mit Großbuchstaben");
  tCase("t-spalten-doppelt", '{\n  "api": 1,\n  "columns": [\n    {"key": "a", "type": "text"},\n    {"key": "a", "type": "number"}\n  ]\n}\n', "spalten-doppelt", "zweimal a");
  tCase("t-spalte-id", '{\n  "api": 1,\n  "columns": [\n    {"key": "id", "type": "number"}\n  ]\n}\n', "spalte-reserviert", "id ist reserviert");
  tCase("t-typ-unbekannt", '{\n  "api": 1,\n  "columns": [\n    {"key": "a", "type": "foto"}\n  ]\n}\n', "typ-unbekannt", "Typ foto gibt es nicht");
  tCase("t-auswahl-fehlt", '{\n  "api": 1,\n  "columns": [\n    {"key": "a", "type": "choice"}\n  ]\n}\n', "auswahl-fehlt", "choice ohne choices");
  tCase("t-zu-viele-spalten", canon("tabelle", { api: 1, columns: Array.from({ length: 101 }, (_, i) => ({ key: "c" + (i + 1), type: "text" })) }), "zu-viele-spalten", "101 Spalten");
  roh(P, "daten", "daten", "t-typ-unbekannt", '{\n  "api": 1,\n  "nextId": 1,\n  "rows": []\n}\n', "Daten zu einer fehlerhaften Tabelle", { errors: ["tabelle-fehlerhaft"] });

  // --- Namen, Waisen, ignorierte Dateien ---
  roh(P, "daten", "daten", "waise", '{\n  "api": 1,\n  "nextId": 1,\n  "rows": []\n}\n', "Daten ohne Tabelle", { errors: ["tabelle-fehlt"] });
  roh(P, "tabelle", "tabellen", "Gross-Klein", canon("tabelle", small), "Großbuchstaben im Namen", { errors: ["name-ungueltig"] });
  roh(P, "tabelle", "tabellen", "ab_c", canon("tabelle", small), "Unterstrich im Namen", { errors: ["name-ungueltig"] });
  put(P, `${MF}daten/notizen.txt`, "Dateien, die nicht auf .daten.json enden, werden ignoriert.\n");

  // --- Abfragen auf werte ---
  const q = (name, obj, why_, e) => sonst(P, "abfrage", "abfragen", name, { api: 1, ...obj }, why_, e ?? {});
  q("abfrage-ok", {
    table: "werte", title: "Alle Operatoren", columns: ["titel", "art", "zahl"],
    filter: { any: [
      { field: "zahl", op: ">=", value: 5 }, { field: "art", op: "in", value: ["a", "b"] },
      { field: "titel", op: "contains", value: "gül" }, { field: "datum", op: "notempty" },
      { field: "ja", op: "=", value: true }, { field: "liste", op: "contains", value: "x" },
      { field: "id", op: ">", value: 2 }, { field: "art", op: "empty" }, { field: "titel", op: "starts", value: "Z" },
    ] },
    sort: [{ field: "zahl", dir: "desc" }, { field: "id", dir: "asc" }], limit: 10,
  }, "alle Operatoren einmal, any");
  q("abfrage-gruppe", { table: "werte", groupBy: "art", sort: [{ field: "count", dir: "desc" }] }, "groupBy, sort nach count");
  q("abfrage-feld", { table: "werte", filter: { all: [{ field: "nope", op: "=", value: "x" }] } }, "unbekanntes Feld", { errors: ["feld-unbekannt"] });
  q("abfrage-operator", { table: "werte", filter: { all: [{ field: "titel", op: "<", value: "m" }] } }, "< passt nicht zu text", { errors: ["operator-ungueltig"] });
  q("abfrage-wert", { table: "werte", filter: { all: [{ field: "zahl", op: ">=", value: "abc" }] } }, "Text statt Zahl", { errors: ["wert-ungueltig"] });
  q("abfrage-verschachtelt", { table: "werte", filter: { all: [{ any: [{ field: "zahl", op: "=", value: 1 }] }] } }, "Verschachtelung ist nicht erlaubt", { errors: ["wert-ungueltig"] });
  q("abfrage-ohne-tabelle", { table: "gibtsnicht" }, "Tabelle existiert nicht", { errors: ["tabelle-fehlt"] });
  q("abfrage-tabelle-kaputt", { table: "t-typ-unbekannt" }, "Tabelle ist fehlerhaft", { errors: ["tabelle-fehlerhaft"] });
  roh(P, "abfrage", "abfragen", "abfrage-json", '{"api": 1, "table": "werte", "filter": }\n', "kein JSON", { errors: ["json-ungueltig"] });
  roh(P, "abfrage", "abfragen", "abfrage-api-neuer", '{\n  "api": 2,\n  "table": "werte"\n}\n', "api 2", { errors: ["api-neuer"], readonly: true });

  put(P, "LIESMICH.txt",
`grenzfaelle-demo: Sonderfälle und absichtlich kaputte Dateien.

Was jede Datei zeigen soll, steht in ERWARTET.md.
Die Dateien, deren Name mit d-, t- oder abfrage- beginnt (außer abfrage-ok und
abfrage-gruppe), sind absichtlich fehlerhaft. Bitte nicht reparieren, sie sind Testfälle.

Dieser Ordner ist zum Üben. Bitte hier keine echten Daten ablegen.
`);
}

// =====================================================================
// Erwartung als Datei für Mensch und Test
// =====================================================================
{
  const P = "grenzfaelle-demo";
  const md = ["# Erwartete Ergebnisse", "",
    "Jede Zeile: Datei, erwartetes Ergebnis, Zweck. `ok` heißt: gültig und schon im festen Schreibformat.",
    "`ok, Format neu` heißt: gültig, wird aber beim Speichern im festen Schreibformat neu geschrieben.",
    "Die Fehlercodes stehen in daten\\FORMAT.md im MonacoFrame-Projekt.",
    "Die Abfragen (abfragen/…) zeigt MonacoFrame ab M3 als Ergebnis; bei einem Fehler steht dort die Stelle (zum Beispiel „Bedingung 1“) und der Grund.", ""];
  md.push("| Datei | Ergebnis | Zweck |", "|---|---|---|");
  for (const [key, e] of Object.entries(expect[P])) {
    const [kind, name] = key.split("/");
    let res = "ok";
    if (e.errors?.length) res = "Fehler `" + e.errors.join("`, `") + "`" + (e.readonly ? " (schreibgeschützt)" : "");
    else if (e.warnings?.length) res = "Warnungen: " + e.warnings.map(w => "`" + w.join(" ") + "`").join(", ");
    else if (e.canonical === false) res = "ok, Format neu";
    md.push(`| ${kind}/${name} | ${res} | ${why[P + "|" + key] ?? ""} |`);
  }
  md.push("", "Nicht als Datei vorhanden: `zu-gross` (Datei über 20 MB). Das prüft der Test mit einer",
    "künstlich großen Eingabe, damit hier keine 20-MB-Datei liegt.", "",
    "`daten/notizen.txt` endet nicht auf `.daten.json` und wird ignoriert: es taucht in keiner Liste auf.", "");
  put(P, "ERWARTET.md", md.join("\n"));
}
return { files: [...files.values()], expect, why };
}
