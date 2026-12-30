"""Lấy tình hình chấn thương MU từ Fantasy Premier League, ghi ra data/injuries.json."""
import json, pathlib, urllib.request
from datetime import datetime, timezone

URL = "https://fantasy.premierleague.com/api/bootstrap-static/"
OUT = pathlib.Path(__file__).resolve().parent.parent / "data" / "injuries.json"

req = urllib.request.Request(URL, headers={"User-Agent": "Mozilla/5.0"})
with urllib.request.urlopen(req, timeout=60) as r:
    d = json.load(r)
team = next(t["id"] for t in d["teams"] if t["name"] == "Man Utd")
players = [
    {"name": f'{p["first_name"]} {p["second_name"]}', "dob": p.get("birth_date"), "status": p["status"],
     "news": p["news"], "since": p["news_added"], "chance": p["chance_of_playing_next_round"]}
    for p in d["elements"] if p["team"] == team and p["status"] != "u"
]
if not players:
    raise SystemExit("FPL không trả về cầu thủ MU nào; giữ nguyên dữ liệu cũ")
OUT.write_text(json.dumps({"updated": datetime.now(timezone.utc).isoformat(timespec="seconds"), "players": players},
                          ensure_ascii=False, indent=1), encoding="utf-8")
print(len(players), "cầu thủ")
