#!/usr/bin/env python3
"""Erzeugt die App-Daten aus dem Artefakt „Geralds Restaurantliste“ (claude.ai).

Aufruf (aus dem Repository-Ordner):
  python3 tools/build_data.py build --html ARTEFAKT.html

ARTEFAKT.html ist die Seite, die das Artifact-Tool mit action "read" für
https://claude.ai/artifact/XnGHpRzr9UMTsTmYgTUH5c speichert. Darin steht das Array
`const D=[…];` mit allen Lokalen. Geschrieben werden data/restaurants.json und
data/meta.json. Nur wenn sich die Lokale geändert haben, ändert sich auch meta.json.
"""
import argparse, hashlib, json, os, re, sys, unicodedata
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
FIELDS = ("n", "a", "c", "city", "reg", "bez", "lat", "lng", "url", "r", "rv", "p", "t",
          "cat", "k", "typ", "closed", "fish", "src", "ig", "fit", "guide")


def extract(html):
    m = re.search(r"const D=(\[.*?\]);\s*\n", html, re.S)
    if not m:
        sys.exit("Kein `const D=[…];` im Artefakt gefunden – Abbruch, damit nichts gelöscht wird.")
    d = json.loads(m.group(1))
    if not isinstance(d, list) or len(d) < 20:
        sys.exit(f"Nur {len(d) if isinstance(d, list) else 0} Lokale gefunden – Abbruch zur Sicherheit.")
    return d


def slug(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")[:60]


def make_id(o):
    """Stabile Kennung, damit Notizen/Besuche in der App beim Abgleich erhalten bleiben."""
    m = re.search(r"[?&]cid=(\d+)", o.get("url") or "")
    if m:
        return "gm-" + m.group(1)
    h = hashlib.sha1((o.get("n", "") + "|" + o.get("a", "")).encode()).hexdigest()[:8]
    return "x-" + slug(o.get("n", "lokal")) + "-" + h


def clean(o):
    r = {k: o.get(k) for k in FIELDS if k in o}
    r["src"] = [s for s in (o.get("src") or []) if s in ("gm", "ig")]
    r["ig"] = [str(x) for x in (o.get("ig") or []) if x]
    for b in ("closed", "fish", "fit"):
        r[b] = bool(o.get(b))
    r["id"] = make_id(o)
    return r


def cmd_build(a):
    with open(a.html, encoding="utf-8") as fh:
        items = [clean(o) for o in extract(fh.read())]
    seen = {}
    for r in items:  # doppelte Kennungen eindeutig machen
        n = seen.get(r["id"], 0)
        seen[r["id"]] = n + 1
        if n:
            r["id"] += f"-{n + 1}"
    items.sort(key=lambda r: r["id"])
    body = json.dumps(items, ensure_ascii=False, separators=(",", ":"))
    digest = hashlib.sha1(body.encode()).hexdigest()[:12]
    os.makedirs(DATA, exist_ok=True)
    mp = os.path.join(DATA, "meta.json")
    old = {}
    if os.path.exists(mp):
        with open(mp, encoding="utf-8") as fh:
            old = json.load(fh)
    if old.get("hash") == digest:
        print(f"Keine Änderungen ({len(items)} Lokale).")
        return
    with open(os.path.join(DATA, "restaurants.json"), "w", encoding="utf-8") as fh:
        fh.write(body + "\n")
    meta = {"generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "hash": digest, "restaurants": len(items),
            "instagram": sum(1 for r in items if "ig" in r["src"]),
            "fit": sum(1 for r in items if r["fit"])}
    with open(mp, "w", encoding="utf-8") as fh:
        json.dump(meta, fh, ensure_ascii=False)
        fh.write("\n")
    print(f"Geschrieben: {len(items)} Lokale (vorher {old.get('restaurants', 0)}).")


def main():
    p = argparse.ArgumentParser()
    sp = p.add_subparsers(dest="cmd", required=True)
    b = sp.add_parser("build")
    b.add_argument("--html", required=True)
    b.set_defaults(fn=cmd_build)
    a = p.parse_args()
    a.fn(a)


if __name__ == "__main__":
    main()
