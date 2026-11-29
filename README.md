# Backend + ESP32 para el dashboard Casa ACO (Fase 4)

El frontend (`index.html`, `styles.css`, `app.js`) ya está en el servidor y NO se incluye aquí.

Flujo: navegador → Nginx (80) → Node-RED (`nodered`:1880, `/api/`) → Mosquitto (1883) → ESP32 (Wokwi)

## Contrato que usa tu app.js

- `GET /api/estado` → `{ sensores: { dht22:{temperatura,humedad,recibido}, ambiente:{presencia,luz,gas,recibido} }, actuadores: { luz|ventilador|buzzer|servo: {encendida,modo,id,recibido} } }`
- `POST /api/actuadores/<dispositivo>` con `{ id, modo: "manual"|"automatico", encendida }` → responde **202**
- El dashboard marca "Confirmado" cuando el estado devuelve el **mismo id** de la orden, y considera "en línea" lo recibido hace menos de 8 s.

## Tópicos MQTT (JSON)

| Tópico | Contenido |
|---|---|
| `casa/sensor/dht22` | `{"temperatura":25.0,"humedad":60.0}` |
| `casa/sensor/ambiente` | `{"presencia":true,"luz":1234,"gas":900}` |
| `casa/comando/<disp>` | `{"id":"web-...","modo":"manual","encendida":true}` |
| `casa/estado/<disp>` | `{"id":"web-...","encendida":true,"modo":"manual"}` |

Dispositivos: `luz`, `ventilador`, `buzzer`, `servo`.

## Archivos

| Archivo | Dónde va |
|---|---|
| `flows.json` | Node-RED → Import → Deploy |
| `nginx-dashboard.conf` | Solo el bloque `location /api/` dentro del server de tu Nginx |
| `mosquitto.conf`, `compose.fragment.yaml` | Carpeta del compose; integrar el servicio `mosquitto` |
| `wokwi/sketch.ino`, `wokwi/libraries.txt` | Proyecto de Wokwi |
| `simulador-esp32.sh` | Opcional: prueba sin Wokwi |
