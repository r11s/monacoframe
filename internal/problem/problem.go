// Package problem is the one kind of error that the user interface can explain: a code and a detail. The window
// turns the code into a sentence in the language of the user (frontend/js/i18n.js, "err_" + code). Codes that only
// one package uses are in that package; the codes that several packages use are here.
package problem

// Codes of the errors that several packages give.
const (
	IsDir      = "isDir"
	TooLarge   = "tooLarge"
	NotUTF8    = "notUtf8"
	Binary     = "binary"
	ReadOnly   = "readOnly"
	Changed    = "changed"    // the file was changed by another program since it was read
	Exists     = "exists"     // there is something with that name already
	BadName    = "badName"    // the name cannot be the name of a file or folder
	Inside     = "inside"     // a folder cannot go into itself
	NoTrash    = "noTrash"    // the item cannot be moved to the trash (the user may delete it for good)
	NotRegular = "notRegular" // not a normal file (hex view: a folder, a pipe, a device)
)

// Error is an error with a code for the user interface.
type Error struct {
	Code   string
	Detail string // a number or a name for the sentence, may be empty
}

func (e *Error) Error() string { return e.Code + " " + e.Detail }

// New makes an error with the code and the detail.
func New(code, detail string) *Error { return &Error{Code: code, Detail: detail} }
