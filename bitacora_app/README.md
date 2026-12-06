# Puntual · Bitácora (app Flutter)

App Android para registrar los viajes reales que validan Puntual, con la misma identidad visual de las láminas y la web, y **mapa interactivo híbrido** (OpenStreetMap con internet + respaldo 100 % offline con la red vial real de Huancayo). Responsable del módulo de datos: Maricielo Cerrón.

| Pestaña | Qué guarda |
|---|---|
| Viajes | Cada viaje real grabado con GPS y **mapa en vivo** (ubicación actual, rastro coloreado por tramo y destino): «Salgo ahora» al salir de casa, «Llegué al aula» al llegar. También permite anotar viajes a mano |
| Clases | Curso, universidad (destino de la red), día y hora de entrada |
| Combi | Recorrido GPS de una línea en el mapa en vivo (un punto cada ~20 m) y pines numerados de paraderos, con frecuencia |
| Bitácora | Bitácora de aprendizaje: qué necesitaba, fuente, qué hice, dificultad y solución |
| Perfil | Consentimiento, alias, modo y perfil habituales, y mapa de la zona de 250 m de la casa |

## Cómo se graba un viaje

1. **Salgo ahora** pide permiso de ubicación y empieza a grabar un punto cada 2 s con la mayor precisión. Un servicio en primer plano (aviso fijo «Puntual está grabando tu viaje») sigue grabando con la pantalla apagada. Si la app se cierra, al abrirla de nuevo retoma la grabación.
2. Mientras viaja, la tarjeta del viaje en curso muestra los minutos, los kilómetros, el tramo actual y la precisión del GPS.
3. **Llegué** descarta los puntos con más de 35 m de error y divide el recorrido en tramos según la velocidad (desplazamiento neto en una ventana de ±30 s):
   - quieto (menos de 0,5 m/s) · a pie (hasta 2,2 m/s) · vehículo (desde 3,3 m/s); entre medio se mantiene la clase anterior;
   - los trozos muy cortos (menos de 45 s y 80 m) se unen al vecino, así un semáforo no corta una caminata;
   - quieto entre dos trozos en vehículo es parte del vehículo (paradas, tráfico); quieto justo antes de subir es **espera**.
4. La pantalla de revisión dibuja el recorrido coloreado por tramo. En cada tramo se confirma o corrige el tipo, el vehículo (combi, colectivo, taxi, auto o moto), la línea, dónde bajó (por ejemplo, Urano) y dónde esperó; se pueden unir tramos. Un tramo en combi o colectivo puede guardarse como recorrido de su línea, para que el viaje entre en la validación.
5. El viaje toma el modo, la línea y el lugar de bajada del tramo en vehículo más largo.

Ejemplo: casa → a pie → espera → colectivo → baja en Urano → a pie hasta la Facultad de Ingeniería.

**Privacidad.** El recorrido completo queda solo en el teléfono y en el archivo que la persona exporta (compartirlo solo con el equipo). Al cargarlo, `puntual.db` guarda los tramos (tipo, vehículo, horas, metros) y los nodos de la red donde subió y bajó, nunca la casa ni el recorrido. El perfil guarda solo el centro de la zona de 250 m.

**Entrega.** El botón Exportar revisa el archivo con las mismas reglas que el servidor y lo comparte (WhatsApp, Drive, correo). En la laptop: copiar el JSON en `datos/bitacora/` y ejecutar `npm run bitacora` desde la raíz.

## Archivos

```
lib/modelo.dart       Datos, formato puntual-bitacora v2 y revisión antes de exportar
lib/tramos.dart       Puntos GPS, filtro de precisión, velocidades y detección de tramos
lib/grabador.dart     Grabación con GPS en primer plano (geolocator)
lib/tema.dart         Identidad visual Puntual (colores, fuentes, reloj en baldosas, fichas)
lib/mapa_puntual.dart Mapa híbrido (OpenStreetMap + respaldo offline con red vial de Huancayo)
lib/revision.dart     Revisión del viaje: mapa del recorrido, barra de tramos y edición
lib/logo.dart         Logo de Puntual dibujado en Flutter
lib/almacen.dart      Guardado local en JSON, catálogo y exportación
lib/main.dart         Pantallas (Viajes en vivo, Clases, Combi, Bitácora y Perfil)
assets/catalogo.json  Zonas y destinos de la red (se regenera con npm run catalogo-app)
assets/mapa.json.gz   Red vial compacta de Huancayo para el mapa offline (npm run catalogo-app)
assets/fuentes/       Instrument Sans e IBM Plex Mono
test/modelo_test.dart Pruebas del modelo, mapa offline y detección (recorridos sintéticos)
```

El ícono de la app (`android/app/src/main/res/mipmap-*`) se genera con `python herramientas/renderizar_logo.py` desde la carpeta `docs`.

## Comandos

```
flutter pub get
flutter test                 # 7 pruebas
flutter build apk --release  # build/app/outputs/flutter-apk/app-release.apk
flutter run                  # en un teléfono conectado por USB
```

Para instalar el APK: pasarlo al teléfono y permitir «instalar apps de origen desconocido». En Android 13 o superior, aceptar también las notificaciones (las usa el aviso de grabación). Para grabar con la pantalla apagada, conviene quitar la app del ahorro de batería.
