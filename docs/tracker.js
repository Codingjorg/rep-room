// Runs in the background on this computer only: finds the body in each camera picture and counts the movements.
import { FilesetResolver, PoseLandmarker } from "./vendor/vision_bundle.mjs";
import { MotionJudge } from "./motion.js";

const GOOD = 1000 / 24, ENOUGH = 14;            // ms a picture that needs no further search; pictures a second the rules need
const here = p => new URL(p, import.meta.url).href;
let files, stamp = 0, loads = 0;
const canvas = new OffscreenCanvas(640, 360), pen = canvas.getContext("2d", { willReadFrequently: true });

async function load(model, delegate) {
  files ??= await FilesetResolver.forVisionTasks(here("vendor/wasm"), true);
  // the loader script only works the first time it runs, so every start gets its own address
  return PoseLandmarker.createFromOptions({ ...files, wasmLoaderPath: `${files.wasmLoaderPath}?${loads++}` }, { baseOptions: { modelAssetPath: here(`models/pose_${model}.task`), delegate }, runningMode: "VIDEO", numPoses: 1 });
}
function look(body, ms) { stamp = Math.max(stamp + 1, Math.round(ms)); return body.detectForVideo(pen.getImageData(0, 0, canvas.width, canvas.height), stamp); }   // plain pixels: some graphics drivers hand over an empty canvas
function paint(frame) {
  const w = frame.displayWidth, h = frame.displayHeight, s = Math.min(1, 640 / Math.max(w, h)), W = Math.round(w * s), H = Math.round(h * s);
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  pen.drawImage(frame, 0, 0, W, H);
}

// Tries the models on this computer with real camera pictures and keeps the best one that is fast enough.
async function choose(next, only, noGpu) {
  const tried = [];
  const plan = only ? [only] : [["full", "GPU"], ["full", "CPU"], ["lite", "GPU"], ["lite", "CPU"]].filter(x => !(noGpu && x[1] === "GPU"));
  for (const [model, chip] of plan) {
    if (chip === "GPU" && tried.some(x => x.chip === "GPU" && !(x.ms < 200))) continue;      // no usable graphics chip: do not test it twice
    postMessage({ busy: `Testing your computer: ${model} model on the ${chip === "GPU" ? "graphics chip" : "processor"}` });
    try {
      const body = await load(model, chip), times = [];
      for (let i = 0; i < 18 && !(i > 6 && times.at(-1) > 250); i++) {
        const frame = await next(); if (!frame) break;
        paint(frame); const ms = frame.timestamp / 1000; frame.close();
        const a = performance.now(); look(body, ms); if (i > 4) times.push(performance.now() - a);
      }
      const ms = times.sort((a, b) => a - b)[times.length >> 1] ?? 1e9; tried.push({ model, chip, ms, body });
      if (ms <= GOOD) break;
    } catch (e) { tried.push({ model, chip, ms: Infinity, error: String(e?.message ?? e).slice(0, 200) }); }
  }
  const works = tried.filter(x => x.body); if (!works.length) throw new Error(tried.map(x => x.error).join(" | "));
  const quick = works.filter(x => 1000 / x.ms >= ENOUGH * 1.25), full = quick.filter(x => x.model === "full");
  const best = (full.length ? full : quick.length ? quick : works).sort((a, b) => a.ms - b.ms)[0];
  for (const x of works) if (x !== best) x.body.close();
  postMessage({ tried: tried.map(({ model, chip, ms, error }) => ({ model, chip, ms: Math.round(ms), error })) });
  return best;
}

onmessage = async ({ data: { pictures, only } }) => {
  try {
    const reader = pictures.getReader(), next = async () => { const { value, done } = await reader.read(); return done ? null : value; };
    let best = await choose(next, only), judge = new MotionJudge(), fps = 0, before = null, slow = 0, frame, trusted = !!only || best.chip === "CPU", empty = 0, second = null, asked = 0, disagree = 0;
    while ((frame = await next())) {
      const t = frame.timestamp / 1e6; paint(frame); frame.close();
      const r = look(best.body, t * 1000), p = r.landmarks[0], w = r.worldLandmarks[0], ratio = canvas.width / canvas.height;
      // A graphics chip can be fast and still see nothing. Until it has found a body, the processor gives a second opinion.
      if (!trusted) {
        if (p) { trusted = true; second?.close(); second = null; }
        else if ((empty += before === null ? 0 : t - before) > 2 && t - asked > .5) {
          asked = t; second ??= await load("lite", "CPU"); disagree = look(second, t * 1000).landmarks[0] ? disagree + 1 : 0;
          if (disagree >= 3) { best.body.close(); second.close(); second = null; trusted = true; best = await choose(next, null, true); before = null; continue; }
        }
      }
      judge.update(t, p && p.map(q => [q.x * ratio, q.y, q.z, q.visibility]), w && w.map(q => [q.x, q.y, q.z]));
      if (before !== null && t > before) fps = fps ? .9 * fps + .1 / (t - before) : 1 / (t - before);
      if (best.model === "full" && !only) {                                          // too slow after all (warm laptop, many videos): the lighter model
        slow = fps < ENOUGH ? slow + (t - (before ?? t)) : 0;
        if (slow > 6) { const lite = await load("lite", best.chip); best.body.close(); best = { model: "lite", chip: best.chip, body: lite }; slow = 0; }
      }
      before = t;
      const f = judge.f;
      postMessage({ counts: judge.reps, now: judge.now, maybe: judge.maybe, moving: judge.moving, whole: !!f && f.see_body >= .5 && f.see_legs >= .5, joints: p ? p.map(q => [q.x, q.y, q.visibility]) : null, fps, model: best.model, chip: best.chip });
    }
    postMessage({ ended: true });
  } catch (e) { postMessage({ error: String(e?.message ?? e) }); }
};
