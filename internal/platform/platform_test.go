package platform

import "testing"

func TestCheckWindowsPath(t *testing.T) {
	for _, path := range []string{
		`C:\Users\x\a.txt`, `C:\Users\x\a b (1).txt`, `\\server\share\a.txt`, `C:\Users\x\ä#&%.txt`, "/home/x/a.txt",
	} {
		if err := checkWindowsPath(path); err != nil {
			t.Errorf("%q: %v", path, err)
		}
	}
	for _, path := range []string{
		`C:\Users\x\*`, `C:\Users\x\*.*`, `C:\Users\x\a?.txt`, `C:\Users\x\a"` + ` /other`, `C:\Users\x\a".txt`, `"`,
	} {
		if err := checkWindowsPath(path); err == nil {
			t.Errorf("%q: allowed", path)
		}
	}
}
