// the web rules for squats and kicks (docs/motion.js) must say the same as the PC rules on every stored recording. First: ../workout-phone/tests/export.py
import fs from "node:fs"; import { MotionJudge } from "../docs/motion.js";
const R = new URL("../../workout-phone/tests/rec/", import.meta.url).pathname; let clips = 0, reps = 0, bad = [];
for (const line of fs.readFileSync(R + "pc.txt", "utf8").trim().split("\n")) {
  const [n, all] = line.split("|"), events = all.split(",").filter(e => /Squat|Kick/.test(e)).join(), b = fs.readFileSync(R + n + ".bin"), N = b.readInt32BE(0), j = new MotionJudge(), ev = []; let o = 4;
  const f4 = () => { const v = b.readFloatBE(o); o += 4; return v; }, rows = k => Array.from({ length: 33 }, () => Array.from({ length: k }, f4));
  for (let i = 0; i < N; i++) { const t = b.readDoubleBE(o); o += 8; const p = rows(4), w = rows(3), c = j.events.length; j.update(t, p, w); for (const e of j.events.slice(c)) if (/Squat|Kick/.test(e[1])) ev.push(i + " " + e[1]); }
  clips++; reps += ev.length; if (ev.join() !== events) bad.push(n);
}
console.log(`${clips} recordings, ${reps} reps, different from the PC: ${bad.length}`, bad.join(" "));
