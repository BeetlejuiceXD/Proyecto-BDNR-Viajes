# Non-Relational Travel Data Lab

An academic travel explorer built on three non-relational databases. MongoDB stores travel documents and aggregations, Cassandra serves histories and date-oriented lookups, and Dgraph connects travelers, destinations, and activities. A React interface presents the same dataset in clearly labeled **Demo** and **Real** modes.

**Collaborators:** Heriberto Vlaminck, Jair Ernesto Aguilar , and Josué Godoy .

## Overview

The original course project provides 24 console queries across MongoDB, Cassandra, and Dgraph. This portfolio interface makes representative queries explorable through four views: destinations, social recommendations, traveler history, and a query lab. The 14 CSV files contain 2,520 academic sample rows dated 2026. The interface is read-only: it does not create bookings or claim current hotel availability. Prices are shown in unspecified monetary units because the source files do not name a currency.

**Demo** runs in the browser from a snapshot generated from those CSV files. **Real** calls a FastAPI service backed by the three databases. Switching modes changes the source of the displayed results.

## Video


https://github.com/user-attachments/assets/eb3f8d58-d39d-4109-a4fd-73eefac67afd


## Install and run

Requirements: Docker Desktop with Compose v2, internet access for the initial image build, and free local ports 8000, 9080, 9042, and 27017. Cassandra needs several minutes for its first startup; allocating at least 8 GB of memory to Docker is recommended.

```bash
git clone https://github.com/BeetlejuiceXD/Proyecto-BDNR-Viajes.git
cd Proyecto-BDNR-Viajes
docker compose up -d --build
docker compose ps
```

Compose starts MongoDB, Cassandra, and Dgraph, loads the CSV snapshot automatically, then starts the API and built frontend. Open [http://127.0.0.1:8000](http://127.0.0.1:8000). The page opens in **Demo**; switch to **Real** to inspect the databases. API documentation is available at [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs).

Check the seed job and a real destination response:

```bash
docker compose logs seed
curl -fsS http://127.0.0.1:8000/api/health
curl -fsS http://127.0.0.1:8000/api/destinations/D002
```

The seed job waits for the three databases, loads the CSV files on the first run, and keeps existing data when the snapshot and expected record counts match. `docker compose down` stops the stack while retaining its named data volumes. `docker compose down --volumes` also erases this project's database volumes. Compose uses the project name `bdnr-viajes` and binds its host ports to loopback.

## Architecture

![Animated architecture diagram showing the CSV snapshot, MongoDB, Cassandra, Dgraph, FastAPI, and the React interface](docs/architecture/viajes_architecture.gif)



`seed.py` loads one CSV snapshot into three models: MongoDB collections for packages, reservations, hotels, itineraries, and flights; Cassandra tables partitioned for specific history and catalog queries; and a Dgraph network of users, friends, destinations, countries, hotels, and activities. `api.py` exposes read-only HTTP routes. The React app uses the generated JSON snapshot in Demo and the API in Real.

Main components: `Data/`, `populate.py`, `seed.py`, `connect.py`, `api.py`, `Mongodb/`, `Cassandra/`, `Dgraph/`, and `frontend/src/`.

## Technical requirements

The container build uses Python 3.12, React 19, Vite 8, and the versions in `requirements.txt` and `frontend/package-lock.json`. The three database images are configured in `compose.yaml`. The frontend is built during the image build and served by FastAPI on port 8000. No separate Node server or Python virtual environment is needed to run the Compose stack.

For local frontend development with the databases running in Compose, install the Python and Node dependencies, then run the API and Vite in separate terminals:

```bash
docker compose up -d mongodb cassandra dgraph
python3.12 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python main.py  # Choose 1, then confirm with s, if the databases are empty.
.venv/bin/uvicorn api:app --host 127.0.0.1 --port 8000
```

```bash
cd frontend
npm ci
npm run dev
```

Vite prints its local URL and proxies `/api` requests to port 8000. Docker Compose is the simpler path for a complete run. Virtual environments, Node dependencies, generated builds, and caches are excluded from Git.
