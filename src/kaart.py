"""src/osm.json (Overpass, OpenStreetMap ODbL) -> img/kaart.svg: street map around Beeklaan 374, pin exactly in the centre."""
import json
import math
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
LAT, LON, W, H = 52.07774, 4.277761, 1600, 1000
MPP = .8  # metres per svg unit
KX, KY = 111320 * math.cos(math.radians(LAT)) / MPP, 110574 / MPP
MAIN = {"motorway", "trunk", "primary", "secondary", "tertiary"}
STREET = {"residential", "living_street", "unclassified", "service", "pedestrian"}
LABELS = ["Beeklaan", "Laan van Meerdervoort", "Weimarstraat", "Valkenboslaan", "Edisonstraat", "Fultonstraat", "Galileïstraat",
          "Copernicusstraat", "Regentesselaan", "Conradkade", "Suezkade", "Valkenboskade", "Reinkenstraat"]

layers = {k: [] for k in ("building", "water", "waterway", "street", "main", "bee")}
named, near = {}, {}
for e in json.loads((ROOT / "src" / "osm.json").read_text(encoding="utf-8"))["elements"]:
    pts = [(round(W / 2 + (p["lon"] - LON) * KX, 1), round(H / 2 - (p["lat"] - LAT) * KY, 1)) for p in e.get("geometry", []) if p]
    if not any(-60 < x < W + 60 and -60 < y < H + 60 for x, y in pts):
        continue
    t = e.get("tags", {})
    h, n = t.get("highway"), t.get("name")
    kind = ("building" if "building" in t else "water" if t.get("natural") == "water" else "waterway" if "waterway" in t
            else "bee" if n == "Beeklaan" and h in MAIN | STREET else "main" if h in MAIN else "street" if h in STREET else None)
    if not kind:
        continue
    layers[kind].append("M" + "L".join(f"{x:g} {y:g}" for x, y in pts))
    if h in MAIN | STREET and n in LABELS:
        near[n] = min([near.get(n, 1e9)] + [math.dist(p, (W / 2, H / 2)) * MPP for p in pts])
        for a, b in zip(pts, pts[1:]):
            m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
            if 180 < m[0] < W - 180 and 80 < m[1] < H - 80 and math.dist(m, (W / 2, H / 2)) > 130:
                named.setdefault(n, []).append((math.dist(a, b), m, math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))))
css = {"building": 'fill="#d3d8dd"', "water": 'fill="#b9cbd9"', "waterway": 'stroke="#b9cbd9" stroke-width="14"', "street": 'stroke="#fff" stroke-width="9"',
       "main": 'stroke="#fff" stroke-width="18"', "bee": 'stroke="#111417" stroke-width="18"'}
g = "".join(f'<path d="{"".join(layers[k])}" {css[k]}/>' for k in layers if layers[k])
txt, used = "", []
for n in LABELS:
    for _, m, a in sorted(named.get(n, []), reverse=True):
        if all(math.dist(m, u) > 170 for u in used):
            a = a - 180 if a > 90 else a + 180 if a < -90 else a
            used.append(m)
            style = 'fill="#fff"' if n == "Beeklaan" else 'fill="#3b4148" stroke="#fff"'
            txt += f'<text x="{m[0]:.0f}" y="{m[1]:.0f}" dy="5" transform="rotate({a:.1f} {m[0]:.0f} {m[1]:.0f})" {style}>{n}</text>'
            break
svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}"><rect width="{W}" height="{H}" fill="#e6e9ec"/><g fill="none" stroke-linecap="round" stroke-linejoin="round">{g}</g>'
       f'<g font-family="Arial,sans-serif" font-size="19" font-weight="600" text-anchor="middle" paint-order="stroke" stroke-width="5" stroke-linejoin="round">{txt}</g></svg>')
(ROOT / "img" / "kaart.svg").write_text(svg, encoding="utf-8", newline="\n")
print(len(svg) // 1024, "KB", {k: len(v) for k, v in layers.items()}, {k: round(v) for k, v in near.items()})
