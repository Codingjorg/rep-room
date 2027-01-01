// The movement rules: judges squats, kicks, punches, hooks, uppercuts and backwards rolls from how the joints MOVE over time.
// Squat and Kick are the same rules as motion.py of the PC version; tests/check.mjs compares them on stored recordings.
export const EXERCISES = ["Squat", "Kick", "Punch", "Hook", "Uppercut", "Backwards roll", "LFSLLH", "RFSLLH"];      // the last two: left / right foot single leg lateral hop
const [SQUAT, KICK, PUNCH, HOOK, UPPERCUT, ROLL, HOP_LEFT, HOP_RIGHT] = EXERCISES;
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
  const across = [0, 1, 2].map(k => w[12][k] - w[11][k]);
  SIDES.forEach((s, i) => {
    const o = 1 - i;
    f["kick_up_" + s] = down(27+i, 27+o) / size; f["kick_long_" + s] = length(27+i, 23+i) / legs[i]; f["kick_stand_" + s] = down(23+o, 27+o) / size;
    f["hop_x_" + s] = p[27+i][0]; f["hop_y_" + s] = p[27+i][1]; f["hop_see_" + s] = vis(27+i);
    f["kick_thigh_" + s] = down(23+i, 25+i) / size; f["kick_see_" + s] = min(...leg);
    f["punch_long_" + s] = length(15+i, 11+i) / arms[i]; f["punch_drop_" + s] = down(11+i, 15+i) / arms[i]; f["punch_see_" + s] = arm[i];
    f["punch_x_" + s] = (w[15+i][0] - w[11+i][0]) / arms[i]; f["punch_z_" + s] = (w[15+i][2] - w[11+i][2]) / arms[i];      // where the hand is, seen from the shoulder
    f["punch_elbow_" + s] = elbow[i]; f["punch_raise_" + s] = down(11+i, 13+i) / (length(11+i, 13+i) + 1e-6); f["punch_fore_" + s] = down(13+i, 15+i) / (length(13+i, 15+i) + 1e-6);
  });
  const chest = [0, 1, 2].map(k => spine[(k+1)%3] * across[(k+2)%3] - spine[(k+2)%3] * across[(k+1)%3]);
  return Object.assign(f, {
    hop_seat: (p[23][1] + p[24][1]) / 2, hop_leg: metre * size, hop_front: abs(across[0]) / (hypot(...across) + 1e-9),      // places in picture heights; 1 = the body faces the camera or turns its back
    roll_chest: -chest[1] / (hypot(...chest) + 1e-9), roll_feet: (down(27, 11) + down(28, 12)) / 2 / size,       // 1 = chest to the ceiling, -1 = to the floor; feet above the shoulders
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
      if (this.phase === "down") this.pending = true;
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

// Upright body: one arm strikes. One strike gives one count, as a straight punch, a hook (elbow up, the hand swings inwards)
// or an uppercut (the hand dips and drives up with a bent arm).
class Strikes extends Cycle {
  constructor() { super(PUNCH, "punch_long_left"); this.hook = new Tally(HOOK); this.upper = new Tally(UPPERCUT); }
  reset() { super.reset(); this.arm = Object.fromEntries(SIDES.map(s => [s, { path: [], hit: null, far: 0, other: 0, last: NEVER, rise: null, sweep: 0, open: true }])); this.lowAt = NEVER; this.feet = []; this.hook?.reset(); this.upper?.reset(); }
  score(c, a, t) { c.reps++; c.half = c.rep = c.moved = t; a.hit = a.rise = null; a.last = t; a.path = []; a.sweep = 0; a.open = false; return c.name; }
  // Hook or straight? In a hook the elbow comes up while the arm is still bent, and the hand swings inwards.
  // Fitted on 5 clips of hooks and 4 of straight punches; about 8 of 10 strikes right on clips it was not fitted on.
  curved(a, t) {
    const w = a.path.filter(q => q.t >= t - .6); let s = 0, sweep = a.sweep; for (let i = w.length - 1; i > 0; i--) { s += w[i].turn; sweep = max(sweep, s); }
    return min(...w.map(q => q.raise + max(0, q.elbow - 110) / 40)) < .335 * min(sweep, 120) / 50 - .015;
  }
  step(t, f, kicked) {
    const done = [];
    this.feet.push([t, f.kick_up_left]); while (t - this.feet[0][0] > .7) this.feet.shift();
    const lifts = this.feet.map(a => a[1]), planted = max(...lifts) - min(...lifts) < .25 && t - kicked > .8;
    if (f.see_legs > VISIBLE && f.hip_height < .77) this.lowAt = t;
    const legs = f.see_legs > VISIBLE, standing = !legs ? f.tilt < 32 : t - this.lowAt > 2 && planted && f.hip_height > .78 && f.knee > 125;
    const boxing = !legs ? f.tilt < 32 : planted && f.hip_height > .62 && f.tilt < 50;                    // hooks and uppercuts may dip in the knees
    for (const [s, o, inward] of [["left", "right", 1], ["right", "left", -1]]) {
      const a = this.arm[s], long = f["punch_long_" + s], other = f["punch_long_" + o], drop = f["punch_drop_" + s], elbow = f["punch_elbow_" + s];
      if (f["punch_see_" + s] < .4 || f.see_body < VISIBLE || f.tilt > 60) { a.path = []; a.hit = a.rise = null; continue; }
      const now = { t, long, drop, other: f["punch_drop_" + o], x: f["punch_x_" + s], z: f["punch_z_" + s], raise: f["punch_raise_" + s], elbow }, before = a.path.at(-1);
      let turn = 0; if (before && hypot(now.x, now.z) > .35 && hypot(before.x, before.z) > .35) { turn = Math.atan2(now.x, now.z) - Math.atan2(before.x, before.z); turn = inward * Math.atan2(Math.sin(turn), Math.cos(turn)) * DEG; }
      now.turn = turn; a.path.push(now); while (t - a.path[0].t > .72) a.path.shift();
      if (now.raise > .5) a.open = true;                                                                  // the elbow was down again since the last hook
      const P = a.path; let sweep = 0, best = 0, from = P.length - 1;                                     // the largest inward swing that ends now
      for (let i = P.length - 1; i > 0; i--) { sweep += P[i].turn; if (sweep > best) { best = sweep; from = i - 1; } }
      const began = P[from], went = hypot(now.x - began.x, now.z - began.z, now.drop - began.drop), ready = t - a.last > .3;
      const swung = best > HOOKS.SWEEP && went > HOOKS.WENT && now.raise < HOOKS.RAISE && elbow > 70 && elbow < 150 && abs(drop) < .42 && abs(f["punch_fore_" + s]) < HOOKS.FORE;
      if (a.hit === null) {
        // uppercut: from the lowest point of the last half second up to the shoulder or higher, only this arm
        if (a.rise === null && ready && boxing) {
          let low = P[0]; for (const q of P) if (t - q.t <= UPPER.TIME && (t - low.t > UPPER.TIME || q.drop >= low.drop)) low = q;
          const up = low.drop - drop, also = low.other - now.other;
          if (up > UPPER.UP && low.drop > UPPER.LOW && drop < UPPER.TOP && also < UPPER.ALSO * up && f["punch_fore_" + s] < UPPER.FORE && (elbow < UPPER.ELBOW || drop < -.5) && now.raise < UPPER.RAISE && low.elbow < 158) { a.rise = t; this.upper.half = this.upper.moved = t; }
        }
        if (a.rise !== null && !boxing) a.rise = null;
        if (a.rise !== null && t - a.rise > .35) { done.push(this.score(this.upper, a, t)); continue; }
        const reached = long > .845 && long - min(...P.map(q => q.long)) > .112 && abs(drop) < .42 && other < long - .03 && t - a.last > .15;
        if (reached || swung && boxing && ready && a.open) { Object.assign(a, { hit: t, far: long, other: 0, pair: f["punch_raise_" + o], sweep: best, reached }); this.half = this.moved = t; }
      } else {
        a.far = max(a.far, long); a.other = max(a.other, other); a.pair = min(a.pair, f["punch_raise_" + o]); a.sweep = max(a.sweep, best); a.reached ||= long > .845 && other < long - .03;
        if (t - a.hit > 1.8) { a.hit = a.rise = null; a.path = []; }
        else if (long < a.far - .08 || !a.reached && t - a.hit > .25) {                                    // the strike is over: judge it once
          const hook = this.curved(a, t);
          if (hook ? boxing && a.open && a.pair > .2 : a.reached && standing && a.other < min(.89, a.far - .02) && abs(drop) < .42) done.push(this.score(hook ? this.hook : this, a, t));
          else { a.hit = a.rise = null; a.last = t; a.path = []; a.sweep = 0; }
        }
      }
    }
    return done;
  }
}
// UP = how far the hand must rise, LOW = how far below the shoulder it must start (arm lengths). Both a third of the first version: three times as sensitive.
const HOOKS = { SWEEP: 40, WENT: .45, RAISE: .4, FORE: .7 }, UPPER = { TIME: .45, UP: .15, LOW: .1, TOP: .2, ALSO: .6, FORE: -.4, ELBOW: 125, RAISE: .85 };
class Tally extends Cycle { constructor(name) { super(name, "punch_long_left"); } }

// Down on the back with the feet over the head, hips over the shoulders, chest to the floor, up again. A forward roll has the opposite order.
class Roll extends Cycle {
  constructor() { super(ROLL, "tilt"); this.clear(); }
  clear() { this.back = this.over = this.front = NEVER; }
  reset() { super.reset(); }                                                                              // the tracker often loses a rolling body for a moment: keep the stage
  going(t) { return t - max(this.back, this.over) < 2; }
  step(t, f) {
    const chest = f.roll_chest, feet = f.roll_feet;
    if (chest > .6 && feet > .15 && f.tilt > 50) { if (this.front > this.back) this.clear(); if (t - this.back > 1) this.first = t; this.back = t; this.half = this.moved = t; }
    if (t - this.back < 3 && f.tilt > 115 && chest < .5) this.over = t;
    if (this.over >= this.back && t - this.over < 1.5 && chest < -.35 && feet < .3) { this.front = t; this.half = this.moved = t; }
    if (this.front > this.over - .5 && t - this.front < 3 && this.over > this.back && t - this.back < 6 && f.tilt < 75 && feet < -.4) { this.clear(); this.reps++; this.half = this.rep = this.moved = t; return true; }
    return false;
  }
}

// Hopping sideways on one foot: that foot jumps to a new place and lands while the other foot stays up the whole time.
// Skater jumps change foot, two-footed hops have no foot up and hopping on the spot goes nowhere, so none of them count.
class Hops {
  constructor() { this.left = new Tally(HOP_LEFT); this.right = new Tally(HOP_RIGHT); this.reset(); }
  reset() { this.left?.reset(); this.right?.reset(); this.foot = null; this.path = []; this.leg = 0; this.since = this.from = 0; this.loose = null; this.first = NEVER; this.open = false; }
  step(t, f) {
    this.leg = this.leg ? this.leg + .05 * (f.hop_leg - this.leg) : f.hop_leg;
    const up = (f.hop_y_left - f.hop_y_right) / this.leg, seen = min(f.hop_see_left, f.hop_see_right) > .4 && f.see_body > VISIBLE && f.tilt < 50 && f.hip_height > .55 && f.hop_front > HOP.FRONT;
    const foot = !seen || abs(up) < HOP.LIFT ? null : up > 0 ? "left" : "right";                           // the lower foot carries the body
    if (foot !== this.foot) {
      if (foot === null && seen && t - (this.loose ??= t) < .12) return null;                               // a moment of jitter
      this.foot = foot; this.path = []; this.since = this.from = t; this.first = NEVER; this.open = false;
    }
    this.loose = null; if (!foot) return null;
    const c = this[foot], all = this.path, now = { t, x: f["hop_x_" + foot] / this.leg, y: f["hop_y_" + foot] / this.leg, seat: f.hop_seat / this.leg };
    all.push(now); while (t - all[0].t > HOP.TIME + .1) all.shift(); const P = all.filter(q => q.t >= this.from && t - q.t <= HOP.TIME);      // since the last landing
    let a = now, b = now, low = now, far = 0;                                                               // the widest jump in the path: from a to b
    for (const s of [1, -1]) { let m = P[0]; for (const q of P) { if (s * q.x < s * m.x) m = q; if (s * (q.x - m.x) > far) { far = s * (q.x - m.x); a = m; b = q; } } }
    const before = all.filter(q => q.t <= a.t && a.t - q.t < .13), still = before.length > 1 && a.t - before[0].t >= HOP.STILL && before.every(q => abs(q.x - a.x) < HOP.STEADY);      // it stood here before it jumped
    if (far < HOP.FAR || !still || b.t - a.t > HOP.QUICK + far / 4) return null;                          // slower than this is a shuffle, not a jump
    const landed = abs(now.x - b.x) > .04 || P.filter(q => t - q.t < .09).every(q => abs(q.x - now.x) < .035) && t - a.t > .15;
    const rise = max(...P.filter(q => q.t >= a.t - .15).map(q => q.seat)) - min(...P.filter(q => q.t >= a.t).map(q => q.seat));
    c.moved = t; if (c.half < a.t) c.half = t;
    if (!landed || rise < HOP.RISE || t - this.since < HOP.HOLD) return null;
    this.from = b.t; c.half = t;
    if (!this.open && t - this.first > HOP.NEXT) { this.first = t; return null; }                          // one hop alone may be a stumble: it counts together with the next one
    c.reps += this.open ? 1 : 2; const both = !this.open; this.open = true; c.rep = t; return both ? [c.name, c.name] : [c.name];
  }
}
const HOP = { LIFT: .12, FAR: .14, TIME: .7, RISE: .04, HOLD: .25, FRONT: .5, QUICK: .42, STILL: .04, STEADY: .08, NEXT: 2.5 };

// Feed it one body per picture; it tells what is being done right now and counts the reps.
export class MotionJudge {
  squat = new Squat(); kick = new Kick(); strikes = new Strikes(); roll = new Roll(); hops = new Hops();
  cycles = [this.squat, this.kick, this.strikes, this.strikes.hook, this.strikes.upper, this.roll, this.hops.left, this.hops.right]; f = null; last = null; now = null; maybe = null; moving = false; events = [];
  get reps() { return this.cycles.map(c => c.reps); }
  update(t, p, w) {
    if (!w || !Number.isFinite(w[0][0])) {
      if (this.last !== null && t - this.last > LOST_RESET && this.f) { this.f = this.now = this.maybe = null; this.moving = false; this.cycles.forEach(c => c.reset()); this.hops.reset(); }
      return this.now;
    }
    const dt = this.last === null ? 1 : max(1e-3, t - this.last), fresh = features(w, p), old = this.f; this.last = t;
    if (old) for (const n in fresh) fresh[n] = old[n] + dt / ((/^(kick|punch|roll|hop_)/.test(n) ? SMOOTH_FAST : SMOOTH) + dt) * (fresh[n] - old[n]);
    this.f = fresh;
    const seen = name => this.events.push([t, name]);
    if (this.squat.step(t, fresh)) seen(SQUAT);
    if (this.roll.step(t, fresh)) seen(ROLL);
    if (!this.roll.going(t)) { if (this.kick.step(t, fresh)) seen(KICK); this.strikes.step(t, fresh, this.kick.half).forEach(seen); const hop = this.hops.step(t, fresh); hop?.forEach(seen); }
    const newest = some => some.length ? some.reduce((a, b) => b.half > a.half ? b : a).name : null;
    this.now = newest(this.cycles.filter(c => c.sure(t)));
    this.maybe = this.now ?? newest(this.cycles.filter(c => c.active(t)));
    this.moving = this.cycles.some(c => t - c.moved < .3);
    return this.now;
  }
}
