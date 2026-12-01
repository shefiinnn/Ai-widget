import {db} from '../../../packages/db';
import {sql} from 'drizzle-orm';
import {definitions} from './tools';
export type ToolRequest={id:string;type:'function';function:{name:string;arguments:string}};
export type ModelMessage={role:'system'|'user'|'assistant'|'tool';content:string|null;tool_calls?:ToolRequest[];tool_call_id?:string};
export interface ShoppingModel {complete(messages:ModelMessage[],withTools:boolean):Promise<ModelMessage>}
const model='qwen/qwen3.8-27b';
export const providerMode=process.env.AI_PROVIDER||'groq';
if(!['groq','simulator','catalogue'].includes(providerMode))throw Error('Unsupported AI_PROVIDER');
if(process.env.GROQ_MODEL&&process.env.GROQ_MODEL!==model)throw Error('Model is outside the verified free-model allowlist');
let resumeAt=0;
async function reserve(tokens:number){
 const now=Date.now();
 if(now<resumeAt)throw Error('Provider cooling down');
 await db.transaction(async tx=>{
 for(const [period,ms,requests,limit] of [['day',86400000,1000,200000],['minute',60000,30,8000]] as const){
 const key=period+Math.floor(now/ms);
 if(tokens>limit)throw Error('Prompt exceeds budget');
 const result=await tx.execute(sql`insert into quotas(bucket,calls,tokens) values(${key},1,${tokens}) on conflict(bucket) do update set calls=quotas.calls+1,tokens=quotas.tokens+excluded.tokens where quotas.calls<${requests} and quotas.tokens+excluded.tokens<=${limit} returning calls`);
 if(!result.rowCount)throw Error('Local free-tier budget exhausted');
 }
 });
}
export const groq:ShoppingModel={async complete(messages,withTools){
 if(!process.env.GROQ_API_KEY)throw Error('Groq key missing');
 const body={model,messages,max_completion_tokens:400,...withTools&&{tools:definitions,parallel_tool_calls:false}};
 await reserve(Buffer.byteLength(JSON.stringify(body))+400);
 const response=await fetch('https://api.groq.com/openai/v1/chat/completions',{method:'POST',headers:{Authorization:'Bearer '+process.env.GROQ_API_KEY,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(12000)});
 if(response.status===429)resumeAt=Date.now()+1000*(Number(response.headers.get('retry-after'))||60);
 if(!response.ok)throw Error('Groq unavailable');
 return (await response.json()).choices[0].message;
}};
