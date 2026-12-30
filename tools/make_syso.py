#!/usr/bin/env python3
"""make_syso.py: makes rsrc_windows_amd64.syso from an .ico file.

Go links a *.syso file next to the Go files into the program; it holds the icon
of the .exe. This does what

    windres -O coff -F pe-x86-64 -o cmd/monacoframe/rsrc_windows_amd64.syso monacoframe.rc

does (monacoframe.rc: `3 ICON "monacoframe.ico"`), without windres. Wails looks
for the icon under the number 3.

    python3 tools/make_syso.py icon/monacoframe.ico cmd/monacoframe/rsrc_windows_amd64.syso
"""
import struct
import sys

RT_ICON, RT_GROUP_ICON = 3, 14
ICON_GROUP_ID = 3     # the number under which Wails expects the icon
LANG = 0x0409         # English (US), as windres writes it

def read_ico(path):
    data = open(path, "rb").read()
    reserved, kind, count = struct.unpack_from("<HHH", data, 0)
    if reserved != 0 or kind != 1 or count == 0:
        raise SystemExit(f"{path} is not an .ico file")
    images = []
    for i in range(count):
        w, h, colors, _, planes, bits, size, offset = struct.unpack_from("<BBBBHHII", data, 6 + 16 * i)
        images.append(dict(w=w, h=h, colors=colors, planes=planes, bits=bits, data=data[offset:offset + size]))
    return images

def build(images):
    """The resource tree: type -> name -> language -> data. Returns the bytes of
    the section and the places (offsets) of the data addresses that the linker
    has to relocate."""
    # (type, name, data) in the order of the tree: icons first (type 3), then
    # the group (type 14). Ids of the icons: 1, 2, 3 ...
    group = struct.pack("<HHH", 0, 1, len(images))
    for number, im in enumerate(images, 1):
        group += struct.pack("<BBBBHHIH", im["w"], im["h"], im["colors"], 0, im["planes"], im["bits"],
                             len(im["data"]), number)
    types = [
        (RT_ICON, [(number, im["data"]) for number, im in enumerate(images, 1)]),
        (RT_GROUP_ICON, [(ICON_GROUP_ID, group)]),
    ]

    def directory(entries):
        # entries: list of (id, offset, is_directory); sorted by id
        out = struct.pack("<IIHHHH", 0, 0, 0, 0, 0, len(entries))
        for ident, offset, is_dir in sorted(entries):
            out += struct.pack("<II", ident, offset | (0x80000000 if is_dir else 0))
        return out

    # Sizes are known in advance, so the offsets can be computed first.
    root_size = 16 + 8 * len(types)
    offset = root_size
    type_dirs, name_dirs = [], []  # (type, offset) and (offset, name, data)
    # directory of each type: one entry per name
    type_offsets = {}
    for kind, names in types:
        type_offsets[kind] = offset
        offset += 16 + 8 * len(names)
    # directory of each name: one language
    name_offsets = {}
    for kind, names in types:
        for name, _ in names:
            name_offsets[(kind, name)] = offset
            offset += 16 + 8
    # data entries
    entry_offsets = {}
    for kind, names in types:
        for name, _ in names:
            entry_offsets[(kind, name)] = offset
            offset += 16
    # the data itself, each aligned to 4 bytes
    data_offsets = {}
    blobs = []
    for kind, names in types:
        for name, blob in names:
            data_offsets[(kind, name)] = offset
            blobs.append(blob)
            offset += (len(blob) + 3) & ~3

    section = directory([(kind, type_offsets[kind], True) for kind, _ in types])
    for kind, names in types:
        section += directory([(name, name_offsets[(kind, name)], True) for name, _ in names])
    for kind, names in types:
        for name, _ in names:
            section += directory([(LANG, entry_offsets[(kind, name)], False)])
    relocations = []
    for kind, names in types:
        for name, blob in names:
            relocations.append(len(section))  # the field "OffsetToData"
            section += struct.pack("<IIII", data_offsets[(kind, name)], len(blob), 0, 0)
    for blob in blobs:
        section += blob + b"\0" * (-len(blob) % 4)
    assert len(section) == offset
    return section, relocations

def coff(section, relocations):
    header_size, section_header_size = 20, 40
    raw_pointer = header_size + section_header_size
    reloc_pointer = raw_pointer + len(section)
    symbol_pointer = reloc_pointer + 10 * len(relocations)
    # IMAGE_FILE_HEADER: AMD64, 1 section, no time, the symbol table, 1 symbol
    out = struct.pack("<HHIIIHH", 0x8664, 1, 0, symbol_pointer, 1, 0, 0)
    # the section: initialised data, 4 byte aligned, readable (as windres)
    out += struct.pack("<8sIIIIIIHHI", b".rsrc", 0, 0, len(section), raw_pointer, reloc_pointer, 0,
                       len(relocations), 0, 0x40300040)
    out += section
    # relocations: IMAGE_REL_AMD64_ADDR32NB against the symbol 0
    for place in relocations:
        out += struct.pack("<IIH", place, 0, 3)
    # the symbol ".rsrc" (static, in section 1), then the (empty) string table
    out += struct.pack("<8sIhHBB", b".rsrc", 0, 1, 0, 3, 0)
    out += struct.pack("<I", 4)
    return out

def main():
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    section, relocations = build(read_ico(sys.argv[1]))
    open(sys.argv[2], "wb").write(coff(section, relocations))

if __name__ == "__main__":
    main()
