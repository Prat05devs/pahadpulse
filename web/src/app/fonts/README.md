# Fonts

Self-hosted so `next build` never fetches from Google (see the comment in `../layout.tsx`).

| File | Source (google/fonts, `ofl/`) | Axes |
|---|---|---|
| `inter-latin.woff2` | `inter/Inter[opsz,wght].ttf`, `opsz` dropped to its default | `wght` 100–900 |
| `plus-jakarta-sans-latin.woff2` | `plusjakartasans/PlusJakartaSans[wght].ttf` | `wght` 200–800 |

Both are cut to Google Fonts' own `latin` + `latin-ext` unicode ranges, which include `₹`,
with every OpenType feature kept (the UI uses `tabular-nums`). To regenerate, with
`pip install "fonttools[woff]"`:

```sh
RANGES="U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD,U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF"
python -m fontTools.varLib.instancer "Inter[opsz,wght].ttf" opsz=drop -o inter-wght.ttf
python -m fontTools.subset inter-wght.ttf --unicodes="$RANGES" --layout-features='*' --flavor=woff2 --output-file=inter-latin.woff2
python -m fontTools.subset "PlusJakartaSans[wght].ttf" --unicodes="$RANGES" --layout-features='*' --flavor=woff2 --output-file=plus-jakarta-sans-latin.woff2
```

Licences: `Inter-OFL.txt`, `PlusJakartaSans-OFL.txt` (SIL Open Font License 1.1).
