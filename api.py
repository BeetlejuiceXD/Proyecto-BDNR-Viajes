"""Read-only HTTP adapter for the three databases used by the travel demo."""

import json
import os
from contextlib import contextmanager

import pydgraph
from cassandra.cluster import Cluster
from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pymongo import MongoClient


app = FastAPI(title="Viajes · laboratorio de bases no relacionales", version="1.0.0")


@contextmanager
def mongo():
    client = MongoClient(os.getenv("MONGO_URI", "mongodb://127.0.0.1:27017/"), serverSelectionTimeoutMS=2500)
    try:
        client.admin.command("ping")
        yield client["travel_reservations"]
    finally:
        client.close()


@contextmanager
def cassandra():
    cluster = Cluster([os.getenv("CASSANDRA_HOST", "127.0.0.1")], connect_timeout=3)
    try:
        session = cluster.connect("travel_reservations")
        yield session
    finally:
        cluster.shutdown()


@contextmanager
def dgraph():
    stub = pydgraph.DgraphClientStub(os.getenv("DGRAPH_ADDR", "127.0.0.1:9080"))
    try:
        yield pydgraph.DgraphClient(stub)
    finally:
        stub.close()


def graph_query(client, query, variables=None):
    txn = client.txn(read_only=True)
    try:
        return json.loads(txn.query(query, variables=variables or {}).json)
    finally:
        txn.discard()


def documents(cursor):
    return [{key: value for key, value in row.items() if key != "_id"} for row in cursor]


def rows_to_dict(rows):
    result = []
    for row in rows:
        item = row._asdict()
        result.append({key: value.isoformat() if hasattr(value, "isoformat") else str(value) if value.__class__.__name__ == "Date" else value for key, value in item.items()})
    return result


def unavailable(exc):
    raise HTTPException(status_code=503, detail=f"No se pudo consultar la base de datos: {exc.__class__.__name__}") from exc


@app.get("/api/health")
def health():
    status = {}
    for name, connector in (("mongodb", mongo), ("cassandra", cassandra), ("dgraph", dgraph)):
        try:
            with connector() as connection:
                if name == "cassandra":
                    connection.execute("SELECT release_version FROM system.local")
                elif name == "dgraph":
                    graph_query(connection, "{ health(func: has(dgraph.type), first: 1) { uid } }")
            status[name] = True
        except Exception:
            status[name] = False
    return status


@app.get("/api/overview")
def overview():
    try:
        with mongo() as db:
            confirmed = {"status": "confirmed"}
            by_destination = list(db.reservations.aggregate([
                {"$match": confirmed},
                {"$group": {"_id": "$destination_id", "visits": {"$sum": 1}, "revenue": {"$sum": "$price"}}},
                {"$sort": {"visits": -1, "revenue": -1}},
                {"$limit": 6},
            ]))
            return {
                "reservations": db.reservations.count_documents({}),
                "confirmed": db.reservations.count_documents(confirmed),
                "packages": db.packages.count_documents({}),
                "top_destinations": [{"destination_id": row["_id"], "visits": row["visits"], "revenue": row["revenue"]} for row in by_destination],
            }
    except Exception as exc:
        unavailable(exc)


@app.get("/api/destinations")
def destinations():
    try:
        with dgraph() as client:
            result = graph_query(client, """{
                destinations(func: type(Destination), first: 200) {
                    destination_id destination_name location
                    category { category_name }
                    pais { name code region { name } }
                    visits: count(~destino)
                }
            }""")
            return sorted(result.get("destinations", []), key=lambda row: row.get("destination_id", ""))
    except Exception as exc:
        unavailable(exc)


@app.get("/api/destinations/{destination_id}")
def destination_detail(destination_id: str):
    try:
        with dgraph() as client:
            result = graph_query(client, """query place($id: string) {
                place(func: eq(destination_id, $id)) {
                    destination_id destination_name location
                    category { category_name }
                    pais { name code region { name } }
                    visits: count(~destino)
                    hospedaje { hotel_id hotel_name stars price tiene_actividad { activity_id activity_name price } }
                }
            }""", {"$id": destination_id})
        place = next(iter(result.get("place", [])), None)
        if place is None:
            raise HTTPException(status_code=404, detail="Destino no encontrado")
        with mongo() as db:
            packages = documents(db.packages.find({"destination_id": destination_id}).sort("final_price", 1).limit(12))
            hotels = documents(db.hotels.find({"destination_id": destination_id}).sort("rating", -1).limit(12))
            flights = documents(db.flights.find({"destination_id": destination_id}).sort("price", 1).limit(12))
        with cassandra() as session:
            activities = rows_to_dict(session.execute(
                "SELECT destination_id, category, activity_name, price FROM catalogo_actividades WHERE destination_id = %s",
                [destination_id],
            ))
            availability = rows_to_dict(session.execute(
                "SELECT hotel_id, hotel_name, available_rooms, start_date, end_date FROM disponibilidad_hoteles WHERE destination_id = %s",
                [destination_id],
            ))
        return {"place": place, "packages": packages, "hotels": hotels, "flights": flights, "activities": activities, "availability": availability}
    except HTTPException:
        raise
    except Exception as exc:
        unavailable(exc)


@app.get("/api/users")
def users():
    try:
        with dgraph() as client:
            result = graph_query(client, """{
                users(func: type(User), first: 200) { user_id user_name }
            }""")
            return sorted(result.get("users", []), key=lambda row: row.get("user_id", ""))
    except Exception as exc:
        unavailable(exc)


@app.get("/api/users/{user_id}")
def user_profile(user_id: str):
    try:
        with dgraph() as client:
            result = graph_query(client, """query traveler($id: string) {
                traveler(func: eq(user_id, $id)) {
                    user_id user_name
                    destino { destination_id destination_name category { category_name } pais { name } }
                    amigo {
                        user_id user_name
                        destino { destination_id destination_name category { category_name } pais { name } }
                        hizo_actividad { activity_id activity_name price }
                    }
                }
            }""", {"$id": user_id})
        traveler = next(iter(result.get("traveler", [])), None)
        if traveler is None:
            raise HTTPException(status_code=404, detail="Usuario no encontrado")
        with mongo() as db:
            itineraries = documents(db.itineraries.find({"user_id": user_id}).sort("start_date", -1).limit(20))
            reservation_summary = documents(db.reservations.find({"user_id": user_id}, {"_id": 0, "status": 1, "destination_name": 1, "booking_date": 1}).limit(100))
        with cassandra() as session:
            searches = rows_to_dict(session.execute(
                "SELECT user_id, search_time, destination_name, departure_city, travelers_count FROM busquedas_usuario WHERE user_id = %s",
                [user_id],
            ))
            reservations = []
            for status in ("confirmed", "active", "cancelled"):
                reservations.extend(rows_to_dict(session.execute(
                    "SELECT user_id, status, reservation_time, reservation_id, destination_name, hotel_name, id_flight FROM reservaciones_por_estado WHERE user_id = %s AND status = %s",
                    [user_id, status],
                )))
        reservations.sort(key=lambda row: row["reservation_time"], reverse=True)
        return {"traveler": traveler, "itineraries": itineraries, "reservation_summary": reservation_summary,
                "reservations": reservations, "searches": searches}
    except HTTPException:
        raise
    except Exception as exc:
        unavailable(exc)


@app.get("/api/lab")
def lab(query: str = Query(..., pattern="^(top_destinations|top_hotels|revenue|hotel_rates)$"),
        season: str = "summer", price_range: str = "medium", year: int = 2026, hotel_name: str = ""):
    try:
        if query == "top_destinations":
            with mongo() as db:
                data = list(db.reservations.aggregate([
                    {"$match": {"status": "confirmed", "season": season}},
                    {"$group": {"_id": "$destination_name", "sales": {"$sum": 1}, "average_price": {"$avg": "$price"}}},
                    {"$sort": {"sales": -1, "average_price": -1}}, {"$limit": 10},
                    {"$project": {"_id": 0, "destination_name": "$_id", "sales": 1, "average_price": 1}},
                ]))
        elif query == "top_hotels":
            with mongo() as db:
                data = documents(db.hotels.find({"price_range": price_range}, {"_id": 0, "hotel_name": 1, "rating": 1, "price_range": 1, "price": 1}).sort("rating", -1).limit(10))
        elif query == "revenue":
            with mongo() as db:
                data = list(db.reservations.aggregate([
                    {"$match": {"status": "confirmed", "year": year}},
                    {"$group": {"_id": "$destination_name", "total_revenue": {"$sum": "$price"}, "reservations": {"$sum": 1}}},
                    {"$sort": {"total_revenue": -1}},
                    {"$project": {"_id": 0, "destination_name": "$_id", "total_revenue": 1, "reservations": 1}},
                ]))
        else:
            if not hotel_name:
                raise HTTPException(status_code=400, detail="Selecciona un hotel")
            with cassandra() as session:
                data = rows_to_dict(session.execute(
                    "SELECT hotel_name, date, room_type, price FROM tarifas_hotel WHERE hotel_name = %s",
                    [hotel_name],
                ))
        return {"query": query, "engine": "Cassandra" if query == "hotel_rates" else "MongoDB", "rows": data}
    except HTTPException:
        raise
    except Exception as exc:
        unavailable(exc)


from pathlib import Path

DIST = Path(__file__).parent / "frontend" / "dist"
if DIST.exists():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def frontend(path: str):
        candidate = (DIST / path).resolve()
        if candidate.is_file() and DIST.resolve() in candidate.parents:
            return FileResponse(candidate)
        return FileResponse(DIST / "index.html")
