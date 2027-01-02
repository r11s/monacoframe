package frontend

import "testing"

// The program carries the whole user interface: a file that is missing here is a window that stays empty.
func TestFilesHoldTheInterface(t *testing.T) {
	for _, name := range []string{"index.html", "style.css", "js/app.js", "vendor/monaco/monaco.js", "vendor/monaco/editor.worker.js", "manual/manual.en.md", "plugins/vim-colors/plugin.json", "templates/code-page.html", "templates/markdown.css", "templates/print.css", "templates/svg.css", "img"} {
		if _, err := Files.Open(name); err != nil {
			t.Errorf("%s is not in the program: %v", name, err)
		}
	}
}
