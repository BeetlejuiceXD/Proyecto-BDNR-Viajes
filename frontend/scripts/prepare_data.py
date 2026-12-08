"""Build the browser's exact demo snapshot from the course CSV files."""

import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "Data"
OUT = ROOT / "frontend" / "src" / "demo-data.json"

names = (
    "activities", "destinations", "flights", "friends", "hotel_activities",
    "hotels", "itineraries", "packages", "reservation_activities",
    "reservations", "searches", "tarifas_hotel", "user_activities", "users",
)
snapshot = {}
for name in names:
    with (DATA / f"{name}.csv").open(newline="", encoding="utf-8") as source:
        snapshot[name] = list(csv.DictReader(source))

destination_ids = {row["destination_name"]: row["destination_id"] for row in snapshot["destinations"]}
for name in ("activities", "flights", "hotels", "itineraries", "packages", "reservations"):
    for row in snapshot[name]:
        if destination_ids.get(row["destination_name"]) != row["destination_id"]:
            raise ValueError(f"{name}: destino inconsistente en {row}")

snapshot["users"] = [{"user_id": row["user_id"], "user_name": row["user_name"]} for row in snapshot["users"]]

OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_text(json.dumps(snapshot, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(f"Demo: {sum(map(len, snapshot.values()))} registros de {len(snapshot)} CSV → {OUT.relative_to(ROOT)}")
