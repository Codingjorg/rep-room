// Music from Spotify in the solo room. Signing in happens on accounts.spotify.com (OAuth with PKCE), so this site never sees a user name or password.
// Kept on this computer: one renewable key (localStorage) that Spotify can cancel, and the chosen music. The one-hour key only lives in memory.
import { CLIENT_ID } from "./spotify-config.js";

const AUTH = "https://accounts.spotify.com/", API = "https://api.spotify.com/v1/", KEY = "spotify-key", PICK = "spotify-pick", TRIP = "spotify-trip";
const SCOPES = "streaming user-read-email user-read-private user-modify-playback-state playlist-read-private";      // the first three are what Spotify's player demands
const $ = id => document.getElementById(id), BACK = location.origin + location.pathname.replace(/index\.html$/, "");
const read = (s, k) => { try { return s.getItem(k); } catch { return null; } }, write = (s, k, v) => { try { v === null ? s.removeItem(k) : s.setItem(k, v); } catch {} };
const say = t => { $("musicsays").textContent = t; }, text = (tag, t, parent) => { const e = document.createElement(tag); e.textContent = t; parent?.append(e); return e; };
const b64 = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), random = () => b64(crypto.getRandomValues(new Uint8Array(48)));
const VALID = /^spotify:(track|album|playlist|artist):[A-Za-z0-9]+$/;

let access = "", ends = 0, player, device, begun = false, wanted = true, stopped = false, line = Promise.resolve(), pick = load();
function load() {                                                    // { list: {uri, name} } or { songs: [{uri, name}] }
  try { const p = JSON.parse(read(localStorage, PICK)), ok = x => VALID.test(x?.uri) && typeof x.name === "string"; if (ok(p?.list)) return { list: p.list }; if (Array.isArray(p?.songs) && p.songs.every(ok)) return { songs: p.songs }; } catch {}
  return { songs: [] };
}
const chosen = () => !!pick.list || pick.songs.length > 0, linked = () => !!read(localStorage, KEY);

// ---- signing in ----
async function link() {
  const verifier = random(), state = random(), hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  write(sessionStorage, TRIP, JSON.stringify({ verifier, state }));
  location.assign(AUTH + "authorize?" + new URLSearchParams({ client_id: CLIENT_ID, response_type: "code", redirect_uri: BACK, scope: SCOPES, state, code_challenge_method: "S256", code_challenge: b64(hash) }));
}
async function keys(form) {
  const r = await fetch(AUTH + "api/token", { method: "POST", body: new URLSearchParams({ client_id: CLIENT_ID, ...form }), credentials: "omit", cache: "no-store" }), d = await r.json().catch(() => ({}));
  if (!r.ok) { if (d.error === "invalid_grant") forget(); throw new Error(d.error === "invalid_grant" ? "Your Spotify login has ended. Log in again." : "Spotify did not accept the sign-in. Try again in a moment."); }
  access = d.access_token; ends = Date.now() + (d.expires_in - 60) * 1000; if (d.refresh_token) write(localStorage, KEY, d.refresh_token); return access;
}
async function comeBack() {                                          // returning from Spotify with a one-time code
  const q = new URLSearchParams(location.search); if (!q.has("state") || !(q.has("code") || q.has("error"))) return;
  history.replaceState(null, "", location.pathname);                 // the code must not stay in the address bar or history
  let trip; try { trip = JSON.parse(read(sessionStorage, TRIP)); } catch {} write(sessionStorage, TRIP, null);
  if (!trip || trip.state !== q.get("state")) throw new Error("That sign-in did not start here, so it was ignored.");
  if (q.has("error")) throw new Error("The Spotify login was cancelled.");
  await keys({ grant_type: "authorization_code", code: q.get("code"), redirect_uri: BACK, code_verifier: trip.verifier });
}
// one tab at a time, because Spotify may replace the key when it is used
const token = (fresh = false) => navigator.locks.request("spotify-key", async () => { if (!fresh && access && Date.now() < ends) return access; const k = read(localStorage, KEY); if (!k) throw new Error("You are not logged in to Spotify."); return keys({ grant_type: "refresh_token", refresh_token: k }); });
function forget() { access = ""; ends = 0; write(localStorage, KEY, null); write(localStorage, PICK, null); pick = { songs: [] }; player?.disconnect(); player = device = null; show(); }

async function api(path, method = "GET", body, again = true) {
  const r = await fetch(API + path, { method, headers: { Authorization: "Bearer " + await token(), ...(body && { "Content-Type": "application/json" }) }, body: body && JSON.stringify(body), credentials: "omit", cache: "no-store" });
  if (r.status === 401 && again) { await token(true); return api(path, method, body, false); }
  if (!r.ok) throw new Error(r.status === 403 ? "Spotify said no. This needs Spotify Premium, and the account must be on this site's guest list at Spotify." : r.status === 429 ? "Too many requests to Spotify. Try again later." : `Spotify answered with an error (${r.status}).`);
  return method === "GET" ? r.json() : null;
}

// ---- choosing ----
function show() {
  const on = linked(); $("link").hidden = on; $("linked").hidden = !on; $("picked").replaceChildren();
  if (!on) { $("found").replaceChildren(); return; }
  write(localStorage, PICK, JSON.stringify(pick));
  for (const x of pick.list ? [pick.list] : pick.songs) { const li = text("li", x.name, $("picked")), b = text("button", "Remove", li); b.type = "button"; b.setAttribute("aria-label", "Remove " + x.name); b.onclick = () => { pick = pick.list ? { songs: [] } : { songs: pick.songs.filter(s => s.uri !== x.uri) }; show(); }; }
  if (!chosen()) text("li", "Nothing chosen yet: the room starts without music.", $("picked"));
}
function offer(title, items, song) {
  const good = (items ?? []).filter(x => x && VALID.test(x.uri)); if (!good.length) return; text("h3", title, $("found")); const ul = text("ul", "", $("found"));
  for (const x of good) {
    const by = x.artists?.map(a => a.name).join(", ") || x.owner?.display_name, name = x.name + (by ? " – " + by : ""), li = text("li", name, ul), b = text("button", song ? "Add" : "Choose", li); b.type = "button"; b.setAttribute("aria-label", b.textContent + " " + name);
    b.onclick = () => { if (!song) pick = { list: { uri: x.uri, name } }; else if (!pick.songs?.some(s => s.uri === x.uri)) pick = { songs: [...(pick.songs ?? []), { uri: x.uri, name }].slice(-100) }; show(); };
  }
}
const attempt = f => async e => { e?.preventDefault(); say(""); try { await f(); } catch (x) { say(x.message); } };
const search = async () => { const q = $("query").value.trim(); if (!q) return; const d = await api("search?" + new URLSearchParams({ q: q.slice(0, 250), type: "track,album,playlist", limit: 6 })); $("found").replaceChildren(); offer("Songs", d.tracks?.items, true); offer("Albums", d.albums?.items); offer("Playlists", d.playlists?.items); if (!$("found").children.length) say("Nothing found."); };
const mine = async () => { const d = await api("me/playlists?limit=50"); $("found").replaceChildren(); offer("Your playlists", d.items); if (!$("found").children.length) say("No playlists found in this account."); };

// ---- playing: Spotify's own player, loaded only when an account is linked ----
function start() {
  if (player || !linked()) return;
  const make = () => {
    player = new Spotify.Player({ name: "Rep Room", volume: .6, getOAuthToken: give => token().then(give, x => say(x.message)) });
    player.addListener("ready", ({ device_id }) => { device = device_id; }); player.addListener("not_ready", () => { device = null; });
    player.addListener("player_state_changed", playing);
    for (const [e, t] of [["initialization_error", "Spotify's player does not work in this browser."], ["authentication_error", "Spotify did not accept the login. Log out and log in again."], ["account_error", "Playing music needs Spotify Premium."], ["playback_error", "Spotify could not play this."], ["autoplay_failed", "The browser blocked the music. Press Play music."]]) player.addListener(e, () => trouble(t));
    player.connect();
  };
  if (window.Spotify) return make();
  window.onSpotifyWebPlaybackSDKReady = make; const s = document.createElement("script"); s.src = "https://sdk.scdn.co/spotify-player.js"; s.onerror = () => say("Spotify's player could not be loaded. An ad blocker may be stopping it."); document.head.append(s);
}
function trouble(t) { say(t); $("track").textContent = t; $("track").removeAttribute("href"); $("cover").hidden = true; $("playing").hidden = false; }
function playing(s) {
  const t = s?.track_window?.current_track; if (!t || stopped) return; $("playing").hidden = false; const art = t.album?.images?.[0]?.url;
  $("track").textContent = t.name + " – " + t.artists.map(a => a.name).join(", "); if (/^[A-Za-z0-9]+$/.test(t.id ?? "")) $("track").href = "https://open.spotify.com/track/" + t.id; else $("track").removeAttribute("href");
  $("cover").hidden = !art; if (art && $("cover").src !== art) $("cover").src = art;
}
async function begin() {
  for (let i = 0; !device && i < 100; i++) await new Promise(r => setTimeout(r, 100)); if (!device) throw new Error("Spotify's player did not start.");
  const at = "?device_id=" + encodeURIComponent(device); await api("me/player/play" + at, "PUT", pick.list ? { context_uri: pick.list.uri } : { uris: pick.songs.map(s => s.uri) });
  begun = true; await api("me/player/repeat" + at + "&state=context", "PUT").catch(() => {});
}
const next = f => line = line.then(f).catch(x => trouble(x.message));
const active = () => linked() && chosen() && player;
export const unlock = () => { player?.activateElement?.(); };         // must happen inside the click on Start
// Spotify does not allow other sound on top of its music, so the music pauses while the voice speaks.
export const hush = () => active() && begun ? Promise.race([next(() => player?.pause()), new Promise(r => setTimeout(r, 800))]) : null;
export const resume = () => { if (active() && wanted && !stopped) next(() => stopped || !wanted ? null : begun ? player.resume() : begin()); };
export const stop = () => { stopped = true; $("playing").hidden = true; return Promise.race([next(async () => { await player?.pause(); player?.disconnect(); }), new Promise(r => setTimeout(r, 800))]); };

if (CLIENT_ID) {
  $("music").hidden = false;
  $("link").onclick = attempt(link); $("find").onsubmit = attempt(search); $("lists").onclick = attempt(mine); $("unlink").onclick = () => { forget(); say("You are logged out of Spotify, and its key is deleted from this computer."); };
  $("hold").onclick = () => { wanted = !wanted; $("hold").textContent = wanted ? "Pause music" : "Play music"; if (wanted) { unlock(); resume(); } else next(() => player?.pause()); };
  $("skip").onclick = () => { if (!begun) return; wanted = true; $("hold").textContent = "Pause music"; next(() => player.nextTrack()); };   // skipping also starts paused music
  const now = location.hash === "#spotify-login"; if (now) history.replaceState(null, "", location.pathname);      // from the button on the front page
  show(); if (now && !linked()) attempt(link)(); else comeBack().catch(x => say(x.message)).then(() => { show(); start(); });
}
