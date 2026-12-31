import {frames} from "./read.mjs"; import {features} from "../docs/motion.js";
const [n,a,b,mode,step]=process.argv.slice(2); let i=0;
for (const [t,p,w] of frames("pose/bin/"+n+".bin")) { if(t<+a||t>+b||!p) continue; if(i++%(+step||2)) continue; const f=features(w,p); const R=x=>x.toFixed(2).padStart(6);
 const L=(i,j)=>Math.hypot(w[i][0]-w[j][0],w[i][1]-w[j][1],w[i][2]-w[j][2]);
 if(mode==="roll"){ const s=[0,1,2].map(k=>(w[11][k]+w[12][k]-w[23][k]-w[24][k])/2), r=[0,1,2].map(k=>w[12][k]-w[11][k]), n=[s[1]*r[2]-s[2]*r[1],s[2]*r[0]-s[0]*r[2],s[0]*r[1]-s[1]*r[0]], N=Math.hypot(...n);
  console.log(R(t),"tilt",f.tilt.toFixed(0).padStart(4),"chestUp",R(-n[1]/N),"feetAboveHip",R(-(w[27][1]+w[28][1]-w[23][1]-w[24][1])/2/f_len(w)),"feetAboveSh",R(-(w[27][1]+w[28][1]-w[11][1]-w[12][1])/2/f_len(w)),"hipH",R(f.hip_height),"knee",f.knee.toFixed(0),"seeL",R(f.see_legs),"B",R(f.see_body)); }
 else { const o=[R(t)]; const sx=[w[12][0]-w[11][0],w[12][2]-w[11][2]], sl=Math.hypot(...sx); 
  for(const k of [0,1]){ const S=11+k,E=13+k,H=15+k,arm=L(S,E)+L(E,H); const ang=(()=>{const u=[0,1,2].map(q=>w[S][q]-w[E][q]),v=[0,1,2].map(q=>w[H][q]-w[E][q]);return Math.acos((u[0]*v[0]+u[1]*v[1]+u[2]*v[2])/Math.hypot(...u)/Math.hypot(...v))*57.3})();
   o.push(k?" | R":" L","elb",ang.toFixed(0).padStart(4),"elbDrop",R((w[E][1]-w[S][1])/L(S,E)),"wrDrop",R((w[H][1]-w[S][1])/arm),"fore",R((w[H][1]-w[E][1])/L(E,H)),"across",R((k?-1:1)*((w[H][0]-w[S][0])*sx[0]+(w[H][2]-w[S][2])*sx[1])/sl/arm),"out",R(Math.hypot(w[H][0]-w[S][0],w[H][2]-w[S][2])/arm),"see",R(p[H][3])); }
  console.log(o.join(" ")); } }
function f_len(w){return Math.hypot(w[23][0]-w[25][0],w[23][1]-w[25][1],w[23][2]-w[25][2])+Math.hypot(w[25][0]-w[27][0],w[25][1]-w[27][1],w[25][2]-w[27][2]);}
