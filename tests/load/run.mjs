import {performance} from 'node:perf_hooks';
import {writeFile,mkdir} from 'node:fs/promises';
import {cpus,totalmem,platform} from 'node:os';
import {setTimeout as delay} from 'node:timers/promises';
const base=process.env.LOAD_API||'http://localhost:3002/v1';
const rate=Number(process.env.RATE||116), seconds=Number(process.env.SECONDS||60);
if((await (await fetch(base+'/health')).json()).provider!=='simulator')throw Error('Benchmark requires simulator mode');
const tokens=await Promise.all(Array.from({length:64},async()=>{const r=await fetch(base+'/sessions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({merchant:'frequency'})});return (await r.json()).token;}));
const durations=[],first=[],cartTimes=[],errors=[];
let active=0,peak=0,missed=0,cartFailures=0,launchLag=0;
async function turn(i){
 const start=performance.now();active++;peak=Math.max(peak,active);
 try{
 const headers={'Content-Type':'application/json',Authorization:'Bearer '+tokens[i%64]};
 const r=await fetch(base+'/messages',{method:'POST',headers,body:JSON.stringify({clientMessageId:crypto.randomUUID(),text:i%10===0?'benchmark cart':'headphones'}),signal:AbortSignal.timeout(45000)});
 if(!r.ok)throw Error('HTTP '+r.status);
 let buffer='',done=false,firstSeen=false;
 for await(const chunk of r.body){buffer+=Buffer.from(chunk).toString();let line;
 while((line=buffer.indexOf('\n'))>=0){const event=JSON.parse(buffer.slice(0,line));buffer=buffer.slice(line+1);
 if(!firstSeen){first.push(performance.now()-start);firstSeen=true;}
 if(event.type==='done'&&event.reply.mode==='simulator')done=true;}}
 if(!done)throw Error('Missing completion');durations.push(performance.now()-start);
 if(i%20===0){const time=performance.now();const r=await fetch(base+'/cart',{headers});await r.text();if(r.ok)cartTimes.push(performance.now()-time);else cartFailures++;}
 }catch(e){errors.push(String(e));}finally{active--;}
}
const start=performance.now(),jobs=new Set();
for(let i=0;i<rate*seconds;i++){
 const target=start+i*1000/rate;await delay(Math.max(0,target-performance.now()));
 const lag=performance.now()-target;launchLag=Math.max(launchLag,lag);
 if(lag>1000){missed++;continue;}
 const job=turn(i).finally(()=>jobs.delete(job));jobs.add(job);
}
await Promise.all(jobs);
const p95=a=>Math.round(a.sort((a,b)=>a-b)[Math.floor(a.length*.95)]||0);
const report={date:new Date().toISOString(),mode:'simulator',rate,seconds,offered:rate*seconds,completed:durations.length,errors:errors.length,dropped:missed,peakActive:peak,p95TurnMs:p95(durations),p95FirstEventMs:p95(first),p95CartReadMs:p95(cartTimes),cartFailures,maxLaunchLagMs:Math.round(launchLag),elapsedSeconds:(performance.now()-start)/1000,host:{cpu:cpus()[0].model,logicalCPUs:cpus().length,memoryGiB:Math.round(totalmem()/2**30),platform:platform()},sampleErrors:errors.slice(0,3)};
await mkdir('tests/load/results',{recursive:true});await writeFile('tests/load/results/'+(process.env.RUN_NAME||'local')+'.json',JSON.stringify(report,null,2)+'\n');console.log(report);
if(missed||errors.length||cartFailures)process.exitCode=1;
