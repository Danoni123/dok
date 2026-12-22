# =============================================================================
#  Документ.ru — production-образ для Render (Docker) и любого Docker-хостинга
#  Стадии: сборка frontend (Node) → сборка backend (Maven + JDK 24) → runtime (JRE 21)
# =============================================================================

# ---------- 1. Frontend ----------
FROM node:22-bookworm-slim AS frontend
WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# ---------- 2. Backend ----------
FROM maven:3.9-eclipse-temurin-24 AS backend
WORKDIR /build/backend
COPY backend/pom.xml ./
RUN mvn -q -B dependency:go-offline
COPY backend/src ./src
RUN mvn -q -B clean package -DskipTests

# ---------- 3. Runtime ----------
FROM eclipse-temurin:21-jre-jammy
WORKDIR /app

RUN useradd --system --create-home --uid 10001 appuser \
    && mkdir -p /app/frontend \
    && chown -R appuser:appuser /app

COPY --from=backend /build/backend/target/documentru-1.0.0.jar /app/app.jar
COPY --from=frontend /build/frontend/dist /app/frontend/dist

ENV SERVER_PORT=10000 \
    PORT=10000 \
    FRONTEND_DIST=/app/frontend/dist \
    OCR_ENABLED=false \
    JAVA_OPTS="-XX:MaxRAMPercentage=70 -Djava.awt.headless=true"

USER appuser
EXPOSE 10000

# Render передаёт свой порт в переменной PORT; --server.port имеет высший приоритет.
CMD ["sh", "-c", "exec java $JAVA_OPTS -jar /app/app.jar --server.port=${PORT:-10000}"]
