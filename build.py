"""Rietveld site generator (stdlib only). Edit content here, run `python build.py`, commit the HTML.
SITE_LIVE=1 python build.py  -> build for www.rietveldstartmotoren.nl (indexable, root paths, .htaccess with 301s)."""
import hashlib
import json
import os
import pathlib
import re
from html import escape as esc
from html.parser import HTMLParser

ROOT = pathlib.Path(__file__).parent
LIVE = os.environ.get("SITE_LIVE") == "1"
BASE = "https://www.rietveldstartmotoren.nl/" if LIVE else "https://funnelbricks.github.io/rietveld/"
P = "/" if LIVE else "/rietveld/"  # path prefix of every internal link

NAME = "Rietveld Dynamo's & Startmotoren"
TEL, TEL2, MAIL = "070 345 12 75", "070 363 72 02", "avsrietveld@xs4all.nl"
STREET, ZIP, CITY = "Beeklaan 374", "2562 BG", "Den Haag"
KVK, BTW = "92469337", "NL004958764B24"
LAT, LON = 52.07774, 4.277761
ROUTE = "https://www.google.com/maps/dir/?api=1&destination=Beeklaan+374%2C+2562+BG+Den+Haag"
YEAR = 2026
tel = lambda t: "tel:+31" + t.replace(" ", "")[1:]

NAV = [("dynamos", "Dynamo's"), ("startmotoren", "Startmotoren"), ("revisie", "Revisie")]
SUB = [("storing-zoeken", "Storing zoeken"), ("accus", "Accu's"), ("auto-airco", "Auto-airco"), ("vrachtwagens-en-bussen", "Vrachtwagens en bussen"), ("boten", "Boten en scheepvaart"), ("nieuwe-dynamos", "Nieuwe dynamo's")]
MORE = [("over-ons", "Over ons"), ("contact", "Contact")]
LABEL = dict(NAV + SUB + MORE)
FOTOS = json.loads((ROOT / "src" / "fotos.json").read_text(encoding="utf-8"))

ALT = {f["name"]: f["alt"] for f in FOTOS} | {"alt12-open": "Een dynamo uit elkaar: poelie, lagerschild, rotor, stator, gelijkrichter en spanningsregelaar naast elkaar"}


# ---------------------------------------------------------------- helpers
def size(name):
    """Width/height from the webp header."""
    b = (ROOT / "img" / f"{name}.webp").read_bytes()[:40]
    if b[12:16] == b"VP8 ":
        return int.from_bytes(b[26:28], "little") & 0x3FFF, int.from_bytes(b[28:30], "little") & 0x3FFF
    assert b[12:16] == b"VP8X", name
    return 1 + int.from_bytes(b[24:27], "little"), 1 + int.from_bytes(b[27:30], "little")


def url(slug):
    return f"{P}{slug}/" if slug else P


def icon(n):
    return (ROOT / "icons" / f"{n}.svg").read_text(encoding="utf-8").replace("<svg ", '<svg class="i" aria-hidden="true" ', 1).strip()


def img(name, sizes="(max-width:760px) 100vw, 50vw", eager=False, alt=None, cls=""):
    w, h = size(name)
    small = next((s for s in (700, 900) if (ROOT / "img" / f"{name}-{s}.webp").exists()), None)
    sw = small and size(f"{name}-{small}")[0]
    ss = f' srcset="{P}img/{name}-{small}.webp {sw}w, {P}img/{name}.webp {w}w" sizes="{sizes}"' if small else ""
    a = esc(ALT.get(name, "") if alt is None else alt)
    c = f' class="{cls}"' if cls else ""
    return f'<img src="{P}img/{name}.webp"{ss} width="{w}" height="{h}" alt="{a}"{c} {"fetchpriority=high" if eager else "loading=lazy"} decoding="async">'


def btn(label, href, cls="", ic=""):
    ext = ' target="_blank" rel="noopener"' if href.startswith("http") else ""
    return f'<a class="btn {cls}" href="{href}"{ext}>{icon(ic) if ic else ""}{label}</a>'


CALL = lambda cls="": btn(f"Bel {TEL}", tel(TEL), cls, "phone")


def faqsec(items, h="Veelgestelde vragen"):
    d = "".join(f"<details><summary>{q}{icon('caret-down')}</summary><p>{a}</p></details>" for q, a in items)
    return f'<section class="sec grey faqs"><h2>{h}</h2><div class="faq">{d}</div></section>'


def crumb(slug):
    return f'<nav class="crumb" aria-label="Kruimelpad"><a href="{P}">Home</a> / <span aria-current="page">{LABEL[slug]}</span></nav>'


def phead(slug, h1, lede, photo, second=None):
    b = CALL() + (btn(second[0], url(second[1]), "line") if second else "")
    return f"""<section class="phead"><div class="ptxt">{crumb(slug)}<h1>{h1}</h1><p class="lede">{lede}</p><div class="btns">{b}</div></div><div class="pvis">{img(photo, eager=True)}</div></section>"""


def scrub(h, lede, steps):
    """The only 3D on the site. The rendered image underneath is what search engines, old devices and reduced motion get."""
    li = "".join(f'<li{" class=on" if i == 0 else ""}><h3>{a}</h3><p>{b}</p></li>' for i, (a, b) in enumerate(steps))
    return f"""<section class="track" data-track style="--n:{len(steps)}"><div class="pin"><div class="phd"><h2>{h}</h2><p>{lede}</p></div>
<div class="s3d" data-3d="alt12">{img("alt12-open", "100vw")}</div><ol class="steps">{li}</ol></div></section>"""


hd = lambda h, lede="": f'<div class="hd"><h2>{h}</h2>{f"<p>{lede}</p>" if lede else ""}</div>'


def table(h, cols, items, lede="", cls=""):
    t = "".join(f"<tr><th scope=row>{r[0]}</th>" + "".join(f'<td data-l="{c}">{x}</td>' for c, x in zip(cols[1:], r[1:])) + "</tr>" for r in items)
    return f"""<section class="sec {cls}">{hd(h, lede)}<table class="tbl"><thead><tr>{"".join(f"<th scope=col>{c}</th>" for c in cols)}</tr></thead><tbody>{t}</tbody></table></section>"""


rows = lambda h, items, lede="", cls="": table(h, ("Wat u merkt", "Vaak is het", "Wat wij nakijken"), items, lede, cls)


def split(photo, h, body, flip=False, cls=""):
    return f'<section class="sec split{" flip" if flip else ""} {cls}"><div class="svis">{img(photo)}</div><div class="stxt"><h2>{h}</h2>{body}</div></section>'


def cards(h, items, lede="", cls=""):
    return f'<section class="sec {cls}">{hd(h, lede)}<ul class="cards n{len(items)}">{"".join(f"<li><h3>{a}</h3><p>{b}</p></li>" for a, b in items)}</ul></section>'


def tiles(h, items, lede="", cls=""):
    """Photo links: (slug, photo, title, text)."""
    c = "".join(f'<a class="tile t-{m}" href="{url(s)}">{img(m, "(max-width:760px) 50vw, 25vw")}<h3>{t}</h3><span>{x}</span></a>' for s, m, t, x in items)
    return f'<section class="sec {cls}">{hd(h, lede)}<div class="tiles n{len(items)}">{c}</div></section>'


dl = lambda items: "<dl>" + "".join(f"<div><dt>{a}</dt><dd>{b}</dd></div>" for a, b in items) + "</dl>"
VEH = [("dynamos", "diagnose", "Auto's", "Personenwagens en bestelwagens"), ("vrachtwagens-en-bussen", "vrachtwagen", "Vrachtwagens en bussen", "24 volt systemen"), ("startmotoren", "motorfiets", "Motorfietsen", "Ook oudere 6 volt systemen"), ("boten", "jachthaven", "Boten en schepen", "Pleziervaart en beroepsvaart")]

PLATE = f"""<form class="plate" action="{url("contact")}#formulier" method="get"><label for="kt">Uw kenteken</label><div class="pl"><span aria-hidden="true">NL</span><input id="kt" name="kenteken" maxlength="10" placeholder="XX-123-X" autocomplete="off" spellcheck="false" data-plate></div><button class="btn">Vraag een onderdeel aan</button></form>"""

# ---------------------------------------------------------------- home
F_HOME = [
    ("Wat heeft u nodig om de juiste dynamo te vinden?", "Uw kenteken is meestal genoeg om te beginnen. Weet u ook het bouwjaar en de motorcode, dan gaat het sneller. Op de dynamo zelf staat vaak nog een typenummer."),
    ("Kan mijn oude dynamo of startmotor gereviseerd worden?", f'Vaak wel. Wij zijn vanaf de oprichting gespecialiseerd in <a href="{url("revisie")}">revisie</a>. We bekijken eerst wat er kapot is en zoeken dan de voordeligste oplossing.'),
    ("Wat als het onderdeel niet op voorraad is?", "Dat komt weinig voor. Hebben we het niet liggen, dan doen we er alles aan om het de volgende dag binnen te hebben."),
    ("Werkt Rietveld ook voor garages en bedrijven?", "Ja. We leveren aan garagehouders, schadeherstelbedrijven, fleetowners, de overheid en particulieren."),
    ("Weet u zeker dat het de dynamo is?", f'Dat hoeft u niet zelf uit te zoeken. Wij sporen storingen op in laad- en startsystemen van 6, 12 en 24 volt. Kijk alvast bij <a href="{url("storing-zoeken")}">storing zoeken</a>.'),
]
S_ALT = [("Poelie", "De multiriem van de motor drijft de poelie aan. Nieuwe typen hebben een vrijloop die schokken opvangt."),
         ("Rotor", "Een draaiende elektromagneet. Hoe sneller hij draait, hoe meer stroom de dynamo kan leveren."),
         ("Stator", "Koperen wikkelingen rond de rotor. Hier wordt beweging omgezet in elektriciteit."),
         ("Gelijkrichter", "Maakt van wisselstroom de gelijkstroom waar uw accu op laadt."),
         ("Spanningsregelaar", "Bewaakt de spanning, zodat de accu niet te veel en niet te weinig krijgt.")]
SIGNS = [("Het acculampje brandt tijdens het rijden", "Dynamo, spanningsregelaar of riem", "Laadspanning en laadstroom"),
         ("U hoort een tik, maar de motor draait niet", "Startrelais of lege accu", "Accu, relais en hoofdstroom"),
         ("De startmotor draait, de motor niet", "Rondsel of vrijloop van de startmotor", "Rondsel en tandkrans"),
         ("De accu is steeds opnieuw leeg", "Dynamo, accu of sluipverbruik", "Laadsysteem en ruststroom")]

HOME = f"""<section class="hero"><picture><source media="(max-width:760px)" srcset="{P}img/hero-m.webp"><img src="{P}img/hero-2560.webp" srcset="{P}img/hero-1400.webp 1400w, {P}img/hero-2560.webp 2560w" sizes="100vw" width="2560" height="1709" alt="{ALT["monteur"]}" fetchpriority="high"></picture>
<div><h1>Dynamo's en startmotoren in Den Haag</h1><p>Verkoop, reparatie en revisie voor auto, vrachtwagen, motor en boot. U spreekt direct de specialist.</p><div class="btns">{CALL()}{btn("Contact en route", url("contact"), "line")}</div></div></section>
<ul class="facts"><li>{icon("package")}<div><b>Uitgebreide voorraad</b><span>Dynamo's en startmotoren</span></div></li><li>{icon("wrench")}<div><b>Reparatie en revisie</b><span>Ons vak vanaf de oprichting</span></div></li><li>{icon("map-pin")}<div><b>{STREET}, {CITY}</b><span>Bel even voordat u langskomt</span></div></li></ul>
{tiles("Waar kunnen we u mee helpen?", [("dynamos", "dynamo-motor", "Dynamo's", "Nieuw, gereviseerd of gerepareerd"), ("startmotoren", "startmotor", "Startmotoren", "Voor 6, 12 en 24 volt"), ("accus", "accu-wissel", "Accu's", "Passend bij uw voertuig"), ("auto-airco", "airco", "Auto-airco", "Onderhoud, reparatie en onderdelen")])}
{split("werkbank", "Het juiste onderdeel, meestal uit voorraad", f"<p>We hebben een uitgebreide voorraad dynamo's en startmotoren. Ligt uw onderdeel er niet, dan doen we er alles aan om het de volgende dag binnen te hebben.</p><p>Vul uw kenteken in, dan weten we waar we moeten zoeken.</p>{PLATE}", cls="grey")}
{rows("Start hij niet, of laadt hij niet?", SIGNS, "Vier klachten die we vaak horen. Wij meten het systeem door, zodat u niet het verkeerde onderdeel vervangt.")}
{tiles("Voor elk voertuig", VEH)}
{faqsec(F_HOME)}"""

GEN = [("Compacte 12 volt dynamo", "Twee ventilatoren binnenin", "Multiriem met vrijlooppoelie", "Personenauto's en bestelwagens"),
       ("48 volt startgenerator", "Lucht of koelvloeistof", "Riem, in twee richtingen", "Mild hybrides"),
       ("Zware 24 volt dynamo", "Grote ventilator voorop", "Brede multiriem", "Vrachtwagens, bussen, schepen")]

# ---------------------------------------------------------------- product pages
F_DYN = [
    ("Hoe weet ik of mijn dynamo kapot is?", "Brandt het acculampje tijdens het rijden, worden de koplampen zwakker of is de accu steeds leeg, dan is de dynamo een van de eerste verdachten. Met een meting weten we het zeker."),
    ("Kan ik doorrijden met een kapotte dynamo?", "Een klein stukje, op de stroom die nog in de accu zit. Daarna valt de elektronica uit. Zet verbruikers uit en laat het snel nakijken."),
    ("Is reviseren goedkoper dan een nieuwe dynamo?", f'Dat hangt af van het type en de schade. We zoeken altijd de voordeligste oplossing. Lees meer over <a href="{url("revisie")}">revisie</a>.'),
    ("Moet een nieuwe dynamo ingeleerd worden?", "Bij sommige moderne auto's wel. De regelaar praat daar met de motorcomputer en het type moet kloppen. Geef uw kenteken door, dan zoeken we het uit."),
]
DYN = phead("dynamos", "Dynamo kopen, repareren of reviseren", "Voor personenauto's, vrachtwagens, bussen, motoren, boten en industrie. Uit onze eigen voorraad in Den Haag.", "dynamo", ("Bekijk revisie", "revisie")) + f"""
{split("dynamo-motor", "Wat doet een dynamo?", "<p>Als de motor draait, laadt de dynamo de accu en voorziet hij alles wat stroom gebruikt: verlichting, radio, ventilator en elektronica.</p><p>De multiriem laat de poelie draaien. Die beweging wordt in de dynamo omgezet in elektrische energie. Hoe harder de motor draait, hoe meer stroom er opgewekt kan worden. De spanningsregelaar zorgt dat de spanning niet te hoog wordt voor de accu.</p>")}
{rows("Klachten die bij de dynamo horen", [("Acculampje brandt of knippert", "Versleten koolborstels of kapotte regelaar", "Laadspanning bij stationair en hoger toerental"), ("Gierend of ratelend geluid", "Lagers, riem of vrijlooppoelie", "Speling, riemspanning en poelie"), ("Koplampen wisselen in sterkte", "Spanningsregelaar", "Spanning met verbruikers aan"), ("Accu kookt of gaat snel stuk", "Te hoge laadspanning", "Regelaar en massaverbinding")])}
{scrub("Zo zit een dynamo in elkaar", "Scroll om de onderdelen te bekijken.", S_ALT)}
{tiles("Ook voor uw voertuig", [("vrachtwagens-en-bussen", "vrachtwagen", "24 volt dynamo's", "Voor vrachtwagens en bussen"), ("storing-zoeken", "diagnose", "Storing zoeken", "Eerst meten, dan pas vervangen")])}
{faqsec(F_DYN)}"""

F_NEW = [
    ("Wat is een hairpin-dynamo?", "Een dynamo waarvan de stator is gewikkeld met platte koperstaven in de vorm van een haarspeld. Er past meer koper in dezelfde ruimte, waardoor hij minder warmte verliest en meer stroom levert."),
    ("Wat is een 48 volt startgenerator?", "Een machine op de plek van de dynamo die ook als motor werkt. Hij start de verbrandingsmotor, ondersteunt bij optrekken en laadt een 48 volt accu bij het remmen. Auto's met dit systeem heten mild hybrides."),
    ("Mag ik zelf aan een 48 volt systeem werken?", "Laat dat aan een vakman over. Er lopen hoge stromen en het systeem moet eerst veilig worden uitgeschakeld."),
    ("Kan Rietveld helpen met een nieuw type dynamo?", f'Bel ons op <a href="{tel(TEL)}">{TEL}</a> met uw kenteken en het nummer op de dynamo. Dan kijken we wat er voor uw voertuig mogelijk is.'),
]
NEW = phead("nieuwe-dynamos", "Nieuwe dynamo's: van 12 naar 48 volt", "Dynamo's zijn in korte tijd sterk veranderd. Dit moet u weten als uw auto er een nodig heeft.", "doorsnede", ("Bekijk alle dynamo's", "dynamos")) + f"""
{cards("Vier dingen die echt anders zijn", [("Platte koperstaven", "Hairpin-wikkelingen vullen de stator beter dan rond draad. Dat geeft meer vermogen uit een kleiner huis."), ("Een poelie met vrijloop", "De poelie draait door als de motor plots vertraagt. Dat spaart de riem en maakt de motor stiller."), ("Slim laden", "De motorcomputer bepaalt wanneer er geladen wordt, bijvoorbeeld extra bij het afremmen."), ("Starten via de riem", "Bij 48 volt start de dynamo zelf de motor. De overgang bij start-stop merkt u nauwelijks.")])}
{table("Drie typen naast elkaar", ("Type", "Koeling", "Aandrijving", "Te vinden in"), GEN)}
{split("diagnose", "Wat betekent dit bij vervanging?", "<p>Een moderne dynamo moet niet alleen passen, maar ook met de auto kunnen communiceren. Een verkeerd type kan een storing geven terwijl er technisch niets kapot is.</p><p>Geef daarom altijd uw kenteken door, en als het lukt het nummer dat op de dynamo staat.</p>" + PLATE)}
{faqsec(F_NEW)}"""

S_ST = [("Neus en rondsel", "Bij het starten schuift het rondsel naar voren en grijpt het in het vliegwiel van de motor."),
        ("Startrelais", "Een elektrische plunjer duwt het rondsel op zijn plek en schakelt daarna de hoofdstroom in."),
        ("Anker", "De elektromotor zelf. Hij krijgt kort een zeer grote stroom direct vanaf de accu."),
        ("Koolborstels", "Brengen de stroom over op het draaiende anker. Ze slijten en zijn vaak te vervangen.")]
F_ST = [
    ("Mijn auto tikt maar start niet. Is dat de startmotor?", "Dat kan. Een enkele harde tik wijst vaak op het startrelais of de koolborstels. Snel achter elkaar tikken past eerder bij een lege accu."),
    ("Kan een startmotor gereviseerd worden?", f'Ja, daarin zijn wij gespecialiseerd. Lees hoe <a href="{url("revisie")}">revisie</a> werkt.'),
    ("Helpt een tik met een hamer?", "Soms start de motor dan nog een keer, omdat vastzittende koolborstels loskomen. Het is geen oplossing. Laat de startmotor snel nakijken."),
    ("Heeft u ook startmotoren voor motorfietsen en boten?", "Ja. We leveren ze voor motorfietsen, pleziervaart, scheepvaart en industrie, naast auto's, vrachtwagens en bussen."),
]
START = phead("startmotoren", "Startmotor kapot? Wij hebben de juiste", "Verkoop, reparatie en revisie van startmotoren voor vrijwel elk voertuig met 6, 12 of 24 volt.", "startmotor", ("Bekijk revisie", "revisie")) + f"""
{split("startmotor-motor", "Wat gebeurt er als u de sleutel omdraait?", dl(S_ST))}
{rows("Klachten die bij de startmotor horen", [("Een harde tik en dan niets", "Startrelais of koolborstels", "Relais en spanning op de startmotor"), ("Startmotor draait hoorbaar vrij rond", "Vrijloop van het rondsel", "Rondsel en vrijloop"), ("Knarsend geluid bij het starten", "Versleten rondsel of tandkrans", "Tanden van rondsel en vliegwiel"), ("Start alleen als de motor koud is", "Slijtage of hitte in de startmotor", "Stroomopname, koud en warm")])}
{split("motorfiets", "Ook voor motorfiets, boot en machine", f"<p>Een startmotor van een motorfiets is klein en die van een schip fors, maar de techniek is hetzelfde. We leveren en reviseren ze allebei.</p><p>Twee aansluitingen vindt u altijd terug: een dunne draad van het startcontact en een dikke kabel direct vanaf de accu.</p><p><a class=link href='{url('boten')}'>Meer over boten en scheepvaart</a></p>", True)}
{faqsec(F_ST)}"""

F_REV = [
    ("Wat is het verschil tussen repareren en reviseren?", "Bij een reparatie vervangen we het onderdeel dat kapot is. Bij revisie gaat het hele apparaat uit elkaar en worden alle versleten delen vernieuwd."),
    ("Is een gereviseerde dynamo betrouwbaar?", "De delen die slijten zijn vervangen en het apparaat wordt opnieuw getest. Het huis, de rotor en de stator zijn vaak nog prima."),
    ("Kan ik mijn losse dynamo of startmotor langsbrengen?", f"Ja, op {STREET} in {CITY}. Bel even van tevoren, dan weet u zeker dat er iemand voor u klaarstaat."),
    ("Is reviseren altijd mogelijk?", "Nee. Als een wikkeling is doorgebrand of het huis is gescheurd, is vervangen soms beter. Dat vertellen we u eerlijk."),
]
REV = phead("revisie", "Revisie van dynamo's en startmotoren", "Vanaf de oprichting ons vak. Vaak zijn alleen de slijtdelen op en gaat de rest nog jaren mee.", "dynamo-achter", ("Storing zoeken", "storing-zoeken")) + f"""
{cards("Van versleten naar als nieuw", [("Testen", "We meten wat het apparaat nog doet en waar het misgaat."), ("Demonteren", "Alles gaat uit elkaar en wordt schoongemaakt en beoordeeld."), ("Vernieuwen", "Lagers, koolborstels, regelaar, gelijkrichter of relais worden vervangen waar nodig."), ("Opnieuw testen", "Pas als hij weer goed laadt of start, gaat hij terug naar u.")], cls="grey")}
{split("regelaar", "Dit zijn de delen die slijten", dl([("Poelie en lagers", "Piept of ratelt de dynamo, dan zijn het vaak de lagers of de vrijloop van de poelie."), ("Rotor", "We controleren de wikkeling en de sleepringen waar de koolborstels over lopen."), ("Stator", "Een verkleurde wikkeling wijst op oververhitting. We meten of alle fasen nog werken."), ("Gelijkrichter", "Een kapotte diode geeft te weinig laadstroom en soms een accu die leegloopt."), ("Regelaar en koolborstels", "De koolborstels zijn het meest voorkomende slijtdeel van de dynamo.")]), True)}
{split("gereedschap", "Handig als een nieuw deel lastig te krijgen is", "<p>Voor oudere voertuigen, machines en schepen is een nieuwe dynamo of startmotor soms duur of niet meer te koop. Dan is revisie vaak de beste route.</p><p>We denken met u mee en proberen altijd een goedkope oplossing te vinden.</p>")}
{faqsec(F_REV)}"""

F_STO = [
    ("Hoe meet ik zelf of de dynamo laadt?", "Meet met een multimeter op de accupolen. Met de motor uit hoort een volle 12 volt accu rond 12,6 volt te staan. Met draaiende motor ligt de spanning bij de meeste auto's rond 14 volt. Moderne auto's met slim laden kunnen daarvan afwijken."),
    ("Waarom is mijn accu na een paar dagen leeg?", "Dan verbruikt iets stroom terwijl de auto uit staat, laadt de dynamo te weinig bij of is de accu op. Door de ruststroom te meten vinden we de oorzaak."),
    ("Werkt u ook aan 6 volt systemen?", "Ja. We zoeken storingen in systemen van 6, 12 en 24 volt. 6 volt komt vooral voor bij oudere auto's en motoren."),
]
STO = phead("storing-zoeken", "Laadt of start hij niet? Wij vinden de storing", "Wij sporen elektrische problemen op in laad- en startsystemen van 6, 12 en 24 volt, bij alle soorten voertuigen.", "dashboard", ("Contact en route", "contact")) + f"""
{rows("Herkent u een van deze klachten?", SIGNS + [("Alles valt uit tijdens het rijden", "Dynamo laadt niet meer", "Dynamo, riem en bekabeling"), ("De motor draait traag rond bij het starten", "Zwakke accu of slechte massa", "Accu, polen en massakabel")])}
{cards("Zo pakken we het aan", [("Eerst luisteren", "Wat hoort, ziet of ruikt u, en wanneer gebeurt het? Dat scheelt vaak de helft van het zoeken."), ("Dan meten", "We meten accu, dynamo, startmotor en kabels als een systeem."), ("Pas daarna vervangen", "Zo betaalt u niet voor een onderdeel dat nog goed was.")])}
{split("bedrading", "Vaak is het niet wat u denkt", f"<p>Een nieuwe accu lost niets op als de dynamo niet laadt. En een nieuwe dynamo helpt niet als de massakabel slecht is.</p><p>Bel ons met uw klacht. We denken mee, ook als u nog niet weet wat er kapot is.</p><p><a class=link href='{url('accus')}'>Meer over accu's</a></p>")}
{faqsec(F_STO)}"""

F_ACC = [
    ("Hoe lang gaat een accu mee?", "Dat verschilt per gebruik. Veel korte ritten, kou en een dynamo die slecht laadt verkorten de levensduur."),
    ("Mag er een gewone accu in een auto met start-stop?", "Nee, die heeft een AGM- of EFB-accu nodig. Een gewone startaccu kan het vele starten niet aan."),
    ("Moet een nieuwe accu worden aangemeld?", "Bij een deel van de moderne auto's wel. Het laadsysteem past zich dan aan de nieuwe accu aan. Vraag het ons als u twijfelt."),
]
ACC = phead("accus", "Een nieuwe accu die bij uw voertuig past", "Accu's voor auto, vrachtwagen, bus, motor en boot. Met advies van iemand die ook het laadsysteem kent.", "accu-wissel", ("Storing zoeken", "storing-zoeken")) + f"""
{cards("Welke accu heeft u nodig?", [("Startaccu", "De bekende accu voor auto's zonder start-stop. Levert kort een hoge stroom."), ("EFB", "Verstevigde accu voor auto's met eenvoudige start-stop."), ("AGM", "Voor auto's met start-stop en veel elektronica. Kan vaker laden en ontladen."), ("24 volt", "Twee accu's van 12 volt in serie, zoals in vrachtwagens, bussen en schepen.")])}
{split("accu-auto", "Accu leeg? Kijk ook naar de dynamo", f"<p>Een accu die steeds leeg is, is niet altijd een slechte accu. Laadt de dynamo te weinig, dan is de nieuwe binnen een paar weken ook leeg.</p><p>Omdat laden en starten ons vak is, kijken we naar het hele systeem.</p><p><a class=link href='{url('dynamos')}'>Meer over dynamo's</a></p>", True)}
{faqsec(F_ACC)}"""

F_AIR = [
    ("Hoe vaak moet de airco worden nagekeken?", "We raden aan om dat elk jaar te doen. Een airco verliest ieder jaar wat koudemiddel, ook als er niets kapot is."),
    ("Zit een aircocontrole bij een gewone onderhoudsbeurt?", "Vaak niet. Vraag het na, of laat de airco apart bij ons controleren."),
    ("Waarom koelt mijn airco minder goed?", "Meestal is er te weinig koudemiddel. Het kan ook aan de compressor, de condensor of een lek liggen."),
]
AIR = phead("auto-airco", "Auto-airco: onderhoud, reparatie en onderdelen", "Een airco is niet onderhoudsvrij. Op tijd nakijken scheelt brandstof en hoge reparatiekosten.", "airco", ("Contact en route", "contact")) + f"""
{cards("De vijf onderdelen van uw airco", [("Compressor", "Pompt het koudemiddel rond en wordt aangedreven door de riem van de motor."), ("Condensor", "Zit voor in de auto en geeft de warmte af aan de buitenlucht."), ("Vloeistofreservoir", "Vangt vocht en vuil op, zodat de rest van het systeem heel blijft."), ("Expansieventiel", "Laat de druk zakken, waardoor het koudemiddel sterk afkoelt."), ("Verdamper", "Koelt en droogt de lucht die u in de auto voelt.")], "We verkopen ook losse onderdelen, zoals condensors, compressors, expansieventielen en verdampers.")}
{rows("Merkt u een van deze dingen?", [("De lucht wordt niet meer koud", "Te weinig koudemiddel", "Druk en lekkage"), ("Beslagen ruiten die niet opklaren", "Airco droogt de lucht niet", "Werking van het hele systeem"), ("Geluid zodra de airco aangaat", "Compressor of koppeling", "Compressor en riem")])}
{split("monteur", "Voor een aantrekkelijke prijs", "<p>U kunt met de airco naar de dealer, maar dat is vaak duur. Bij ons bent u voor een aantrekkelijke prijs goed geholpen.</p><p>Bel voor een afspraak, dan bespreken we meteen wat er nodig is.</p>", True)}
{faqsec(F_AIR)}"""

F_VR = [
    ("Levert Rietveld aan transportbedrijven en fleetowners?", "Ja. We leveren aan fleetowners, garagehouders, schadeherstelbedrijven en de overheid, en ook aan eigen rijders."),
    ("Waarom hebben vrachtwagens 24 volt?", "Een zware dieselmotor vraagt veel vermogen bij het starten. Met 24 volt is daar de helft van de stroom voor nodig, dus kunnen kabels dunner blijven."),
    ("Kan een dynamo van een vrachtwagen gereviseerd worden?", f'Vaak wel. Juist bij zware typen is <a href="{url("revisie")}">revisie</a> de moeite waard.'),
]
VR = phead("vrachtwagens-en-bussen", "24 volt dynamo's voor vrachtwagen en bus", "Dynamo's en startmotoren uit voorraad, want stilstand kost geld. Met korte lijnen, voor een voertuig of een hele vloot.", "vrachtwagen", ("Contact en route", "contact")) + f"""
{split("vrachtwagen-laden", "Gemaakt om lang door te draaien", "<p>Een dynamo in een vrachtwagen maakt veel meer uren dan die in een auto. Koeling, laadklep, verlichting en standkachel vragen allemaal stroom.</p><p>Lagers en koolborstels zijn de eerste delen die daarvan slijten. Wie ze op tijd laat vervangen, voorkomt pech onderweg.</p>")}
{rows("Waar chauffeurs op moeten letten", [("Laadstroomlampje gaat aan", "Regelaar, koolborstels of riem", "Laadspanning rond 28 volt"), ("Een accu wordt warmer dan de andere", "Ongelijke accu's", "Beide accu's apart"), ("Startmotor draait traag bij kou", "Accu's of kabels", "Spanningsval tijdens het starten")])}
{split("touringcar", "Bussen vragen nog meer", "<p>Airco, deuren, schermen en verlichting draaien de hele dag. In bussen zitten daarom zware of zelfs meerdere dynamo's.</p><p>Geef het typenummer door, dan zoeken we de juiste erbij.</p>", True)}
{faqsec(F_VR)}"""

F_BO = [
    ("Kan een autodynamo in een boot?", "Dat raden we af. In een motorruimte met brandstofdampen hoort een uitvoering die daarvoor gemaakt is. Vraag ons welk type past."),
    ("Mijn boot heeft de hele winter stilgelegen en start niet. Wat nu?", "Vaak is de accu leeg of zijn aansluitingen gecorrodeerd. Ook de startmotor kan door vocht vastzitten. Wij kunnen hem nakijken en reviseren."),
    ("Kan ik alleen de dynamo of startmotor langsbrengen?", f"Ja. Bel even van tevoren en breng hem naar {STREET} in {CITY}."),
]
BO = phead("boten", "Dynamo's en startmotoren voor boot en schip", "Voor pleziervaart en beroepsvaart, 12 en 24 volt. Leveren, repareren en reviseren.", "jachthaven") + f"""
{cards("Waarom het op het water sneller misgaat", [("Vocht en zout", "Aansluitingen en lagers roesten eerder dan in een auto."), ("Lang stilliggen", "Koolborstels en rondsels gaan vastzitten als er maanden niet gevaren wordt."), ("Meer verbruikers", "Koelkast, navigatie en verlichting vragen stroom, ook als u voor anker ligt.")])}
{split("jachthaven-palen", "Van sloep tot binnenvaartschip", f"<p>Bij schepen gaan motoren tientallen jaren mee. Is een nieuwe dynamo of startmotor niet meer te krijgen, dan is revisie vaak de oplossing.</p><p><a class=link href='{url('revisie')}'>Meer over revisie</a></p>")}
{split("scheepsmotor", "Voor het seizoen laten nakijken", flip=True, body="<p>Laat de startmotor en dynamo in de winter controleren, dan ligt u in het voorjaar niet stil. Losse delen kunt u bij ons langsbrengen.</p>")}
{faqsec(F_BO)}"""

OVER = phead("over-ons", "De specialist aan de Beeklaan", "Wij weten precies wat u als klant van ons verwacht. En daar handelen wij ook naar.", "beeklaan", ("Contact en route", "contact")) + f"""
{cards("Waar u op kunt rekenen", [("Persoonlijk", "U spreekt iemand die het vak kent en met u meedenkt."), ("Voorraad", "Een uitgebreide voorraad. Is het er niet, dan proberen we het de volgende dag te hebben."), ("Voordelig", "Aantrekkelijke prijzen, en altijd eerst zoeken naar een goedkope oplossing."), ("Breed", "Van motorfiets tot schip, en van 6 tot 24 volt.")])}
{tiles("Voor elk voertuig", VEH)}
{cards("Voor wie we werken", [("Garagehouders", "Onderdelen en revisie voor de auto's van uw klanten."), ("Schadeherstelbedrijven", "Snel de juiste dynamo, startmotor of airco-onderdelen."), ("Fleetowners en overheid", "Een vast adres voor het hele wagenpark."), ("Particulieren", "Gewoon bellen of langskomen met uw vraag.")])}"""

# ---------------------------------------------------------------- contact
SUBJ = ["Dynamo", "Startmotor", "Revisie", "Accu", "Auto-airco", "Storing zoeken", "Iets anders"]
F_CON = [
    ("Wat zijn de openingstijden?", f'Bel ons op <a href="{tel(TEL)}">{TEL}</a> voordat u langskomt, dan weet u zeker dat we er zijn en dat het onderdeel klaarligt.'),
    ("Welke gegevens moet ik doorgeven?", "Uw kenteken, en als u het weet het bouwjaar, de motorcode en het nummer op de dynamo of startmotor."),
    ("Kan ik een los onderdeel langsbrengen?", "Ja. Een gedemonteerde dynamo of startmotor kunt u op de Beeklaan afgeven."),
]
inp = lambda i, l, more="", err=False: f'<div class="f"><label for="{i}">{l}</label><input id="{i}" name="{i}" {more}{f" aria-describedby=e-{i}" if err else ""}>{f"<p class=err id=e-{i}></p>" if err else ""}</div>'
CONTACT = f"""<section class="chead"><div class="ctop">{crumb("contact")}<h1>Contact met Rietveld in Den Haag</h1><p class="lede">Bellen gaat het snelst. Houd uw kenteken bij de hand.</p>
<div class="btns" style="margin-top:24px">{CALL()}{btn("Plan uw route", ROUTE, "line")}</div></div>
<ul class="cinfo"><li>{icon("map-pin")}<h2>Adres</h2><address>{STREET}<br>{ZIP} {CITY}</address><a class="link" href="{ROUTE}" target="_blank" rel="noopener">Plan uw route</a></li>
<li>{icon("phone")}<h2>Telefoon</h2><p><a href="{tel(TEL)}">{TEL}</a><br><a href="{tel(TEL2)}">{TEL2}</a></p><a class="link" href="{tel(TEL)}">Bel direct</a></li>
<li>{icon("envelope-simple")}<h2>E-mail</h2><p><a href="mailto:{MAIL}">{MAIL}</a></p><a class="link" href="#formulier">Naar het formulier</a></li>
<li>{icon("buildings")}<h2>Bedrijfsgegevens</h2><p>KvK {KVK}<br>Btw {BTW}</p></li></ul></section>
<section class="map" aria-label="Plattegrond"><img src="{P}img/kaart.svg" width="1600" height="1000" alt="Plattegrond met {STREET} in {CITY}, vlak bij de Laan van Meerdervoort" loading="lazy"><span class="mpin" aria-hidden="true">{icon("map-pin")}</span>
<div class="mcard"><h2>Zo komt u bij ons</h2><p>We zitten op {STREET}, op ongeveer honderd meter van de kruising met de Laan van Meerdervoort.</p>{btn("Open in Google Maps", ROUTE, "", "arrow-up-right")}</div><a class="osm" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">&copy; OpenStreetMap-bijdragers</a></section>
<section class="sec cform" id="formulier"><div class="stxt"><h2>Vraag een onderdeel aan</h2><p>Hoe meer we weten, hoe sneller we het juiste onderdeel vinden. Alleen de velden met een ster zijn verplicht.</p></div>
<form data-form data-mail="{MAIL}" novalidate>
<div class="two">{inp("naam", "Naam *", 'required autocomplete="name"', True)}{inp("telefoon", "Telefoon *", 'type="tel" required autocomplete="tel"', True)}</div>
<div class="two">{inp("email", "E-mail", 'type="email" autocomplete="email"', True)}<div class="f"><label for="onderwerp">Waar gaat het om?</label><select id="onderwerp" name="onderwerp">{"".join(f"<option>{s}</option>" for s in SUBJ)}</select></div></div>
<div class="two"><div class="f plate"><label for="kenteken">Kenteken</label><div class="pl"><span aria-hidden="true">NL</span><input id="kenteken" name="kenteken" maxlength="10" placeholder="XX-123-X" autocomplete="off" spellcheck="false" data-plate></div></div>
<div class="two tight">{inp("bouwjaar", "Bouwjaar", 'inputmode="numeric" maxlength="4"')}{inp("motorcode", "Motorcode", 'autocomplete="off"')}</div></div>
<div class="f"><label for="bericht">Uw vraag of klacht *</label><textarea id="bericht" name="bericht" rows="5" required aria-describedby="e-bericht"></textarea><p class="err" id="e-bericht"></p></div>
<p class="small">De knop opent uw e-mailprogramma met de ingevulde aanvraag. U verstuurt hem zelf. Lees ook de <a href="{url("privacy")}">privacyverklaring</a>.</p>
<button class="btn">Maak de e-mail klaar</button><p class="status" role="status"></p></form></section>
{faqsec(F_CON, "Voordat u langskomt")}"""

PRIV = f"""<section class="sec legal"><h1>Privacy&shy;verklaring</h1><p>Laatst bijgewerkt: 28 december {YEAR}</p>
<h2>Wie zijn wij</h2><p>{esc(NAME)}, {STREET}, {ZIP} {CITY}, KvK {KVK}, is verantwoordelijk voor de verwerking van persoonsgegevens via deze website.</p>
<h2>Welke gegevens we verwerken</h2><p>Het formulier op deze website slaat niets op. Het zet uw gegevens klaar in uw eigen e-mailprogramma. Verstuurt u de e-mail, dan ontvangen wij uw naam, telefoonnummer, eventueel uw e-mailadres en kenteken, en uw bericht.</p>
<h2>Waarom</h2><p>We gebruiken deze gegevens om uw vraag te beantwoorden en het juiste onderdeel te zoeken. De grondslag is het uitvoeren van stappen op uw verzoek voor een mogelijke overeenkomst.</p>
<h2>Bewaren en delen</h2><p>We bewaren uw gegevens niet langer dan nodig is, tenzij de wet een langere termijn voorschrijft. We verkopen uw gegevens niet.</p>
<h2>Cookies</h2><p>Deze website plaatst geen cookies en gebruikt geen volgsoftware. Lettertype, beelden, 3D-model en plattegrond staan op de website zelf. De routeknop opent Google Maps; daar geldt het privacybeleid van Google.</p>
<h2>Hosting</h2><p>De hostingpartij kan technische gegevens zoals uw IP-adres vastleggen om de website veilig en bereikbaar te houden.</p>
<h2>Uw rechten</h2><p>U kunt vragen om inzage, correctie of verwijdering van uw gegevens. Neem daarvoor <a href="{url("contact")}">contact</a> met ons op. U kunt ook een klacht indienen bij de Autoriteit Persoonsgegevens.</p></section>"""
LIC = {"CC0": "zero/1.0", "CC BY 2.0": "by/2.0", "CC BY-SA 2.0": "by-sa/2.0", "CC BY-SA 3.0": "by-sa/3.0", "CC BY-SA 4.0": "by-sa/4.0"}
lic = lambda l: f'<a href="https://creativecommons.org/{"publicdomain" if l == "CC0" else "licenses"}/{LIC[l]}/" target="_blank" rel="noopener">{l}</a>' if l in LIC else {"Public domain": "Publiek domein"}[l]
FOTO = f"""<section class="sec legal"><h1>Fotoverantwoording</h1><p>De foto's op deze website zijn algemene vakfoto's van Wikimedia Commons. Ze zijn verkleind en soms bijgesneden of van een andere achtergrond voorzien. De bewerkingen vallen onder dezelfde licentie als het origineel.</p>
<ul class="cred">{"".join(f'<li>{img(f["name"], "110px")}<div><a href="{esc(f["page"])}" target="_blank" rel="noopener">{esc(f["title"][:90])}</a><br>{esc(f["by"])}, {lic(f["lic"])}</div></li>' for f in FOTOS)}</ul></section>"""
E404 = f"""<section class="sec legal solo"><h1>Deze pagina start niet</h1><p>De pagina bestaat niet of is verplaatst. Bel {TEL} of ga terug naar de homepage.</p>{btn("Naar de homepage", P)}</section>"""

# slug: (title <= 60, description <= 158, body, faq, service name, indexable)
PAGES = {
    "": ("Dynamo's en startmotoren in Den Haag | Rietveld", "Rietveld verkoopt, repareert en reviseert dynamo's en startmotoren voor auto, vrachtwagen, motor en boot. Beeklaan 374, Den Haag. Bel 070 345 12 75.", HOME, F_HOME, None, True),
    "dynamos": ("Dynamo kopen of repareren in Den Haag | Rietveld", "Dynamo kapot? Rietveld in Den Haag levert, repareert en reviseert dynamo's voor auto's, vrachtwagens, motoren en boten. Uitgebreide voorraad.", DYN, F_DYN, "Verkoop en reparatie van dynamo's", True),
    "nieuwe-dynamos": ("Nieuwe dynamo's: hairpin en 48 volt uitgelegd | Rietveld", "Wat is er anders aan nieuwe dynamo's? Hairpin-wikkeling, vrijlooppoelie, slim laden en de 48 volt startgenerator, duidelijk uitgelegd.", NEW, F_NEW, None, True),
    "startmotoren": ("Startmotor kopen of repareren in Den Haag | Rietveld", "Startmotor tikt of draait niet? Rietveld in Den Haag levert, repareert en reviseert startmotoren voor 6, 12 en 24 volt. Bel met uw kenteken.", START, F_ST, "Verkoop en reparatie van startmotoren", True),
    "revisie": ("Dynamo of startmotor reviseren in Den Haag | Rietveld", "Laat uw dynamo of startmotor reviseren door de specialist. Lagers, koolborstels, regelaar en gelijkrichter vernieuwd en getest in Den Haag.", REV, F_REV, "Revisie van dynamo's en startmotoren", True),
    "storing-zoeken": ("Auto start of laadt niet? Storing zoeken | Rietveld", "Acculampje aan, een tik bij het starten of een lege accu? Rietveld in Den Haag vindt storingen in laad- en startsystemen van 6, 12 en 24 volt.", STO, F_STO, "Storing zoeken in laad- en startsystemen", True),
    "accus": ("Accu kopen in Den Haag met advies | Rietveld", "Accu's voor auto, vrachtwagen, motor en boot in Den Haag. Startaccu, EFB, AGM of 24 volt, met advies over het hele laadsysteem.", ACC, F_ACC, "Verkoop van accu's", True),
    "auto-airco": ("Auto-airco onderhoud en reparatie Den Haag | Rietveld", "Airco koelt niet goed? Rietveld in Den Haag doet onderhoud en reparatie van auto-airco's en verkoopt compressors, condensors en verdampers.", AIR, F_AIR, "Onderhoud en reparatie van auto-airco", True),
    "vrachtwagens-en-bussen": ("24V dynamo en startmotor voor vrachtwagen en bus | Rietveld", "24 volt dynamo's en startmotoren voor vrachtwagens en bussen. Levering, reparatie en revisie voor eigen rijders, garages en fleetowners.", VR, F_VR, "24 volt dynamo's en startmotoren", True),
    "boten": ("Dynamo en startmotor voor boot en schip | Rietveld", "Dynamo's en startmotoren voor pleziervaart en scheepvaart, 12 en 24 volt. Leveren, repareren en reviseren bij Rietveld in Den Haag.", BO, F_BO, "Dynamo's en startmotoren voor boten", True),
    "over-ons": ("Over Rietveld, dynamospecialist aan de Beeklaan", "Rietveld Dynamo's & Startmotoren in Den Haag staat bekend om de persoonlijke benadering, de voorraad en service voor garages en particulieren.", OVER, None, None, True),
    "contact": ("Contact, adres en route | Rietveld Den Haag", "Rietveld Dynamo's & Startmotoren, Beeklaan 374, 2562 BG Den Haag. Telefoon 070 345 12 75. Bekijk de plattegrond of vraag een onderdeel aan.", CONTACT, F_CON, None, True),
    "privacy": ("Privacyverklaring | Rietveld", "Lees hoe Rietveld Dynamo's & Startmotoren omgaat met uw gegevens.", PRIV, None, None, True),
    "fotos": ("Fotoverantwoording | Rietveld", "Makers en licenties van de foto's op de website van Rietveld Dynamo's & Startmotoren.", FOTO, None, None, False),
    "404": ("Pagina niet gevonden | Rietveld", "Deze pagina bestaat niet.", E404, None, None, False),
}
# old FrontPage URLs -> new pages, so existing Google positions carry over
OLD = {"index.htm": "", "dynamo.htm": "dynamos", "startmotoren.htm": "startmotoren", "airco.htm": "auto-airco", "route_dynamo_startmotor.htm": "contact",
       "info_dynamo_startmotor.htm": "contact", "contact_dynamo_startmotor.htm": "contact", "sitemap.htm": "", "bedankt.htm": "contact"}


# ---------------------------------------------------------------- shell
def absu(slug):
    return BASE + (f"{slug}/" if slug else "")


def ld(slug, title, desc, faqs, service):
    org = {"@type": ["AutoPartsStore", "AutoRepair"], "@id": BASE + "#rietveld", "name": NAME, "url": BASE, "image": BASE + "img/og.jpg", "logo": BASE + "img/icon-512.png",
           "description": PAGES[""][1], "telephone": "+31703451275", "email": MAIL, "vatID": BTW,
           "address": {"@type": "PostalAddress", "streetAddress": STREET, "postalCode": ZIP, "addressLocality": CITY, "addressRegion": "Zuid-Holland", "addressCountry": "NL"},
           "geo": {"@type": "GeoCoordinates", "latitude": LAT, "longitude": LON}, "hasMap": ROUTE, "identifier": {"@type": "PropertyValue", "propertyID": "KvK", "value": KVK},
           "areaServed": {"@type": "City", "name": CITY}, "knowsAbout": ["Dynamo's", "Startmotoren", "Revisie", "Accu's", "Auto-airco", "Laad- en startsystemen"]}
    kind = {"contact": "ContactPage", "over-ons": "AboutPage"}.get(slug, "WebPage")
    g = [org, {"@type": "WebSite", "@id": BASE + "#site", "url": BASE, "name": NAME, "inLanguage": "nl-NL", "publisher": {"@id": BASE + "#rietveld"}},
         {"@type": kind, "@id": absu(slug), "url": absu(slug), "name": title, "description": desc, "inLanguage": "nl-NL", "isPartOf": {"@id": BASE + "#site"}, "about": {"@id": BASE + "#rietveld"}}]
    if slug in LABEL:
        g.append({"@type": "BreadcrumbList", "itemListElement": [{"@type": "ListItem", "position": 1, "name": "Home", "item": BASE}, {"@type": "ListItem", "position": 2, "name": LABEL[slug], "item": absu(slug)}]})
    if service:
        g.append({"@type": "Service", "name": service, "description": desc, "url": absu(slug), "provider": {"@id": BASE + "#rietveld"}, "areaServed": {"@type": "City", "name": CITY}})
    if faqs:
        g.append({"@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": re.sub("<[^>]+>", "", a)}} for q, a in faqs]})
    return json.dumps({"@context": "https://schema.org", "@graph": g}, ensure_ascii=False).replace("</", "<\\/")


LOGO = f'<a class="logo" href="{P}" aria-label="Rietveld, naar home"><b>Rietveld</b><span>Dynamo\'s &amp; startmotoren</span></a>'


def page(slug, css, ver):
    title, desc, body, faqs, service, index = PAGES[slug]
    a = lambda s, t: f'<a href="{url(s)}"{" aria-current=page" if s == slug else ""}>{t}</a>'
    links, sub, more = ("".join(a(*x) for x in g) for g in (NAV, SUB, MORE))
    robots = "index, follow, max-image-preview:large" if LIVE and index else "noindex, follow"
    canon = f'<link rel="canonical" href="{absu(slug)}">' if slug != "404" else ""
    has3d = "data-3d" in body
    imap = json.dumps({"imports": {"three": f"{P}js/vendor/three.module.min.js", "three/addons/loaders/RGBELoader.js": f"{P}js/vendor/RGBELoader.js",
                                   "three/addons/geometries/RoundedBoxGeometry.js": f"{P}js/vendor/RoundedBoxGeometry.js", "three/addons/utils/BufferGeometryUtils.js": f"{P}js/vendor/BufferGeometryUtils.js"}})
    # fetch the 3D files side by side instead of one after the other
    mods = [f"stage.js?v={ver}", re.search(r"models\.js\?v=\w+", (ROOT / "js" / "stage.js").read_text(encoding="utf-8"))[0]] + ["vendor/" + f for f in ("three.module.min.js", "RGBELoader.js", "RoundedBoxGeometry.js", "BufferGeometryUtils.js")]
    preload = "".join(f'<link rel="modulepreload" href="{P}js/{m}" fetchpriority="low">' for m in mods) + f'<link rel="preload" href="{P}js/studio.hdr" as="fetch" crossorigin fetchpriority="low">'
    closing = "" if slug in ("contact", "privacy", "fotos", "404") else f'<div class="fcta"><h2>Bel, mail of kom langs op de Beeklaan</h2><div class="btns">{CALL()}{btn("Contact en route", url("contact"), "line")}</div></div>'
    return f"""<!doctype html>
<html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="only light">
<title>{esc(title)}</title><meta name="description" content="{esc(desc)}"><meta name="robots" content="{robots}">{canon}
<meta property="og:type" content="website"><meta property="og:locale" content="nl_NL"><meta property="og:site_name" content="{esc(NAME)}"><meta property="og:title" content="{esc(title)}"><meta property="og:description" content="{esc(desc)}"><meta property="og:url" content="{absu(slug)}"><meta property="og:image" content="{BASE}img/og.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="{P}img/icon-32.png" sizes="32x32"><link rel="icon" href="{P}img/icon-192.png" sizes="192x192"><link rel="apple-touch-icon" href="{P}img/icon-180.png"><meta name="theme-color" content="#ffffff">
<link rel="preload" href="{P}fonts/archivo.woff2" as="font" type="font/woff2" crossorigin>
<script>document.documentElement.classList.add('js')</script><style>{css}</style>{f'<script type="importmap">{imap}</script>{preload}' if has3d else ""}
<script type="application/ld+json">{ld(slug, title, desc, faqs, service)}</script></head>
<body class="p-{slug or "home"}"><a class="skip" href="#inhoud">Naar de inhoud</a>
<header class="nav">{LOGO}<nav aria-label="Hoofdmenu">{links}<details class="sub"><summary>Meer diensten{icon("caret-down")}</summary><div>{sub}</div></details>{more}</nav><a class="btn navcta" href="{tel(TEL)}">{icon("phone")}<span>{TEL}</span></a>
<details class="menu"><summary aria-label="Menu">{icon("list")}{icon("x")}</summary><nav aria-label="Mobiel menu">{links}{sub}{more}</nav></details></header>
<main id="inhoud">{body}</main>
<div class="foot" role="contentinfo">{closing}
<div class="fcols"><div>{LOGO}<address>{STREET}<br>{ZIP} {CITY}</address><a href="{tel(TEL)}">{TEL}</a><a href="mailto:{MAIL}">{MAIL}</a></div>
<nav aria-label="Producten en diensten"><p>Producten en diensten</p>{links}{sub}</nav><nav aria-label="Bedrijf"><p>Bedrijf</p>{more}<a href="{url("privacy")}">Privacyverklaring</a><a href="{url("fotos")}">Fotoverantwoording</a></nav></div>
<div class="fbot"><span>&copy; {YEAR} {esc(NAME)}</span><span>KvK {KVK}</span><a class="fb" href="https://funnelbricks.com" target="_blank" rel="noopener">Powered by <img src="{P}img/funnelbricks.svg" width="16" height="16" alt="">Funnelbricks</a></div></div>
<script src="{P}js/site.js?v={ver}" data-stage="{P}js/stage.js?v={ver}" defer></script></body></html>
"""


# ---------------------------------------------------------------- checks: the build fails on any of these
class Audit(HTMLParser):
    def __init__(self):
        super().__init__()
        self.h, self.ids, self.links, self.bad = [], [], [], []

    def handle_starttag(self, t, attrs):
        a = dict(attrs)
        if re.fullmatch("h[1-6]", t):
            self.h.append(int(t[1]))
        if a.get("id"):
            self.ids.append(a["id"])
        if t == "a":
            self.links.append(a.get("href", ""))
        if t == "img":
            if "alt" not in a or not a.get("width"):
                self.bad.append(f"img {a.get('src')}")
            self.links.append(a["src"])


def check(slug, html):
    title, desc = PAGES[slug][:2]
    a = Audit()
    a.feed(html)
    assert len(title) <= 60 and len(desc) <= 158, (slug, len(title), len(desc))
    assert a.h.count(1) == 1 and a.h[0] == 1, (slug, "h1", a.h)
    assert all(y - x <= 1 for x, y in zip(a.h, a.h[1:])), (slug, "heading jump", a.h)
    assert len(a.ids) == len(set(a.ids)), (slug, "duplicate id", a.ids)
    assert not a.bad, (slug, a.bad)
    assert not re.search("[\u2013\u2014]", html), (slug, "dash")
    assert "vrijblijvend" not in html.lower(), slug
    for h in a.links:
        if h.startswith(P) and not h.startswith("//"):
            t = h[len(P):].split("#")[0]
            assert t.rstrip("/") in PAGES if t.endswith("/") or not t else (ROOT / t).exists(), (slug, "broken", h)
        else:
            assert h.startswith(("https://", "#", "tel:", "mailto:")), (slug, "odd link", h)


if __name__ == "__main__":
    css = (ROOT / "css" / "site.css").read_text(encoding="utf-8")
    css = re.sub(r"\s*\n\s*", "", re.sub(r"/\*.*?\*/", "", css, flags=re.S)).replace("url(fonts/", f"url({P}fonts/")
    assert css.count("{") == css.count("}"), "css braces"
    stage_js = ROOT / "js" / "stage.js"
    mv = hashlib.sha1((ROOT / "js" / "models.js").read_bytes().replace(b"\r\n", b"\n")).hexdigest()[:8]
    stage_js.write_text(re.sub(r"\./models\.js(\?v=\w+)?", f"./models.js?v={mv}", stage_js.read_text(encoding="utf-8")), encoding="utf-8", newline="\n")
    ver = hashlib.sha1(b"".join((ROOT / "js" / f).read_bytes().replace(b"\r\n", b"\n") for f in ("models.js", "stage.js", "site.js"))).hexdigest()[:8]
    assert len({p[0] for p in PAGES.values()}) == len({p[1] for p in PAGES.values()}) == len(PAGES), "titles/descriptions must be unique"
    for slug in PAGES:
        html = page(slug, css, ver)
        check(slug, html)
        out = ROOT / "404.html" if slug == "404" else ROOT / slug / "index.html"
        out.parent.mkdir(exist_ok=True)
        out.write_text(html, encoding="utf-8", newline="\n")
    locs = "".join(f"<url><loc>{absu(s)}</loc></url>" for s, p in PAGES.items() if p[5])
    (ROOT / "sitemap.xml").write_text(f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{locs}</urlset>\n', encoding="utf-8", newline="\n")
    (ROOT / "robots.txt").write_text(f"User-agent: *\nAllow: /\n\nSitemap: {BASE}sitemap.xml\n", encoding="utf-8", newline="\n")
    assert set(OLD.values()) <= set(PAGES)
    (ROOT / ".htaccess").write_text("# for go-live on the current Apache hosting: old pages keep their Google positions\nErrorDocument 404 /404.html\n" + "".join(f"Redirect 301 /{o} /{n + '/' if n else ''}\n" for o, n in OLD.items()), encoding="utf-8", newline="\n")
    print(len(PAGES), "pages ok", ver)
