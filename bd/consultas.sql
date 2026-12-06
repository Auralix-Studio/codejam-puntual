-- Consultas principales de Puntual. Los parámetros (:nombre) los vincula el programa en TypeScript (node:sqlite).

-- Q1. Razones real/estimado de un estudiante, en orden temporal.
--     prediccion.ts calcula con ellas el percentil 80 (interpolación lineal, tipo 7).
SELECT v.fecha, v.modo, v.min_real / v.min_estimado AS razon
FROM viaje v
JOIN clase c ON c.id = v.clase_id
WHERE c.estudiante_id = :estudiante
ORDER BY v.fecha, v.salida;

-- Q2. Puntualidad en el conjunto de prueba (viajes desde :desde):
--     Puntual: habría llegado a tiempo si el estudiante salía a H - (q*estimado + B).
--     Básico: lo mismo con el cálculo básico. Habitual: lo que realmente ocurrió.
SELECT COUNT(*) AS viajes,
       ROUND(100.0 * AVG(v.min_real <= v.min_estimado * :q + :colchon), 1) AS pct_puntual,
       ROUND(100.0 * AVG(v.min_real <= v.min_basico + :colchon), 1)        AS pct_basico,
       ROUND(100.0 * AVG(v.llegada <= c.hora_entrada), 1)                  AS pct_habitual
FROM viaje v JOIN clase c ON c.id = v.clase_id
WHERE v.fecha >= :desde;

-- Q3. Efecto de la lluvia en el tiempo real
SELECT lluvia, COUNT(*) AS viajes, ROUND(AVG(min_real), 1) AS minutos
FROM viaje
GROUP BY lluvia
ORDER BY minutos;

-- Q4. Diez tramos más saturados (volumen / capacidad) de un escenario y franja
SELECT t.id, t.nombre, t.tipo_via, r.volumen, ROUND(r.saturacion, 2) AS saturacion
FROM resultado_tramo r JOIN tramo t ON t.id = r.tramo_id
WHERE r.escenario_id = :escenario AND r.franja = :franja
ORDER BY r.saturacion DESC
LIMIT 10;

-- Q5. Comparación de escenarios en la misma ventana de franjas (7:00 a 7:45):
--     minutos-vehículo perdidos por congestión y exposición total de los cruces
SELECT e.nombre,
       (SELECT ROUND(SUM(r.volumen * (r.minutos - r.minutos_libre)), 1)
          FROM resultado_tramo r WHERE r.escenario_id = e.id) AS minutos_perdidos,
       (SELECT ROUND(SUM(c.exposicion))
          FROM resultado_cruce c WHERE c.escenario_id = e.id) AS exposicion
FROM escenario e
ORDER BY minutos_perdidos;

-- Q6. Calles cerradas en una fecha y hora dadas
SELECT ev.tramo_id, t.nombre
FROM evento_vial ev JOIN tramo t ON t.id = ev.tramo_id
WHERE ev.tipo = 'cierre' AND ev.fecha = :fecha AND :hora BETWEEN ev.inicio AND ev.fin;

-- Q7. Paraderos de una línea de combi, en orden de recorrido
SELECT lp.orden, lp.nodo_id, n.lat, n.lon
FROM linea_parada lp JOIN nodo n ON n.id = lp.nodo_id
WHERE lp.linea_id = :linea AND lp.es_paradero = 1
ORDER BY lp.orden;

-- Q8. Minutos y metros promedio por tipo de tramo en los viajes grabados con GPS
SELECT t.tipo, COALESCE(t.vehiculo, '') AS vehiculo, COUNT(*) AS tramos,
       ROUND(AVG((julianday('2000-01-01 ' || t.fin) - julianday('2000-01-01 ' || t.inicio)) * 1440), 1) AS minutos,
       ROUND(AVG(t.metros)) AS metros
FROM viaje_tramo t
GROUP BY t.tipo, t.vehiculo
ORDER BY t.tipo, vehiculo;

-- Q9. Punto de bajada real (último tramo en vehículo) frente al que recomendaba Puntual
SELECT v.id, v.fecha, v.modo, t.lugar,
       nr.lat AS lat_real, nr.lon AS lon_real, ne.lat AS lat_estimado, ne.lon AS lon_estimado
FROM viaje v
JOIN viaje_tramo t ON t.viaje_id = v.id
 AND t.orden = (SELECT MAX(orden) FROM viaje_tramo WHERE viaje_id = v.id AND tipo = 'vehiculo')
JOIN nodo nr ON nr.id = t.nodo_bajada
JOIN nodo ne ON ne.id = v.nodo_bajada_estimado
ORDER BY v.fecha, v.salida;

-- B1. Borrar todos los datos de un estudiante (sus clases y viajes se borran en cascada)
DELETE FROM estudiante WHERE alias = :alias;
