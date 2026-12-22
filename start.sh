#!/usr/bin/env bash
# =============================================================================
#  Документ.ru — сборка и запуск сервиса
#
#  Использование:
#    ./start.sh            — собрать недостающее (frontend/dist и backend jar) и запустить
#    ./start.sh --build    — пересобрать frontend и backend принудительно
#    ./start.sh --no-build — запустить уже собранный jar без сборки
#    ./start.sh --dev      — поднять backend (8081) и Vite dev-сервер (5173) для разработки
#
#  Требования: JDK 24 (для сборки backend), Maven, Node.js 20+, PostgreSQL.
#  Настройки подключения к БД и админа читаются из .env в корне проекта.
# =============================================================================
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

BACKEND_DIR="$ROOT_DIR/backend"
FRONTEND_DIR="$ROOT_DIR/frontend"
JAR="$BACKEND_DIR/target/documentru-1.0.0.jar"
PORT="${SERVER_PORT:-8081}"

MODE="auto"
case "${1:-}" in
  --build) MODE="build" ;;
  --no-build) MODE="no-build" ;;
  --dev) MODE="dev" ;;
  -h|--help)
    sed -n '2,11p' "$0" | sed 's/^# \{0,1\}//'
    exit 0
    ;;
  "") ;;
  *)
    echo "Неизвестный параметр: $1 (используйте --help)" >&2
    exit 2
    ;;
esac

# --- Подбор JDK 24 -----------------------------------------------------------
resolve_java_home() {
  if [[ -n "${JAVA_HOME:-}" && -x "${JAVA_HOME}/bin/java" ]]; then
    local ver
    ver="$("${JAVA_HOME}/bin/java" -version 2>&1 | head -1 | sed -E 's/.*"([0-9]+).*/\1/')"
    # JDK 27 не подходит для сборки (ошибка Lombok EndPosTable), JDK 21+ подходит для запуска
    if [[ "$ver" == "24" || ( "$MODE" == "no-build" && "$ver" -ge 21 ) ]]; then
      echo "$JAVA_HOME"; return 0
    fi
  fi
  local candidates=(
    "/Library/Java/JavaVirtualMachines/jdk-24.jdk/Contents/Home"
    "/opt/homebrew/opt/openjdk@24/libexec/openjdk.jdk/Contents/Home"
    "/usr/lib/jvm/java-24-openjdk-amd64"
    "/usr/lib/jvm/java-24-openjdk"
  )
  for c in "${candidates[@]}"; do
    if [[ -x "$c/bin/java" ]]; then echo "$c"; return 0; fi
  done
  if [[ "$MODE" == "no-build" ]] && command -v java >/dev/null 2>&1; then
    local ver
    ver="$(java -version 2>&1 | head -1 | sed -E 's/.*"([0-9]+).*/\1/')"
    if [[ "$ver" -ge 21 ]]; then dirname "$(dirname "$(readlink -f "$(command -v java)" 2>/dev/null || command -v java)")"; return 0; fi
  fi
  return 1
}

if ! JAVA_HOME_FOUND="$(resolve_java_home)"; then
  echo "Не найден JDK 24. Установите JDK 24 и задайте JAVA_HOME." >&2
  exit 1
fi
export JAVA_HOME="$JAVA_HOME_FOUND"
JAVA_BIN="$JAVA_HOME/bin/java"
echo "JDK: $("$JAVA_BIN" -version 2>&1 | head -1)"

# --- Проверка .env -----------------------------------------------------------
if [[ ! -f "$ROOT_DIR/.env" ]]; then
  echo "Файл .env не найден. Скопируйте .env.example в .env и заполните значения." >&2
  exit 1
fi

# --- Проверка занятости порта -------------------------------------------------
if lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; then
  echo "Порт $PORT уже занят процессом:" >&2
  lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >&2 || true
  echo "Остановите его или задайте другой SERVER_PORT." >&2
  exit 1
fi

# --- Сборка ------------------------------------------------------------------
if [[ "$MODE" == "auto" || "$MODE" == "build" ]]; then
  if [[ "$MODE" == "build" || ! -f "$FRONTEND_DIR/dist/index.html" ]]; then
    echo "==> Сборка frontend"
    (cd "$FRONTEND_DIR" && { [[ -d node_modules ]] || npm install; } && npm run build)
  fi

  if [[ "$MODE" == "build" || ! -f "$JAR" ]]; then
    echo "==> Сборка backend (mvn clean package)"
    (cd "$BACKEND_DIR" && mvn -q clean package -DskipTests)
  fi
fi

# --- OCR-утилита (macOS Vision) ----------------------------------------------
if [[ "$(uname -s)" == "Darwin" && ! -x "$BACKEND_DIR/tools/ocr" && -f "$BACKEND_DIR/src/main/resources/ocr/ocr.swift" ]]; then
  echo "==> Сборка OCR-утилиты (swiftc)"
  mkdir -p "$BACKEND_DIR/tools"
  swiftc -O "$BACKEND_DIR/src/main/resources/ocr/ocr.swift" -o "$BACKEND_DIR/tools/ocr"
fi

# --- Dev-режим ---------------------------------------------------------------
if [[ "$MODE" == "dev" ]]; then
  if [[ ! -f "$JAR" ]]; then
    echo "==> Сборка backend (mvn clean package)"
    (cd "$BACKEND_DIR" && mvn -q clean package -DskipTests)
  fi
  echo "==> Запуск backend на http://localhost:$PORT (лог: /tmp/documentru-backend.log)"
  (cd "$BACKEND_DIR" && exec "$JAVA_BIN" -jar "$JAR" > /tmp/documentru-backend.log 2>&1) &
  BACK_PID=$!
  trap 'kill "$BACK_PID" 2>/dev/null || true' EXIT INT TERM
  (cd "$FRONTEND_DIR" && npm run dev)
  exit 0
fi

if [[ ! -f "$JAR" ]]; then
  echo "Jar не найден: $JAR. Запустите ./start.sh --build" >&2
  exit 1
fi
if [[ ! -f "$FRONTEND_DIR/dist/index.html" ]]; then
  echo "Предупреждение: frontend/dist не найден — SPA не будет раздаваться. Запустите ./start.sh --build." >&2
fi

echo "==> Запуск Документ.ru: http://localhost:$PORT"
echo "    Админ-панель: http://localhost:$PORT/admin"
echo "    Остановка: Ctrl+C"
cd "$BACKEND_DIR"
exec "$JAVA_BIN" -jar "$JAR"
