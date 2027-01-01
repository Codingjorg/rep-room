import { joinRoom } from "./vendor/trystero.js";
import { EXERCISES } from "./motion.js";

const $ = id => document.getElementById(id), LABELS = { "Squat": "Squats", "Kick": "Kicks", "Punch": "Punches", "Hook": "Hooks", "Uppercut": "Uppercuts", "Backwards roll": "Backwards rolls", "LFSLLH": "LFSLLH", "RFSLLH": "RFSLLH" };
const WORDS = { ...LABELS, LFSLLH: "Left foot lateral hops", RFSLLH: "Right foot lateral hops" }, FULL = { LFSLLH: "Left foot single leg lateral hops", RFSLLH: "Right foot single leg lateral hops" };
const MODE = document.documentElement.dataset.mode, SOLO = MODE === "solo", ASKS = SOLO || MODE === "challenge", SLOT = SOLO ? 35_000 : 20_000, STORE = ASKS ? "counts-" + MODE : "counts-3", none = () => EXERCISES.map(() => 0);
const ALWAYS = "Backwards roll", ASKED = EXERCISES.filter(x => x !== ALWAYS);      // the interval rooms never ask for a roll, but one always counts
const BONES = [[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28],[27,31],[28,32]];
const MOST = 12, UPLOAD = 3_000_000;                                  // people in one room; bits a second for all outgoing videos together
const query = new URLSearchParams(location.search);
const secret = () => (location.hash.match(/^#room=([a-z0-9]{8,40})$/) ?? [])[1] ?? "";
const kept = () => { try { const a = JSON.parse(sessionStorage.getItem(STORE)); return Array.isArray(a) && a.length === EXERCISES.length && a.every(Number.isInteger) ? a : none(); } catch { return none(); } };   // survives a page reload
const keep = a => { try { sessionStorage.setItem(STORE, JSON.stringify(a)); } catch {} };
const people = new Map();                                             // "me" or the other browser's id -> person
let room, send, camera, worker, zero = kept().map(n => -n), raw = none(), points = kept(), mine = { name: "", counts: kept(), now: null, maybe: null, fps: 0 }, sentAt = 0, sentAs = "", waiting = 0;
const sum = a => a.reduce((x, y) => x + y, 0), make = (tag, cls, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; parent?.append(e); return e; };

function door() {
  if (SOLO) return;
  const p = secret(); $("who").textContent = p ? "This is a private room: only people with the link can join and see your camera." : "This is the open room: anyone who opens this page can join and see your camera.";
  $("private").hidden = !!p; $("public").hidden = !p;
}
if (!SOLO) $("public").onclick = e => { e.preventDefault(); history.replaceState(null, "", location.pathname + location.search); door(); };
door(); addEventListener("hashchange", () => room ? location.reload() : door());
if (!SOLO) try { $("name").value = localStorage.getItem("name") ?? ""; } catch {}
if (!SOLO) $("private").onclick = e => { e.preventDefault(); location.hash = "room=" + [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(36).padStart(2, "0")).join(""); };

function add(id, name) {
  const p = { id, counts: none(), total: 0 }, tile = p.tile = make("section", id === "me" ? "tile me" : "tile", $("grid"));
  p.video = make("video", "", tile); Object.assign(p.video, { muted: true, autoplay: true, playsInline: true });
  if (id === "me") p.canvas = make("canvas", "", tile);
  const words = make("div", "words", tile), left = make("div", "", words);
  p.nameEl = make("div", "name", left); p.doing = make("div", "doing", left);
  const total = make("div", "total", words); p.totalEl = make("b", "", total); p.rank = make("small", "", total);
  const parts = make("div", "parts", words);
  p.parts = EXERCISES.map(x => { const s = make("span", "", parts), b = make("b", "", s); s.append(" " + LABELS[x]); if (FULL[x]) s.title = FULL[x]; return { s, b }; }); p.speed = make("span", "speed", parts);
  people.set(id, p); if (ASKS && begun()) p.parts.forEach(({ s }, i) => s.classList.toggle("asked", EXERCISES[i] === asked(clock()))); update(p, { name, counts: p.counts, now: null, maybe: null, fps: 0 }); layout(); return p;
}
function drop(id) { people.get(id)?.tile.remove(); people.delete(id); layout(); ranks(); }

function update(p, s) {
  const total = sum(s.counts);
  if (total > p.total) { p.totalEl.classList.remove("hit"); void p.totalEl.offsetWidth; p.totalEl.classList.add("hit"); }
  p.total = total; p.counts = s.counts; p.nameEl.textContent = SOLO ? "" : p.id === "me" ? s.name + " (you)" : s.name; p.totalEl.textContent = total;
  p.doing.textContent = s.note || (s.now ? LABELS[s.now] : s.maybe ? LABELS[s.maybe] + "? Finish the rep" : ""); p.doing.className = "doing" + (s.now ? " on" : s.maybe ? " half" : "");
  p.parts.forEach(({ s: el, b }, i) => { b.textContent = s.counts[i]; el.classList.toggle("on", s.now === EXERCISES[i]); });
  p.speed.textContent = s.fps ? `${Math.round(s.fps)} pictures/s` : ""; ranks();
}
function ranks() {
  const all = [...people.values()], top = Math.max(0, ...all.map(p => p.total));
  for (const p of all) {
    const place = 1 + all.filter(q => q.total > p.total).length, tied = all.filter(q => q.total === p.total).length > 1;
    p.rank.textContent = " actions" + (all.length > 1 && top ? `, ${tied ? "tied " : ""}no. ${place}` : ""); p.tile.classList.toggle("first", all.length > 1 && top > 0 && p.total === top);
  }
}

// Both interval rooms last 40 minutes for each person, counted from when the tracker is ready. A reload in the challenge does not start a new 40 minutes.
const SESSION = 40 * 60_000, BEGAN = "began-" + MODE, CALL = 5000; let started = 0, over = false, saidNow = -1, saidNext = -1;
const startSession = () => { started = Date.now(); try { sessionStorage.setItem(BEGAN, started); } catch {} tick(); };
function oldSession() {                                              // carry on after a reload, or begin with empty counts
  let t = 0; try { t = SOLO ? 0 : +sessionStorage.getItem(BEGAN) || 0; } catch {}
  if (t && t <= Date.now() && Date.now() - t < SESSION) started = t; else { points = none(); mine.counts = none(); keep(points); }
}
const forget = () => { keep(none()); try { sessionStorage.removeItem(BEGAN); } catch {} };

// The voice: recorded words in voice/, played one after the other.
let sound, free = 0; const clips = new Map();
const music = SOLO ? await import("./spotify.js").catch(e => { console.warn("music", e); return null; }) : null; let after;
const clip = n => { if (!clips.has(n)) clips.set(n, fetch(`voice/${n}.mp3`).then(r => r.arrayBuffer()).then(b => sound.decodeAudioData(b))); return clips.get(n); };
let queue = Promise.resolve();
function say(...names) {
  (window.spoken ??= []).push(...names); const parts = Promise.all(names.map(clip));
  queue = queue.then(async () => { const ready = await parts; clearTimeout(after); await music?.hush(); for (const buffer of ready) { const s = sound.createBufferSource(); s.buffer = buffer; s.connect(sound.destination); free = Math.max(free, sound.currentTime); s.start(free); free += buffer.duration + .08; } }).catch(e => console.warn("voice", e)).then(() => { clearTimeout(after); if (!over) after = setTimeout(() => { if (!over) music?.resume(); }, Math.max(0, free - sound.currentTime) * 1000 + 200); });
}
function voice() { sound = new AudioContext(); sound.resume(); ASKED.forEach(x => { for (const n of ["now-", "next-"]) clip(n + EXERCISES.indexOf(x)).catch(() => {}); }); }
const number = n => n < 100 ? ["n-" + n] : n < 4100 ? ["h-" + Math.floor(n / 100), ...(n % 100 ? ["n-" + n % 100] : [])] : [];

async function finish() {
  if (over) return; over = true; const counts = [...mine.counts], total = sum(counts); forget();
  worker?.terminate(); camera.getTracks().forEach(t => t.stop()); music?.stop();
  for (const [i, x] of EXERCISES.entries()) { const li = make("li", "", $("sums")); make("b", "", li).textContent = counts[i]; li.append(" " + (FULL[x] ?? (counts[i] === 1 ? x : LABELS[x]))); }
  $("all").textContent = `${total} ${total === 1 ? "action" : "actions"} in total`; $("room").hidden = true; $("over").hidden = false; $("again").focus();
  say("done", ...counts.flatMap((n, i) => ["now-" + i, ...number(n)])); await room?.leave(); room = null;
}
if (ASKS) $("again").onclick = () => location.reload();

// Solo: the same as the challenge below, but the clock starts with the session, in a random round.
const first = (1 + Math.floor(Math.random() * 1e6)) * SLOT * ASKED.length;
const begun = () => !SOLO || started > 0, clock = () => SOLO ? first + Date.now() - started : Date.now();
// The challenge: which movement is asked for follows from the clock, so everyone in the room gets the same one without a server.
function order(round) {
  let seed = round * 2654435761 >>> 0; const o = [...ASKED], random = () => { seed = seed + 0x6D2B79F5 >>> 0; let x = Math.imul(seed ^ seed >>> 15, 1 | seed); x ^= x + Math.imul(x ^ x >>> 7, 61 | x); return ((x ^ x >>> 14) >>> 0) / 2 ** 32; };
  for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o;
}
function asked(ms) {
  const slot = Math.floor(ms / SLOT), n = ASKED.length, round = Math.floor(slot / n), o = order(round);
  if (o[0] === order(round - 1)[n - 1]) [o[0], o[1]] = [o[1], o[0]];                 // never the same one twice in a row
  return o[slot % n];
}
function tick() {
  if (over) return;
  if (!begun()) { $("asked").textContent = "Get ready"; return; }
  const t = clock(), now = asked(t), total = started ? started + SESSION - Date.now() : SESSION, left = Math.min(SLOT - t % SLOT, Math.max(0, total)), slot = Math.floor(t / SLOT), last = total <= SLOT - t % SLOT;
  if (total <= 0) return finish();
  if (started && saidNow !== slot) { saidNow = slot; say("now-" + EXERCISES.indexOf(now)); }
  if (started && !last && left <= CALL && saidNext !== slot) { saidNext = slot; say("next-" + EXERCISES.indexOf(asked(t + SLOT))); }
  if ($("asked").textContent !== WORDS[now]) { $("asked").textContent = WORDS[now]; for (const p of people.values()) p.parts.forEach(({ s }, i) => s.classList.toggle("asked", EXERCISES[i] === now)); }
  $("next").textContent = (last ? "Last one" : "Next: " + WORDS[asked(t + SLOT)]) + (started ? `. ${Math.floor(Math.ceil(total / 1000) / 60)}:${String(Math.ceil(total / 1000) % 60).padStart(2, "0")} left in total` : ""); $("left").textContent = Math.ceil(left / 1000); $("bar").style.transform = `scaleX(${left / SLOT})`;
}
if (ASKS) { tick(); setInterval(tick, 100); }
// everybody gets the same size: the column count that gives the largest 16:9 tiles
function layout() {
  const g = $("grid"), n = people.size || 1, W = g.clientWidth, H = g.clientHeight, gap = 4; let best = { w: 0 };
  for (let c = 1; c <= n; c++) { const r = Math.ceil(n / c), w = Math.floor(Math.min((W - gap * (c - 1)) / c, (H - gap * (r - 1)) / r * 16 / 9)); if (w > best.w) best = { w, c }; }
  g.style.gridTemplateColumns = `repeat(${best.c ?? 1}, ${Math.max(1, best.w)}px)`; g.style.gridAutoRows = `${Math.floor(best.w * 9 / 16)}px`;
  status();
}
new ResizeObserver(layout).observe($("grid"));
function status(text) {
  if (SOLO) { $("status").textContent = text ?? "Solo room: only you. Your video stays on this computer."; return; }
  const others = people.size - 1; $("status").textContent = text ?? (others > 0 ? `${people.size} people in the ${secret() ? "private" : "open"} room` : `Only you in the ${secret() ? "private" : "open"} room. Others appear here when they join.`);
}

function skeleton(joints, s) {
  const c = people.get("me").canvas, v = people.get("me").video, w = v.videoWidth || 640, h = v.videoHeight || 360; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const x = c.getContext("2d"); x.clearRect(0, 0, w, h); if (!joints) return;
  x.strokeStyle = x.fillStyle = s.now ? "#6fdc7a" : s.maybe ? "#ffd23f" : "#f3f1ec"; x.lineWidth = h / 110; x.lineCap = "round"; x.globalAlpha = .85;
  for (const [a, b] of BONES) if (Math.min(joints[a][2], joints[b][2]) > .5) { x.beginPath(); x.moveTo(joints[a][0] * w, joints[a][1] * h); x.lineTo(joints[b][0] * w, joints[b][1] * h); x.stroke(); }
}

function share(force) {                                              // at once when something changed, otherwise every 3 seconds
  if (!send) return; const s = { name: mine.name, counts: mine.counts, now: mine.now, maybe: mine.maybe, fps: Math.round(mine.fps) }, as = JSON.stringify([s.name, s.counts, s.now, s.maybe]), t = performance.now();
  if (force || as !== sentAs || t - sentAt > 3000) { sentAs = as; sentAt = t; send(s).catch(() => {}); }
}
function clean(d) {                                                  // never trust what another browser sends
  if (!d || typeof d !== "object" || !Array.isArray(d.counts)) return null;
  const known = x => EXERCISES.includes(x) ? x : null, number = (x, top) => Number.isFinite(x) ? Math.min(top, Math.max(0, Math.floor(x))) : 0;
  return { name: String(d.name ?? "").replace(/[\p{C}]/gu, "").trim().slice(0, 20) || "No name", counts: EXERCISES.map((_, i) => number(d.counts[i], 99999)), now: known(d.now), maybe: known(d.maybe), fps: number(d.fps, 240) };
}
async function budget() {                                            // the upload is shared between all receivers
  const others = Object.values(room?.getPeers() ?? {}), rate = Math.max(120_000, Math.min(900_000, UPLOAD / Math.max(1, others.length)));
  for (const { connection } of others) for (const s of connection?.getSenders() ?? []) if (s.track?.kind === "video") {
    const p = s.getParameters(); if (!p.encodings?.length || p.encodings[0].maxBitrate === rate) continue;
    p.encodings[0].maxBitrate = rate; p.encodings[0].scaleResolutionDownBy = others.length > 6 ? 2 : 1; p.degradationPreference = "maintain-framerate"; try { await s.setParameters(p); } catch {}
  }
}

function track() {
  const [t] = camera.getVideoTracks(), pictures = new MediaStreamTrackProcessor({ track: t.clone(), maxBufferSize: 1 }).readable;
  worker = new Worker("tracker.js", { type: "module" });
  const failed = why => { mine.note = "Tracking does not work here"; update(people.get("me"), mine); status("The movement tracker could not start: " + why); };
  worker.onerror = e => failed(e.message || "unknown reason");
  worker.onmessage = ({ data: d }) => {
    if (d.tried) { window.tracker = d.tried; console.info("tracker speeds", d.tried); return; }
    if (d.busy) { mine.note = d.busy; return update(people.get("me"), mine); }
    if (d.error) return failed(d.error);
    if (d.ended) { mine.note = "The camera stopped"; return update(people.get("me"), mine); }
    if (over) return; if (ASKS) { if (!started) startSession(); else tick(); if (over) return; }
    const t = clock(); if (ASKS) points = points.map((n, i) => n + (EXERCISES[i] === ALWAYS || [asked(t), asked(t - 1500)].includes(EXERCISES[i]) ? d.counts[i] - raw[i] : 0));      // a rep that ends just after the switch still counts
    raw = d.counts; Object.assign(mine, { counts: ASKS ? points : raw.map((n, i) => n - zero[i]), now: d.now, maybe: d.maybe, fps: d.fps, model: d.model, chip: d.chip, note: d.now || d.maybe ? "" : !d.joints ? "Nobody in view" : !d.whole ? "Whole body not in view" : "" });
    window.me = mine; const p = people.get("me"); if (performance.now() - waiting > 90 || sum(mine.counts) !== p.total) { if (sum(mine.counts) !== p.total) keep(mine.counts); waiting = performance.now(); update(p, mine); }
    skeleton(d.joints, d); share();
  };
  const only = query.get("tracker")?.match(/^(full|lite)-(GPU|CPU)$/)?.slice(1);     // for testing: ?tracker=lite-CPU
  worker.postMessage({ pictures, only }, [pictures]);
}

function connect() {
  room = joinRoom({ appId: "rep-room/3/" + location.host + location.pathname.replace(/index\.html$/, ""), identity: "none", maxUsers: MOST, ...(secret() && { password: secret() }) }, secret() ? "private" : "open");
  const state = room.makeAction("state"); send = state.send;
  state.onMessage((d, { peerId }) => { const s = clean(d); if (s) update(people.get(peerId) ?? add(peerId, s.name), s); });
  room.onPeerJoin(({ peerId }) => { if (!people.has(peerId)) add(peerId, "Connecting"); room.addStream(camera, { target: peerId }).then(budget).catch(() => {}); share(true); });
  room.onPeerStream((stream, { peerId }) => { const p = people.get(peerId) ?? add(peerId, "Connecting"); p.video.srcObject = stream; p.video.play().catch(() => {}); setTimeout(budget, 1500); });
  room.onPeerLeave(({ peerId }) => { drop(peerId); budget(); });
  room.onError(e => {
    if (e.code === "room-full" && people.size < 2) status(`The room is full (${MOST} people).`);
    else if (e.code === "peer-connect-failed") status("Someone could not be connected: one of the two networks blocks direct video.");
  });
}

$("join").onsubmit = async e => {
  e.preventDefault(); const tell = t => { $("problem").textContent = t; };
  mine.name = SOLO ? "You" : $("name").value.trim().slice(0, 20); if (!mine.name) return tell("Write a name first.");
  if (!("MediaStreamTrackProcessor" in window) || !navigator.mediaDevices) return tell("This needs Chrome, Edge or another Chromium browser on a PC.");
  $("go").disabled = true; tell("");
  if (ASKS) { voice(); music?.unlock(); }
  try { camera = await navigator.mediaDevices.getUserMedia({ audio: false, video: { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 30 } } }); }
  catch (x) { $("go").disabled = false; return tell({ NotAllowedError: "The camera is blocked. Allow it with the camera icon in the address bar, then try again.", NotFoundError: "No camera was found. Plug one in and try again.", NotReadableError: "Another program is using the camera. Close it and try again." }[x.name] ?? "The camera did not start: " + x.message); }
  if (!SOLO) try { localStorage.setItem("name", mine.name); } catch {}
  if (ASKS) oldSession();
  $("door").hidden = true; $("room").hidden = false; const p = add("me", mine.name); update(p, mine); p.video.srcObject = camera; p.video.play().catch(() => {});
  track(); if (!SOLO) connect(); navigator.wakeLock?.request("screen").catch(() => {});
};
$("zero").onclick = () => { zero = [...raw]; points = none(); mine.counts = none(); keep(mine.counts); update(people.get("me"), mine); share(true); };
$("leave").onclick = async () => { over = true; forget(); clearTimeout(after); const quiet = music?.stop(); camera.getTracks().forEach(t => t.stop()); worker?.terminate(); await Promise.race([room?.leave(), new Promise(r => setTimeout(r, 800))]); await quiet; location.reload(); };
if (!SOLO) $("invite").onclick = async () => { try { await navigator.clipboard.writeText(location.href); $("invite").textContent = "Link copied"; } catch { $("invite").textContent = "Copy the address bar"; } setTimeout(() => { $("invite").textContent = "Copy invite link"; }, 2000); };
addEventListener("pagehide", () => { room?.leave(); });
