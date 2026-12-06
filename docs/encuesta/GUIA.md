# Encuesta a estudiantes: cómo aplicarla

Instrumento completo: `docs/CodeJAM_Puntual_Encuesta.docx` (versión 2: 36 preguntas y texto de consentimiento).
Plataforma: **Google Forms**, anónima, sin pedir correo ni inicio de sesión.

## Versiones

| Versión | Desde | Preguntas | Qué pasa con ella |
|---|---|---|---|
| 1 | 2 dic. 2026 | 11 | Se cierra. Sus respuestas **se conservan** y se analizan aparte. |
| 2 | 4 dic. 2026 | 36 | Formulario nuevo: separa combi, bus, colectivo y mototaxi, pregunta la causa de la tardanza y tiene el consentimiento completo (Ley 29733). |

Las dos versiones no se mezclan: tienen preguntas y opciones distintas.

## 1. Crear el formulario nuevo (5 minutos)

1. Entra a <https://script.google.com> con la cuenta de Google del equipo → **Nuevo proyecto**.
2. Pega todo `crear_formulario_google.gs`, guarda y ejecuta la función `crearEncuestaPuntual`. Acepta los permisos.
3. En **Registro de ejecución** aparecen dos enlaces: EDITAR (solo el equipo) y RESPONDER (el que se comparte).
4. En el formulario: **Respuestas → Vincular con Hojas de cálculo**.
5. Respóndelo una vez en vista previa **dos veces**: una eligiendo combi (deben aparecer las preguntas 14 a 18) y otra
   eligiendo taxi (deben saltarse). Comprueba que «No acepto», «Menos de 18» y «No tengo clases presenciales» terminan la encuesta.
6. En el formulario viejo: **Respuestas → desactivar «Aceptar respuestas»**.

No cambies el número al inicio de cada título ni el texto de las opciones: el resumen reconoce las columnas por ese número.

## 2. Aplicarla

- Compartir el enlace RESPONDER en grupos de WhatsApp de la UPLA (todas las facultades, no solo Ingeniería) y con un QR en clase.
- Meta: **30 respuestas válidas** sumando las dos versiones; el mínimo para mostrar porcentajes es 5. Con menos de 30, el informe lo dice como limitación (estudio exploratorio, margen de unos ±18 puntos).
- Cerrar el formulario el 5 de diciembre por la noche para tener tiempo de procesarla.
- No ofrecer premios que pidan datos personales.

## 3. Qué hacer con las respuestas (versión 2)

| Preguntas | Para qué | Dónde va |
|---|---|---|
| 1–3 | Consentimiento, mayoría de edad y alcance | Filtran las respuestas válidas; se reporta cuántos quedaron fuera |
| 7, 9–13, 17, 19–20 | Zonas de origen, horarios, días, mezcla de modos y duración | Reemplazarán los supuestos de la población simulada de Campus |
| 14–16, 25 | Cómo se reconoce la unidad, dónde sube y dónde baja | Trabajo futuro: qué líneas de transporte público mapear primero |
| 18, 21, 22 | Espera, anticipación y efecto de la lluvia | Calibrar el colchón B, el margen q y el factor de lluvia F_c |
| 23–24, 26–27 | Bajar antes de la puerta y causa de las tardanzas | Introducción y resultados del informe |
| 28–31 | Riesgo al cruzar, inseguridad personal y accesibilidad | Comparar con los puntos críticos; perfiles seguro y accesible |
| 32–35 | Internet móvil, adopción y efecto del escalonado | Ética, equidad e impacto |

## 4. Resumen para el informe y las láminas

1. En la hoja de respuestas de cada formulario: **Archivo → Descargar → Valores separados por comas (.csv)**.
2. Guarda el de la versión 1 como `datos/encuesta/respuestas.csv` y el de la versión 2 como
   `datos/encuesta/respuestas_v2.csv` (esa carpeta no se sube a GitHub).
3. `npm run encuesta` resume el de la versión 2 si existe (o el de la 1); `npm run encuesta -- datos/encuesta/respuestas.csv`
   resume el otro. Reconoce solo la versión e imprime modos, horarios, minutos de viaje, tardanzas y su causa, bajada antes de
   la puerta, riesgo al cruzar, internet móvil y efecto del escalonado.
4. `npm run presentacion` y la lámina 16 muestra esos totales. Con menos de 5 respuestas válidas no muestra porcentajes.

Solo salen totales y porcentajes: ninguna respuesta individual ni texto libre (referencia, preguntas 15, 16, 25, 29 y 36) llega a las láminas.
En Campus, el colectivo y el mototaxi se cuentan con el taxi (cada unidad suma un vehículo en la puerta) y la moto con el auto.

Completar en `docs/herramientas/generar_encuesta.cjs` e informe: fechas de aplicación y número de respuestas válidas (marcadores `[[...]]`).

**Importante:** hasta que la población de Campus se recalcule con la encuesta, sus resultados siguen rotulados como **simulados**. Las respuestas no se suben al repositorio ni se pegan en herramientas de IA (así lo declara el informe).
