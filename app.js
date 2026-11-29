"use strict";

const sensors = [
  ["DHT22", "Temperatura y humedad", data => data.dht22, x => `${x.temperatura} °C · ${x.humedad} %`],
  ["PIR", "Presencia", data => data.ambiente, x => x.presencia ? "Detectada" : "Sin presencia"],
  ["LDR", "Nivel de luz · ADC", data => data.ambiente, x => String(x.luz)],
  ["MQ-2", "Lectura de gas · ADC", data => data.ambiente, x => String(x.gas)],
];
const devices = [
  ["luz", "Luz", "Encendida", "Apagada", "Encender", "Apagar"],
  ["ventilador", "Ventilador", "Encendido", "Apagado", "Encender", "Apagar"],
  ["buzzer", "Buzzer", "Activo", "Inactivo", "Activar", "Desactivar"],
  ["servo", "Ventana", "Abierta", "Cerrada", "Abrir", "Cerrar"],
];
const $ = id => document.getElementById(id);
const pending = new Map();
const freshness = 8000;
let latest = null;
let reachable = false;

for (const [index, [name, caption]] of sensors.entries()) {
  $("sensors").insertAdjacentHTML("beforeend", `<article class="sensor"><h3>${name}</h3><output id="sensor-${index}">—</output><p>${caption}</p></article>`);
}
for (const [id, label] of devices) {
  $("actuators").insertAdjacentHTML("beforeend", `<article class="device"><div><h3>${label}</h3><p id="state-${id}">Esperando datos</p></div><div class="buttons"><button type="button" id="toggle-${id}" disabled>Controlar</button><button type="button" id="auto-${id}" disabled>Automático</button></div><p class="feedback" id="feedback-${id}" role="status"></p></article>`);
  $(`toggle-${id}`).onclick = () => send(id, "manual");
  $(`auto-${id}`).onclick = () => send(id, "automatico");
}

function feedback(id, message, kind = "") {
  const target = $(`feedback-${id}`);
  target.textContent = message;
  target.dataset.kind = kind;
}

function fresh(value, now) {
  return Boolean(value && now - value.recibido < freshness);
}

function draw() {
  const now = Date.now();
  const readings = latest?.sensores || {};
  const controller = $("connection");
  const timestamps = Object.values(readings).map(value => value.recibido);
  const up = reachable && timestamps.some(time => now - time < freshness);
  controller.dataset.state = up ? "online" : "waiting";
  controller.textContent = up ? "En línea · MQTT" : "Sin conexión";
  $("updated").textContent = timestamps.length ? "Última lectura " + new Date(Math.max(...timestamps)).toLocaleTimeString("es-SV") : "";
  sensors.forEach(([, , select, format], index) => {
    const reading = select(readings);
    $(`sensor-${index}`).textContent = reading ? format(reading) : "—";
  });
  for (const [id, , on, off, enable, disable] of devices) {
    const state = latest?.actuadores?.[id];
    const connected = reachable && fresh(state, now);
    const order = pending.get(id);
    if (order && state?.id === order.id) {
      pending.delete(id);
      feedback(id, "Confirmado por MQTT");
    } else if (order && now >= order.deadline) {
      pending.delete(id);
      feedback(id, "Sin confirmación", "error");
    }
    $(`state-${id}`).textContent = state
      ? `${state.encendida ? on : off} · ${state.modo === "manual" ? "Manual" : "Automático"}${connected ? "" : " · Último estado"}`
      : "Esperando datos";
    const toggle = $(`toggle-${id}`);
    toggle.textContent = state?.encendida ? disable : enable;
    toggle.disabled = !connected || pending.has(id);
    $(`auto-${id}`).disabled = toggle.disabled || state?.modo === "automatico";
  }
}

async function send(device, modo) {
  if (pending.has(device)) return;
  const id = "web-" + Array.from(crypto.getRandomValues(new Uint8Array(12)), byte => byte.toString(16).padStart(2,"0")).join("");
  pending.set(device, {id, deadline:Date.now()+7500});
  feedback(device, "Enviando…");
  const encendida = modo === "manual" && !latest.actuadores[device].encendida;
  draw();
  try {
    const response = await fetch(`api/actuadores/${device}`, {
      method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({id,modo,encendida}), signal:AbortSignal.timeout(4000),
    });
    if (response.status !== 202) throw new Error("Orden rechazada");
  } catch {
    if (pending.get(device)?.id === id) {
      pending.delete(device);
      feedback(device, "No se pudo confirmar el envío", "error");
      draw();
    }
  }
}

async function refresh() {
  try {
    const response = await fetch("api/estado", {cache:"no-store",signal:AbortSignal.timeout(3000)});
    if (!response.ok) throw new Error("Servicio no disponible");
    latest = await response.json();
    reachable = true;
  } catch {
    reachable = false;
  }
  draw();
  setTimeout(refresh, 1000);
}
refresh();
