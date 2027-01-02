"""Lưu sẵn dữ liệu ESPN vào thư mục đích để app dùng khi mạng điện thoại không vào được ESPN.

Cách dùng: python3 scripts/fetch_espn.py <thư mục đích> [địa chỉ app đang chạy]
File nào tải lỗi thì lấy lại bản đang có trên app, để không bị mất dữ liệu.
"""
import gzip, json, pathlib, re, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

API = "https://site.api.espn.com/apis/"
SOC = "site/v2/sports/soccer/"
LEAGUES = ["eng.1", "uefa.champions", "uefa.europa"]
CUPS = ["eng.fa", "eng.league_cup"]
OUT = pathlib.Path(sys.argv[1])
LIVE = sys.argv[2].rstrip("/") + "/data/espn/" if len(sys.argv) > 2 else None
# Chỉ giữ những trường app.js có đọc.
KEEP = set("""events id date timeValid league slug seasonType season name competitions status type state shortDetail
competitors homeAway team shortDisplayName displayName score displayValue shootoutScore winner venue fullName children
standings entries stats value note description color athletes jersey position abbreviation citizenship dateOfBirth age
rosters roster athlete lastName formationPlace starter formation""".split())
# Thêm cho tóm tắt trận; không dùng chung vì "statistics" của đội hình rất nặng.
SUMMARY = (KEEP - {"stats"}) | {"boxscore", "teams", "statistics", "keyEvents", "clock", "participants"}


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0", "Accept-Encoding": "gzip"})
    with urllib.request.urlopen(req, timeout=30) as r:
        b = r.read()
    return json.loads(gzip.decompress(b) if b[:2] == b"\x1f\x8b" else b)


def slim(x, keep=KEEP):
    if isinstance(x, dict):
        return {k: slim(v, keep) for k, v in x.items() if k in keep}
    return [slim(v, keep) for v in x] if isinstance(x, list) else x


def name(path):  # phải khớp với hàm snapshot() trong app.js
    path = re.sub(r"limit=\d+&?", "", re.sub(r"^(site/)?v2/sports/soccer/", "", path))
    return re.sub(r"[^a-z0-9.]+", "_", path, flags=re.I) + ".json"


def save(path):
    try:
        d, ok = slim(fetch(API + path), SUMMARY if "/summary?" in path else KEEP), True
    except Exception as e:
        print("lỗi", path, e)
        if not LIVE:
            return None, False
        try:
            d, ok = fetch(LIVE + name(path)), False
        except Exception:
            return None, False
    (OUT / name(path)).write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return d, ok


OUT.mkdir(parents=True, exist_ok=True)
now = datetime.now(timezone.utc)
start = now.year if now.month >= 7 else now.year - 1
season = [f"{start + (m > 12)}{(m - 1) % 12 + 1:02d}" for m in range(7, 19)]
near = {(now + timedelta(days=x)).strftime("%Y%m") for x in (-31, 0, 31, 62)}
team = [SOC + f"{s}/teams/360/schedule" for s in ["all", *LEAGUES, *CUPS]] + [SOC + "all/teams/360/schedule?fixture=true"]
paths = team + [SOC + "eng.1/teams/360/roster"] + [f"v2/sports/soccer/{l}/standings" for l in LEAGUES]
paths += [SOC + f"{l}/scoreboard?limit=500&dates={m}" for l in LEAGUES for m in sorted({*season, *near})]
paths += [SOC + f"{l}/scoreboard?limit=500&dates={now:%Y%m}" for l in CUPS]
with ThreadPoolExecutor(6) as ex:
    got = dict(zip(paths, ex.map(save, paths)))
    # Đội hình ra sân: 6 trận MU gần nhất và trận kế tiếp.
    seen = {}
    for p in team:
        for e in (got[p][0] or {}).get("events", []):
            slug = e.get("league", {}).get("slug") or p.split("/")[4]
            if "friendly" not in slug and slug != "all":
                seen.setdefault(e["id"], (e["date"], slug, e["competitions"][0].get("status", {}).get("type", {}).get("state")))
    games = sorted((d, s, i, st) for i, (d, s, st) in seen.items())
    want = [g for g in games if g[3] == "post"][-10:] + [g for g in games if g[3] != "post"][:2]
    xi = list(ex.map(save, [SOC + f"{s}/summary?event={i}" for _, s, i, _ in want]))
fresh = sum(ok for _, ok in [*got.values(), *xi])
total = len(got) + len(xi)
print(f"{fresh}/{total} file mới")
if fresh > total / 2:
    (OUT / "meta.json").write_text(json.dumps({"updated": now.isoformat(timespec="seconds")}), encoding="utf-8")
elif LIVE:
    try:
        (OUT / "meta.json").write_text(json.dumps(fetch(LIVE + "meta.json")), encoding="utf-8")
    except Exception as e:
        print("không có meta cũ", e)
