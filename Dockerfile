FROM python:3.12-slim AS demo-data
WORKDIR /app
COPY Data ./Data
COPY frontend/scripts/prepare_data.py ./frontend/scripts/prepare_data.py
RUN python frontend/scripts/prepare_data.py

FROM node:22-alpine AS frontend-build
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
COPY --from=demo-data /app/frontend/src/demo-data.json ./src/demo-data.json
RUN npm run build:docker

FROM python:3.12-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY api.py connect.py populate.py seed.py ./
COPY Data ./Data
COPY --from=frontend-build /app/frontend/dist ./frontend/dist
EXPOSE 8000
CMD ["uvicorn", "api:app", "--host", "0.0.0.0", "--port", "8000"]
