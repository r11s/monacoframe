// jsonlanguage.js: JSON as a language of the editor. The Monaco that is part of MonacoFrame has the coloring of 84
// languages (Monarch), but JSON is not one of them: it comes with the JSON language service, which needs a worker of its
// own and is left out (tools/build-monaco.mjs). So JSON files were plain text. This gives them a name, a coloring
// (keys, strings, numbers, true/false/null, brackets, and the comments that JSON with comments has), brackets and
// quotes that close themselves. Formatting is in jsonformat.js.

export const extensions = [".json", ".jsonc", ".geojson", ".webmanifest", ".har", ".code-workspace"];

// Teaches Monaco the JSON language: brackets and quotes that close themselves, and the colors of keys, values, numbers,
// words and comments (for .jsonc files).
export function register(monaco) {
  monaco.languages.register({ id: "json", extensions, aliases: ["JSON", "json"], mimetypes: ["application/json"] });
  monaco.languages.setLanguageConfiguration("json", {
    comments: { lineComment: "//", blockComment: ["/*", "*/"] },
    brackets: [["{", "}"], ["[", "]"]],
    autoClosingPairs: [
      { open: "{", close: "}", notIn: ["string"] },
      { open: "[", close: "]", notIn: ["string"] },
      { open: '"', close: '"', notIn: ["string"] },
    ],
    surroundingPairs: [{ open: "{", close: "}" }, { open: "[", close: "]" }, { open: '"', close: '"' }],
  });
  monaco.languages.setMonarchTokensProvider("json", {
    tokenizer: {
      root: [
        [/"(?:[^"\\]|\\.)*"(?=\s*:)/, "string.key.json"],
        [/"(?:[^"\\]|\\.)*"/, "string.value.json"],
        [/"(?:[^"\\]|\\.)*$/, "string.invalid"],
        [/-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/, "number.json"],
        [/\b(?:true|false|null)\b/, "keyword.json"],
        [/[{}[\]]/, "delimiter.bracket.json"],
        [/,/, "delimiter.comma.json"],
        [/:/, "delimiter.colon.json"],
        [/\/\/.*$/, "comment.line.json"],
        [/\/\*/, "comment.block.json", "@comment"],
        [/\s+/, "white"],
      ],
      comment: [
        [/[^*/]+/, "comment.block.json"],
        [/\*\//, "comment.block.json", "@pop"],
        [/[*/]/, "comment.block.json"],
      ],
    },
  });
}
