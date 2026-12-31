// The movement rules: judges squats, push-ups, sit-ups, kicks and punches from how the joints MOVE over time.
// Same rules as motion.py of the PC version; tests/check.mjs compares the two on stored recordings.
export const EXERCISES = ["Squat", "Push-up", "Sit-up", "Kick", "Punch"];
const [SQUAT, PUSHUP, SITUP, KICK, PUNCH] = EXERCISES;
const VISIBLE = .5, SMOOTH = .09, SMOOTH_FAST = .03, STILL_AFTER = 1.6, MOVE_DEG = 9, MOVE_WINDOW = .7, MAX_REP = 12, MIN_REP = .35, PLANTED = .45, LOST_RESET = .7, NEVER = -1e9;
const SIDES = ["left", "right"], { min, max, abs, hypot, sqrt } = Math, DEG = 180 / Math.PI;
const LIMBS = [[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,25],[25,27],[24,26],[26,28]];

function angle(a, b, c) {
  const u = [a[0]-b[0], a[1]-b[1], a[2]-b[2]], v = [c[0]-b[0], c[1]-b[1], c[2]-b[2]], dot = (p, q) => p[0]*q[0] + p[1]*q[1] + p[2]*q[2];
  return Math.acos(max(-1, min(1, dot(u, v) / (sqrt(dot(u, u) * dot(v, v)) + 1e-9)))) * DEG;
}
const both = ([l, r], [wl, wr]) => { wl = wl ** 3 + 1e-6; wr = wr ** 3 + 1e-6; return (l * wl + r * wr) / (wl + wr); };   // the better visible side weighs more

// w = 33 x [x, y, z] in metres, p = 33 x [x, y, z, visibility] with x and y in picture heights
export function features(w, p) {
  const vis = i => p[i][3], two = [0, 1];
  const flat = q => LIMBS.reduce((s, [a, b]) => s + (q[a][0]-q[b][0]) ** 2 + (q[a][1]-q[b][1]) ** 2, 0);
  const metre = sqrt(flat(p) / (flat(w) + 1e-9)) + 1e-9, place = (a, b) => [(p[a][0]+p[b][0]) / 2 / metre, (p[a][1]+p[b][1]) / 2 / metre];
  const length = (a, b) => hypot(w[a][0]-w[b][0], w[a][1]-w[b][1], w[a][2]-w[b][2]), down = (a, b) => w[b][1] - w[a][1];
  const hands = place(15, 16), feet = place(27, 28), seat = place(23, 24);
  const arm = two.map(i => min(vis(11+i), vis(13+i), vis(15+i))), leg = two.map(i => min(vis(23+i), vis(25+i), vis(27+i)));
  const knee = two.map(i => angle(w[23+i], w[25+i], w[27+i])), hip = two.map(i => angle(w[11+i], w[23+i], w[25+i])), elbow = two.map(i => angle(w[11+i], w[13+i], w[15+i]));
  const legs = two.map(i => length(23+i, 25+i) + length(25+i, 27+i) + 1e-6), arms = two.map(i => length(11+i, 13+i) + length(13+i, 15+i) + 1e-6);
  const f = {}, size = (legs[0] + legs[1]) / 2, spine = [0, 1, 2].map(k => (w[11][k] + w[12][k] - w[23][k] - w[24][k]) / 2);
  SIDES.forEach((s, i) => {
    const o = 1 - i;
    f["kick_up_" + s] = down(27+i, 27+o) / size; f["kick_long_" + s] = length(27+i, 23+i) / legs[i]; f["kick_stand_" + s] = down(23+o, 27+o) / size;
    f["kick_thigh_" + s] = down(23+i, 25+i) / size; f["kick_see_" + s] = min(...leg);
    f["punch_long_" + s] = length(15+i, 11+i) / arms[i]; f["punch_drop_" + s] = down(11+i, 15+i) / arms[i]; f["punch_see_" + s] = arm[i];
  });
  return Object.assign(f, {
    knee: both(knee, leg), hip: both(hip, leg), elbow: both(elbow, arm), tilt: Math.atan2(hypot(spine[0], spine[2]), -spine[1]) * DEG,
    hip_height: both(two.map(i => down(23+i, 27+i) / legs[i]), leg), knee_below: both(two.map(i => down(23+i, 25+i) / legs[i]), leg), press: both(two.map(i => down(11+i, 15+i) / arms[i]), arm),
    legs_differ: min(...leg) > VISIBLE ? max(abs(knee[0]-knee[1]), abs(hip[0]-hip[1])) : 0,
    hands_x: hands[0], hands_y: hands[1], feet_x: feet[0], feet_y: feet[1], seat_x: seat[0], seat_y: seat[1],
    see_arms: max(...arm), see_legs: max(...leg), see_body: min(max(vis(11), vis(12)), max(vis(23), vis(24))),
  });
}

// Follows one exercise between "up" and "down" and counts the full movements.
class Cycle {
  place = PLANTED; reps = 0;
  constructor(name, drive) { this.name = name; this.drive = drive; this.reset(); }
  reset() { Object.assign(this, { phase: null, left: 0, top: null, low: null, trace: [], moved: NEVER, half: NEVER, rep: NEVER, start: null, pending: false, outside: null, sank: 0 }); }
  step(t, f) {
    this.trace.push([t, f[this.drive]]);
    while (t - this.trace[0][0] > MOVE_WINDOW) this.trace.shift();
    const angles = this.trace.map(a => a[1]);
    if (max(...angles) - min(...angles) >= MOVE_DEG) this.moved = t;
    if (!this.allowed(f)) {
      this.outside ??= t;
      if (t - this.outside > .5) { const { trace, moved } = this; this.reset(); Object.assign(this, { trace, moved, outside: t - 1 }); }
      return false;
    }
    this.outside = null;
    const up = this.isUp(f), down = this.isDown(f); let done = false;
    if (up) {
      if (this.phase === "down") this.pending = this.name !== SITUP || t - this.sank >= .25;
      if (this.pending && this.shift(f) <= this.place && this.goodRep(t, f)) { done = true; this.pending = false; this.half = this.rep = t; this.reps++; }
      if (this.phase !== "up") { this.phase = "up"; this.top = { ...f }; } else if (this.higher(f, this.top)) this.top = { ...f };
      this.left = t;
    } else if (down) {
      if (this.phase !== "down") {
        this.start = this.phase === "up" ? this.left : null;
        if (this.phase === "up") this.half = t;
        this.phase = "down"; this.low = { ...f }; this.pending = false; this.sank = t;
      } else if (this.lower(f, this.low)) this.low = { ...f };
      this.left = t;
    } else if (this.phase !== null) this.left = max(this.left, t - 3);
    return done;
  }
  higher(f, top) { return f[this.drive] > top[this.drive]; }
  shift(f) { const x = this.planted + "_x", y = this.planted + "_y"; return hypot(f[x] - this.low[x], f[y] - this.low[y]); }
  active(t) { return t - this.moved <= STILL_AFTER && t - this.half <= MAX_REP / 2; }
  sure(t) { return this.active(t) && t - this.rep <= MAX_REP; }
  timed(t) { return this.start !== null && MIN_REP <= t - this.start && t - this.start <= MAX_REP && this.top; }
}

class Squat extends Cycle {
  planted = "feet";
  constructor() { super(SQUAT, "knee"); }
  allowed(f) { return f.see_legs > VISIBLE && f.see_body > VISIBLE && f.tilt < 74 && f.hip_height > .12; }
  isUp(f) { return f.knee > 134 && f.hip > 130 && f.hip_height > .8; }
  isDown(f) { return f.knee < 124 && f.hip < 122 && f.hip_height < .86 && f.legs_differ < 45; }
  lower(f, low) { return f.hip_height < low.hip_height; }
  goodRep(t) { return this.timed(t) && this.top.hip_height - this.low.hip_height > .13; }
}

class Pushup extends Cycle {
  planted = "hands";
  constructor() { super(PUSHUP, "elbow"); }
  allowed(f) { return f.see_arms > VISIBLE && f.see_body > VISIBLE && 55 < f.tilt && f.tilt < 150 && f.press > .05; }
  isUp(f) { return f.elbow > 127 && f.press > .5; }
  isDown(f) { return f.elbow < 113; }
  lower(f, low) { return f.press < low.press; }
  goodRep(t, f) { return this.timed(t) && this.top.press - this.low.press > .15 && abs(f.tilt - this.low.tilt) < 35; }
}

class Situp extends Cycle {
  planted = "seat"; place = .63;
  constructor() { super(SITUP, "tilt"); }
  allowed(f) { return f.see_legs > VISIBLE && f.see_body > VISIBLE && f.hip_height < .5 && f.knee_below < .17 && f.tilt < 125; }
  isUp(f) { return this.phase === "down" ? f.tilt < 57 && this.low.tilt - f.tilt > 13 : f.tilt < 50 || (this.phase === "up" && f.tilt - this.top.tilt <= 13); }
  isDown(f) { return f.tilt >= 50; }
  lower(f, low) { return f.tilt > low.tilt; }
  higher(f, top) { return f.tilt < top.tilt; }
  goodRep(t, f) { return this.low.hip - f.hip > 15 && abs(this.low.hip_height - f.hip_height) < .35; }
}

// Standing on one leg: the other foot shoots up, the leg stretches out and the foot comes down again.
class Kick extends Cycle {
  constructor() { super(KICK, "kick_up_left"); }
  reset() { super.reset(); this.leg = { left: { ground: null, hit: false }, right: { ground: null, hit: false } }; }
  step(t, f) {
    let done = false;
    for (const s of SIDES) {
      const leg = this.leg[s], up = f["kick_up_" + s], seen = f["kick_see_" + s] > .4 && f.see_body > VISIBLE;
      if (up < .25) {
        if (leg.hit && leg.ground !== null && t - leg.ground <= 2.5 * 1.9 && t - this.rep > .3) { this.reps++; done = true; this.half = this.rep = this.moved = t; }
        leg.hit = false;
        if (f.tilt < 50 && f.hip_height > .68) leg.ground = t; else if (f.tilt > 75) leg.ground = null;
      } else if (seen && leg.ground !== null && t - leg.ground <= 1.9 && up > .4 && f["kick_long_" + s] > (up > .6 ? .76 : up > .5 ? .8 : .93)
                 && f["kick_stand_" + s] > .65 && f["kick_thigh_" + s] < .3 && (leg.hit || t - this.rep > .3)) {
        if (!leg.hit) this.half = this.moved = t;
        leg.hit = true;
      }
    }
    return done;
  }
}

// Upright body, feet on the floor: one arm shoots out at about shoulder height and comes back, not both together.
class Punch extends Cycle {
  constructor() { super(PUNCH, "punch_long_left"); }
  reset() { super.reset(); this.arm = Object.fromEntries(SIDES.map(s => [s, { path: [], hit: null, far: 0, other: 0, last: NEVER }])); this.lowAt = NEVER; this.feet = []; }
  step(t, f) {
    let done = false;
    this.feet.push([t, f.kick_up_left]); while (t - this.feet[0][0] > .7) this.feet.shift();
    const lifts = this.feet.map(a => a[1]);
    if (f.see_legs > VISIBLE && f.hip_height < .77) this.lowAt = t;
    const standing = f.see_legs < VISIBLE ? f.tilt < 32 : t - this.lowAt > 2 && max(...lifts) - min(...lifts) < .25 && f.hip_height > .78 && f.knee > 125;
    for (const [s, o] of [["left", "right"], ["right", "left"]]) {
      const a = this.arm[s], long = f["punch_long_" + s], other = f["punch_long_" + o], drop = abs(f["punch_drop_" + s]);
      if (f["punch_see_" + s] < .4 || f.see_body < VISIBLE || f.tilt > 60) { a.path = []; a.hit = null; continue; }
      a.path.push([t, long]); while (t - a.path[0][0] > .72) a.path.shift();
      if (a.hit === null) {
        if (long > .845 && long - min(...a.path.map(q => q[1])) > .112 && drop < .42 && other < long - .03 && t - a.last > .15) { a.hit = t; a.far = long; a.other = 0; this.half = this.moved = t; }
      } else {
        a.far = max(a.far, long); a.other = max(a.other, other);
        if (t - a.hit > 1.8) { a.hit = null; a.path = []; }
        else if (long < a.far - .08) {
          if (standing && a.other < min(.89, a.far - .02) && drop < .42) { this.reps++; done = true; this.half = this.rep = this.moved = t; }
          a.hit = null; a.last = t; a.path = [];
        }
      }
    }
    return done;
  }
}

// Feed it one body per picture; it tells what is being done right now and counts the reps.
export class MotionJudge {
  cycles = [new Squat(), new Pushup(), new Situp(), new Kick(), new Punch()]; f = null; last = null; now = null; maybe = null; moving = false; events = [];
  get reps() { return this.cycles.map(c => c.reps); }
  update(t, p, w) {
    if (!w || !Number.isFinite(w[0][0])) {
      if (this.last !== null && t - this.last > LOST_RESET && this.f) { this.f = this.now = this.maybe = null; this.moving = false; this.cycles.forEach(c => c.reset()); }
      return this.now;
    }
    const dt = this.last === null ? 1 : max(1e-3, t - this.last), fresh = features(w, p), old = this.f; this.last = t;
    if (old) for (const n in fresh) fresh[n] = old[n] + dt / ((/^(kick|punch)/.test(n) ? SMOOTH_FAST : SMOOTH) + dt) * (fresh[n] - old[n]);
    this.f = fresh;
    for (const c of this.cycles) if (c.step(t, fresh)) this.events.push([t, c.name]);
    const newest = some => some.length ? some.reduce((a, b) => b.half > a.half ? b : a).name : null;
    this.now = newest(this.cycles.filter(c => c.sure(t)));
    this.maybe = this.now ?? newest(this.cycles.filter(c => c.active(t)));
    this.moving = this.cycles.some(c => t - c.moved < .3);
    return this.now;
  }
}
