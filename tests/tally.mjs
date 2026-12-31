import {frames} from "./read.mjs"; import {MotionJudge,EXERCISES} from "../docs/motion.js"; import fs from "node:fs";
const D=process.argv[2], re=new RegExp(process.argv[3]??"."), times=process.argv[4]; const sum={};
for(const f of fs.readdirSync(D).filter(f=>f.endsWith(".bin")&&re.test(f)).sort()){ const j=new MotionJudge(); for(const [t,p,w] of frames(D+"/"+f)) j.update(t,p,w);
 const c=j.reps; console.log(f.slice(0,-4).padEnd(18),EXERCISES.map((n,i)=>c[i]?n[0]+n.slice(1,4)+" "+c[i]:"").filter(Boolean).join("  "),times?" @ "+j.events.filter(e=>!times||e[1].startsWith(times)).map(e=>e[0].toFixed(1)).join(" "):""); }
