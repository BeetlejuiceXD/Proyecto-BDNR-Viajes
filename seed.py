"""Load the academic CSV snapshot once into this Compose project's databases."""

import hashlib
import json
import time
from pathlib import Path

from connect import connect_cassandra, connect_dgraph, connect_mongo
from populate import load_all, read_csv


EXPECTED_MONGO = {
    "packages": "packages.csv",
    "reservations": "reservations.csv",
    "hotels": "hotels.csv",
    "itineraries": "itineraries.csv",
    "flights": "flights.csv",
}
EXPECTED_CASSANDRA = {
    "reservaciones_lugar": "reservations.csv",
    "reservaciones_por_estado": "reservations.csv",
    "tarifas_hotel": "tarifas_hotel.csv",
    "busquedas_usuario": "searches.csv",
    "catalogo_actividades": "activities.csv",
    "disponibilidad_hoteles": "hotels.csv",
    "actividades_reserva": "reservation_activities.csv",
}
EXPECTED_DGRAPH = {
    "users": ("User", "users.csv"),
    "destinations": ("Destination", "destinations.csv"),
    "hotels": ("Hotel", "hotels.csv"),
    "activities": ("Activity", "activities.csv"),
}


def snapshot_hash():
    digest = hashlib.sha256()
    for path in sorted(Path("Data").glob("*.csv")):
        digest.update(path.name.encode())
        digest.update(path.read_bytes())
    return digest.hexdigest()


def close_connections(db=None, session=None, stub=None):
    if session is not None:
        session.shutdown()
        session.cluster.shutdown()
    if stub is not None:
        stub.close()
    if db is not None:
        db.client.close()


def connect_when_ready():
    for attempt in range(1, 91):
        db = session = stub = None
        try:
            db = connect_mongo()
            db.client.admin.command("ping")
            session = connect_cassandra()
            session.execute("SELECT release_version FROM system.local")
            client, stub = connect_dgraph()
            txn = client.txn(read_only=True)
            try:
                txn.query("{ health(func: has(dgraph.type), first: 1) { uid } }")
            finally:
                txn.discard()
            return db, session, client, stub
        except Exception as exc:
            close_connections(db, session, stub)
            if attempt % 5 == 1:
                print(f"Waiting for the three databases ({attempt}/90): {exc.__class__.__name__}", flush=True)
            time.sleep(3)
    raise RuntimeError("The databases did not become ready in time")


def graph_counts(client):
    blocks = " ".join(
        f"{name}(func: type({type_name})) {{ uid }}"
        for name, (type_name, _) in EXPECTED_DGRAPH.items()
    )
    txn = client.txn(read_only=True)
    try:
        result = json.loads(txn.query("{ " + blocks + " }").json)
    finally:
        txn.discard()
    return {name: len(result.get(name, [])) for name in EXPECTED_DGRAPH}


def matches_snapshot(db, session, client, fingerprint):
    marker = db.seed_metadata.find_one({"_id": "academic_csv"})
    if not marker or marker.get("sha256") != fingerprint:
        return False
    for collection, filename in EXPECTED_MONGO.items():
        if db[collection].count_documents({}) != len(read_csv(filename)):
            return False
    for table, filename in EXPECTED_CASSANDRA.items():
        count = session.execute(f"SELECT COUNT(*) FROM {table}").one()[0]
        if count != len(read_csv(filename)):
            return False
    counts = graph_counts(client)
    for name, (_, filename) in EXPECTED_DGRAPH.items():
        if counts[name] != len(read_csv(filename)):
            return False
    return True


def main():
    db, session, client, stub = connect_when_ready()
    try:
        fingerprint = snapshot_hash()
        try:
            complete = matches_snapshot(db, session, client, fingerprint)
        except Exception:
            complete = False
        if complete:
            print("Dataset already loaded; keeping the existing data.", flush=True)
            return
        print("Loading the academic CSV snapshot into the three dedicated databases.", flush=True)
        load_all(db, session, client)
        db.seed_metadata.replace_one(
            {"_id": "academic_csv"}, {"_id": "academic_csv", "sha256": fingerprint}, upsert=True
        )
        if not matches_snapshot(db, session, client, fingerprint):
            raise RuntimeError("The database load did not match the CSV snapshot")
        print("Dataset ready.", flush=True)
    finally:
        close_connections(db, session, stub)


if __name__ == "__main__":
    main()
