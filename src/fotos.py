"""Real photos (Wikimedia Commons) -> img/*.webp + src/fotos.json for the credits page. Run once from the project root."""
import json, os, glob, numpy as np
from PIL import Image, ImageFilter, ImageOps
S = "src/orig/"  # originals, not in git
P = json.load(open(S + "picked.json", encoding="utf-8"))
# new name: (source, crop box in fractions or None, what it shows)
F = {
    "monteur": ("s-motor", None, "Monteur werkt aan een motor onder de motorkap"),
    "werkbank": ("hero", (.12, .1, .92, 1), "Dynamo op een houten werkbank tussen andere onderdelen"),
    "dynamo": ("p-dynamo", None, "Dynamo met riempoelie, van opzij"),
    "dynamo-achter": ("p-dynamo-achter", None, "Achterkant van een dynamo met gelijkrichter en aansluitingen"),
    "regelaar": ("p-regelaar", None, "Spanningsregelaar en aansluitbout op een dynamo"),
    "doorsnede": ("doorsnede", None, "Opengewerkte dynamo met zicht op poelie, rotor en koperen wikkeling"),
    "dynamo-motor": ("motorruimte", None, "Dynamo op zijn plek in de motor, aangedreven door de multiriem"),
    "startmotor": ("p-startmotor", None, "Startmotor met startrelais"),
    "startmotor-motor": ("startmotor-motor", None, "Startmotor gemonteerd op een motorblok"),
    "accu-wissel": ("s-accu", None, "Monteur plaatst een accu in de motorruimte"),
    "accu-auto": ("accu", None, "Accu op zijn plek in de motorruimte van een auto"),
    "airco": ("s-airco", None, "Monteur met aircoslangen naast een auto"),
    "diagnose": ("s-laptop", None, "Diagnose met een laptop bij een geopende motorkap"),
    "gereedschap": ("s-wand", None, "Wand met steeksleutels en ander gereedschap"),
    "bedrading": ("s-draden", (0, .1, 1, .85), "Bedrading en stekkers in de motorruimte"),
    "motorfiets": ("motorfiets", None, "Motorblok van een motorfiets"),
    "dashboard": ("dashboard", (0, .1, 1, .95), "Dashboard met brandend acculampje"),
    "vrachtwagen": ("daf", None, "Grijze DAF-vrachtwagen met oplegger op de weg"),
    "vrachtwagen-laden": ("truck", None, "Vrachtwagen bij een laadperron"),
    "touringcar": ("bus", None, "Witte touringcar in de stad"),
    "jachthaven": ("jachthaven", None, "Motorboten in een jachthaven"),
    "jachthaven-palen": ("jachthaven3", None, "Jachthaven met meerpalen en jachten"),
    "scheepsmotor": ("scheepsdiesel", (0, .05, 1, .95), "Scheepsdiesel met de dynamo aan de voorkant"),
    "beeklaan": ("beeklaan2", (0, .2, 1, .92), "De Beeklaan in Den Haag, hoek Copernicusstraat"),
}
def unyellow(im):
    """The product shots lie on yellow card: replace the card by the light grey of the site and take the yellow glow off the metal."""
    a = np.asarray(im.convert("RGB")).astype(float); mx, mn = a.max(2), a.min(2); sat = (mx - mn) / np.maximum(mx, 1)
    h = np.asarray(im.convert("HSV"))[..., 0].astype(float) * 360 / 255
    card = (h > 34) & (h < 62) & (sat > .55) & (mx > 60)
    m = Image.fromarray((card * 255).astype("uint8")).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(1.2))
    m = np.asarray(m)[..., None] / 255.
    g = a.mean(2, keepdims=True); spill = np.clip(1 - np.abs(h - 48) / 22, 0, 1)[..., None]; a = a * (1 - spill) + g * spill
    return Image.fromarray((a * (1 - m) + np.array([238, 241, 244.]) * m).clip(0, 255).astype("uint8"))
for f in glob.glob("img/*.webp"): os.remove(f)
cred = []
for n, (src, box, alt) in F.items():
    im = ImageOps.exif_transpose(Image.open(f"{S}o/{src}.jpg")).convert("RGB")
    if src in ("p-dynamo", "p-dynamo-achter", "p-regelaar"): im = unyellow(im)
    if box: w, h = im.size; im = im.crop((int(box[0] * w), int(box[1] * h), int(box[2] * w), int(box[3] * h)))
    if n == "monteur":
        for w in (2560, 1400): im.resize((w, round(w * im.height / im.width)), Image.LANCZOS).save(f"img/hero-{w}.webp", quality=76, method=6)
        w, h = im.size; im.crop((int(w * .3), 0, int(w * .8), h)).resize((900, round(900 * h / (w * .5))), Image.LANCZOS).save("img/hero-m.webp", quality=74, method=6)
    im.thumbnail((1500, 1500), Image.LANCZOS); im.save(f"img/{n}.webp", quality=80, method=6)
    im.thumbnail((700, 700), Image.LANCZOS); im.save(f"img/{n}-700.webp", quality=78, method=6)
    p = P[src]; by = p["by"].split("—")[0].replace("~commonswiki", "").strip()
    cred.append(dict(name=n, alt=alt, title=p["title"][5:].rsplit(".", 1)[0], by=by, lic=p["lic"], page=p["page"].split("?")[0]))
json.dump(cred, open("src/fotos.json", "w", encoding="utf-8", newline="\n"), ensure_ascii=False, indent=1)
from PIL import ImageDraw
fs = [f"img/{n}.webp" for n in F] + ["img/hero-m.webp"]; T = Image.new("RGB", (6 * 330, 5 * 260), "white"); d = ImageDraw.Draw(T)
for k, f in enumerate(fs):
    t = Image.open(f); t.thumbnail((325, 240)); T.paste(t, (k % 6 * 330, k // 6 * 260 + 12)); d.text((k % 6 * 330, k // 6 * 260), f[4:], fill="red")
T.save(S + "final.png")
