"""Copy downloaded Wikimedia Commons images into <PROJ>/img/<key>.jpg and write the credits.

usage: PROJ=cheval python tools/commons_import.py <download dir with <key>.jpg|png and meta.json>
writes <PROJ>/img/*.jpg, <PROJ>/credits.js (window.CREDITS, shown on screen) and the table in <PROJ>/CREDITS.md
"""
import html, json, os, re, sys
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parent.parent
proj = root / os.environ["PROJ"]
src = Path(sys.argv[1])
meta = json.loads((src / "meta.json").read_text())
(proj / "img").mkdir(parents=True, exist_ok=True)
credits, rows = {}, []


def txt(s):
    s = re.sub(r"<style.*?</style>", "", s, flags=re.S)
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s))).strip()


def from_page(key, m):
    """author / licence / date from the saved Commons file page (class names there are written with &#95;)"""
    page = src / f"{key}.page.html"
    if not page.exists():
        return
    h = page.read_text(errors="ignore").replace("&#95;", "_")
    m["license"] = sorted(set(txt(x) for x in re.findall(r'class="licensetpl_short[^"]*"[^>]*>(.*?)</span>', h)))
    for k, tpl in (("author", "aut"), ("date", "date")):
        a = re.search(r'id="fileinfotpl_' + tpl + r'"[^>]*>.*?</td>\s*<td[^>]*>(.*?)</td>', h, re.S)
        m[k] = txt(a.group(1))[:160] if a else "?"


for key, m in meta.items():
    if not m.get("ok"):
        continue
    if not m.get("license"):
        from_page(key, m)
    f = next((p for p in (src / f"{key}.jpg", src / f"{key}.png") if p.exists()), None)
    im = Image.open(f)
    if im.mode in ("RGBA", "LA", "P"):          # transparent PNG -> on black
        im = im.convert("RGBA"); bg = Image.new("RGB", im.size, (0, 0, 0)); bg.paste(im, mask=im.split()[3]); im = bg
    im.convert("RGB").save(proj / "img" / f"{key}.jpg", quality=88)
    lics = m.get("license") or ["?"]
    if any("public domain" in x.lower() for x in lics):
        lic = "domaine public"
    elif lics == ["No restrictions"]:
        lic = "pas de restriction connue"
    else:                                        # several licences offered: credit under the first CC one
        lic = next((x for x in lics if x.startswith("CC")), lics[0])
    author = re.sub(r"\s*\(\d{4}[–-]\d{0,4}\)\s*", "", m.get("author", "?")).strip()
    author = re.sub(r"^Creator:", "", author)
    author = re.sub(r"^(Unknown|Auteur inconnu|anonymous|anonyme|\?)(\b.*|$)", "auteur inconnu", author, flags=re.I)
    author = re.sub(r"\.? Agence photographique.*", "", author)[:60]
    credits[key] = f"{author} · {lic}"
    rows.append(f"| img/{key}.jpg | File:{m['file']} | {author} | {lic} |")
    print(f"{key:10s} {im.size}  {credits[key]}")
(proj / "credits.js").write_text("window.CREDITS=" + json.dumps(credits, ensure_ascii=False) + ";\n")
(proj / "credits_table.md").write_text("\n".join(["| fichier vidéo | fichier Commons | auteur | licence |", "|---|---|---|---|"] + rows) + "\n")
