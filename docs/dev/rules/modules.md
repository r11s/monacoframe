# Modules and imports

The code of the window is split in folders (`app/ editor/ preview/ ui/ settings/`). The rules say who may know whom.

**M1. Only `app/` imports `backend.js`.** The other folders get the calls of the back end handed over by `app/start.js`
(`hexview.init(onError, backend.fileSection)` and so on). A view module can therefore be tested without Go and without Wails.

Since 2026-12-31 · review by 2027-06-30 · status: decided · checked by: `tools/test-logic.mjs`

**M2. All calls of the back end are in one file, `frontend/js/backend.js`.** The names of the Go methods are written
there and nowhere else. `internal/app/names_test.go` checks that every name exists as a method of `FileService` or
`WebService`, and that the full name of the service (`monacoframe/internal/app.FileService.`) is right. A wrong name
would otherwise show up only when someone clicks, or as an empty window.

Since 2026-12-31 · review by 2027-06-30 · status: decided · checked by: `internal/app/names_test.go`

**M3. Imports go in one direction, no cycles.** A module does not import a module that imports it.

Since 2026-12-31 · review by 2027-06-30 · status: proposal (open) · checked by: a test for cycles (planned)
