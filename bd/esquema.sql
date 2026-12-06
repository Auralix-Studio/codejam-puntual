-- Esquema de la base de datos de Puntual (SQLite, ejecutado desde TypeScript con node:sqlite).
-- Horas en formato ISO 'HH:MM' (00:00 a 23:59) y fechas 'AAAA-MM-DD'.
PRAGMA foreign_keys = ON;

-- Red vial ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS nodo (
    id          INTEGER PRIMARY KEY,
    lat         REAL    NOT NULL,
    lon         REAL    NOT NULL,
    es_avenida  INTEGER NOT NULL DEFAULT 0 CHECK (es_avenida IN (0, 1))
);
CREATE TABLE IF NOT EXISTS tramo (
    id          INTEGER PRIMARY KEY,
    origen_id   INTEGER NOT NULL REFERENCES nodo(id),
    destino_id  INTEGER NOT NULL REFERENCES nodo(id),
    largo_m     REAL    NOT NULL CHECK (largo_m > 0),
    tipo_via    TEXT    NOT NULL,
    sentido     TEXT    NOT NULL CHECK (sentido IN ('ambos', 'ida')),
    nombre      TEXT,
    capacidad   INTEGER NOT NULL CHECK (capacidad > 0),
    riesgo      INTEGER NOT NULL DEFAULT 0 CHECK (riesgo BETWEEN 0 AND 2),
    apto_veh    INTEGER NOT NULL CHECK (apto_veh IN (0, 1)),
    apto_pie    INTEGER NOT NULL CHECK (apto_pie IN (0, 1)),
    escaleras   INTEGER NOT NULL DEFAULT 0 CHECK (escaleras IN (0, 1)),
    superficie  TEXT    NOT NULL DEFAULT 'pavimentada' CHECK (superficie IN ('pavimentada', 'sin_pavimentar'))
);
CREATE TABLE IF NOT EXISTS lugar (
    id              INTEGER PRIMARY KEY,
    nodo_id         INTEGER NOT NULL REFERENCES nodo(id),
    tipo            TEXT    NOT NULL CHECK (tipo IN ('universidad', 'estacionamiento')),  -- los paraderos están en linea_parada
    nombre          TEXT,
    min_transbordo  REAL    NOT NULL DEFAULT 1 CHECK (min_transbordo >= 0)
);
-- Celdas de unos 250 m: el estudiante solo guarda su zona, nunca su dirección.
CREATE TABLE IF NOT EXISTS zona (
    id          INTEGER PRIMARY KEY,
    nombre      TEXT    NOT NULL UNIQUE,
    lat_centro  REAL    NOT NULL,
    lon_centro  REAL    NOT NULL
);

-- Transporte público (rutas reales de combi mapeadas por el equipo) -------------------------
CREATE TABLE IF NOT EXISTS linea (
    id              INTEGER PRIMARY KEY,
    nombre          TEXT    NOT NULL UNIQUE,
    empresa         TEXT,
    frecuencia_min  REAL    NOT NULL CHECK (frecuencia_min > 0)
);
CREATE TABLE IF NOT EXISTS linea_parada (
    linea_id     INTEGER NOT NULL REFERENCES linea(id) ON DELETE CASCADE,
    orden        INTEGER NOT NULL CHECK (orden >= 1),
    nodo_id      INTEGER NOT NULL REFERENCES nodo(id),
    es_paradero  INTEGER NOT NULL DEFAULT 0 CHECK (es_paradero IN (0, 1)),
    PRIMARY KEY (linea_id, orden)
);

-- Estudiantes, clases y viajes ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS estudiante (
    id        INTEGER PRIMARY KEY,
    alias     TEXT    NOT NULL UNIQUE,
    zona_id   INTEGER NOT NULL REFERENCES zona(id),
    modo      TEXT    NOT NULL CHECK (modo IN ('pie', 'combi', 'taxi', 'auto')),
    perfil    TEXT    NOT NULL DEFAULT 'equilibrada' CHECK (perfil IN ('rapida', 'equilibrada', 'segura', 'accesible')),
    linea_id  INTEGER REFERENCES linea(id),
    CHECK (modo <> 'combi' OR linea_id IS NOT NULL)
);
CREATE TABLE IF NOT EXISTS clase (
    id             INTEGER PRIMARY KEY,
    estudiante_id  INTEGER NOT NULL REFERENCES estudiante(id) ON DELETE CASCADE,
    destino_id     INTEGER NOT NULL REFERENCES lugar(id),
    curso          TEXT    NOT NULL,
    dia            INTEGER NOT NULL CHECK (dia BETWEEN 0 AND 6),
    hora_entrada   TEXT    NOT NULL CHECK (hora_entrada GLOB '[01][0-9]:[0-5][0-9]' OR hora_entrada GLOB '2[0-3]:[0-5][0-9]')
);
CREATE TABLE IF NOT EXISTS viaje (
    id            INTEGER PRIMARY KEY,
    clase_id      INTEGER NOT NULL REFERENCES clase(id) ON DELETE CASCADE,
    fecha         TEXT    NOT NULL CHECK (fecha GLOB '[0-9][0-9][0-9][0-9]-[01][0-9]-[0-3][0-9]'),
    salida        TEXT    NOT NULL CHECK (salida GLOB '[01][0-9]:[0-5][0-9]' OR salida GLOB '2[0-3]:[0-5][0-9]'),
    llegada       TEXT    NOT NULL CHECK (llegada GLOB '[01][0-9]:[0-5][0-9]' OR llegada GLOB '2[0-3]:[0-5][0-9]'),
    modo          TEXT    NOT NULL CHECK (modo IN ('pie', 'combi', 'taxi', 'auto')),
    linea_id      INTEGER REFERENCES linea(id),
    lluvia        TEXT    NOT NULL CHECK (lluvia IN ('sin', 'ligera', 'intensa')),
    bajo_en       TEXT,
    incidentes    TEXT,
    min_estimado  REAL    NOT NULL CHECK (min_estimado > 0),
    min_basico    REAL    NOT NULL CHECK (min_basico > 0),
    min_real      REAL    NOT NULL CHECK (min_real > 0),
    nodo_bajada_estimado INTEGER REFERENCES nodo(id),   -- dónde recomendaba bajar Puntual
    CHECK (llegada > salida),
    CHECK (modo <> 'combi' OR linea_id IS NOT NULL)
);
-- Tramos de un viaje grabado con GPS en la app de bitácora: a pie, espera o en vehículo.
-- No guarda el punto de partida (la casa): solo los nodos donde subió y bajó de un vehículo.
CREATE TABLE IF NOT EXISTS viaje_tramo (
    viaje_id      INTEGER NOT NULL REFERENCES viaje(id) ON DELETE CASCADE,
    orden         INTEGER NOT NULL CHECK (orden >= 1),
    tipo          TEXT    NOT NULL CHECK (tipo IN ('pie', 'espera', 'vehiculo')),
    vehiculo      TEXT    CHECK (vehiculo IN ('combi', 'colectivo', 'taxi', 'auto', 'moto')),
    inicio        TEXT    NOT NULL CHECK (inicio GLOB '[0-2][0-9]:[0-5][0-9]:[0-5][0-9]'),
    fin           TEXT    NOT NULL CHECK (fin GLOB '[0-2][0-9]:[0-5][0-9]:[0-5][0-9]'),
    metros        REAL    NOT NULL CHECK (metros >= 0),
    nodo_subida   INTEGER REFERENCES nodo(id),
    nodo_bajada   INTEGER REFERENCES nodo(id),
    lugar         TEXT,
    PRIMARY KEY (viaje_id, orden),
    CHECK (fin >= inicio),
    CHECK ((tipo = 'vehiculo') = (vehiculo IS NOT NULL)),
    CHECK (tipo = 'vehiculo' OR (nodo_subida IS NULL AND nodo_bajada IS NULL))
);
CREATE TABLE IF NOT EXISTS evento_vial (
    id        INTEGER PRIMARY KEY,
    tramo_id  INTEGER NOT NULL REFERENCES tramo(id),
    tipo      TEXT    NOT NULL CHECK (tipo IN ('cierre', 'riesgo')),
    fecha     TEXT    NOT NULL CHECK (fecha GLOB '[0-9][0-9][0-9][0-9]-[01][0-9]-[0-3][0-9]'),
    inicio    TEXT    NOT NULL CHECK (inicio GLOB '[01][0-9]:[0-5][0-9]' OR inicio GLOB '2[0-3]:[0-5][0-9]'),
    fin       TEXT    NOT NULL CHECK (fin GLOB '[01][0-9]:[0-5][0-9]' OR fin GLOB '2[0-3]:[0-5][0-9]'),
    CHECK (inicio < fin)  -- un cierre que cruza la medianoche se registra en dos filas
);

-- Simulación Campus ----------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS escenario (
    id             INTEGER PRIMARY KEY,
    nombre         TEXT    NOT NULL UNIQUE,
    n_estudiantes  INTEGER NOT NULL CHECK (n_estudiantes > 0),
    descripcion    TEXT
);
CREATE TABLE IF NOT EXISTS escenario_franja (
    escenario_id  INTEGER NOT NULL REFERENCES escenario(id) ON DELETE CASCADE,
    franja        TEXT    NOT NULL CHECK (franja GLOB '[01][0-9]:[0-5][0-9]' OR franja GLOB '2[0-3]:[0-5][0-9]'),
    fraccion      REAL    NOT NULL CHECK (fraccion >= 0 AND fraccion <= 1),  -- 0: franja solo con tráfico de fondo
    PRIMARY KEY (escenario_id, franja)
);
CREATE TABLE IF NOT EXISTS resultado_tramo (
    escenario_id   INTEGER NOT NULL,
    franja         TEXT    NOT NULL,
    tramo_id       INTEGER NOT NULL REFERENCES tramo(id),
    volumen        REAL    NOT NULL CHECK (volumen >= 0),
    saturacion     REAL    NOT NULL CHECK (saturacion >= 0),
    minutos        REAL    NOT NULL CHECK (minutos > 0),
    minutos_libre  REAL    NOT NULL CHECK (minutos_libre > 0),
    PRIMARY KEY (escenario_id, franja, tramo_id),
    FOREIGN KEY (escenario_id, franja) REFERENCES escenario_franja(escenario_id, franja) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS resultado_cruce (
    escenario_id  INTEGER NOT NULL,
    franja        TEXT    NOT NULL,
    nodo_id       INTEGER NOT NULL REFERENCES nodo(id),
    peatones      REAL    NOT NULL CHECK (peatones >= 0),
    vehiculos     REAL    NOT NULL CHECK (vehiculos >= 0),
    exposicion    REAL    NOT NULL CHECK (exposicion >= 0),
    PRIMARY KEY (escenario_id, franja, nodo_id),
    FOREIGN KEY (escenario_id, franja) REFERENCES escenario_franja(escenario_id, franja) ON DELETE CASCADE
);

-- Las fracciones de un escenario no pueden sumar más de 1.
CREATE TRIGGER IF NOT EXISTS franjas_suman_uno
BEFORE INSERT ON escenario_franja
WHEN (SELECT COALESCE(SUM(fraccion), 0) FROM escenario_franja WHERE escenario_id = NEW.escenario_id) + NEW.fraccion > 1.0001
BEGIN
    SELECT RAISE(ABORT, 'las fracciones del escenario suman más de 1');
END;

CREATE INDEX IF NOT EXISTS idx_viaje_clase ON viaje(clase_id);
CREATE INDEX IF NOT EXISTS idx_resultado_saturacion ON resultado_tramo(escenario_id, franja, saturacion);
