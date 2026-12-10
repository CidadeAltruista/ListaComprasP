import pg from 'pg';
import { timingSafeEqual } from 'node:crypto';
import { update } from './shopping.js';

const databaseUrl=new URL(process.env.DATABASE_URL);
databaseUrl.pathname='/'+encodeURIComponent('Lista de compras P');
const pool=new pg.Pool({connectionString:databaseUrl.toString(),max:4,connectionTimeoutMillis:10000});
pool.on('error',e=>console.error('Database pool error:',e.message));
const tokenC=process.env.TOKEN_C, tokenI=process.env.TOKEN_I;
if(!tokenC||!tokenI)throw new Error('Missing user tokens');
function eq(a,b){const x=Buffer.from(a||''),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y)}
function identity(req){const url=new URL(req.url);const token=req.headers.get('authorization')?.replace(/^Bearer\s+/i,'')||url.searchParams.get('token')||'';return eq(token,tokenC)?'Cláudio':eq(token,tokenI)?'Inês':null}
function cors(req){const origin=req.headers.get('origin')||'';const allowed=origin==='https://cidadealtruista.github.io'||/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);return allowed?{'Access-Control-Allow-Origin':origin,'Vary':'Origin','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'Content-Type,Authorization'}:{}}
function reply(req,body,status=200){return Response.json(body,{status,headers:{...cors(req),'Cache-Control':'no-store'}})}
async function getState(){const r=await pool.query('SELECT data FROM shopping_state WHERE id=1');if(!r.rowCount)throw Error('Lista indisponível');return r.rows[0].data}
async function mutate(action,data,user){const c=await pool.connect();try{await c.query('BEGIN');const r=await c.query('SELECT data FROM shopping_state WHERE id=1 FOR UPDATE');if(!r.rowCount)throw Error('Lista indisponível');const state=r.rows[0].data;update(state,action,data,user);await c.query('UPDATE shopping_state SET data=$1,revision=revision+1,updated_at=now() WHERE id=1',[JSON.stringify(state)]);await c.query('COMMIT');return state}catch(e){await c.query('ROLLBACK').catch(()=>{});throw e}finally{c.release()}}
function events(req){let timer,closed=false,last='';const enc=new TextEncoder();const stream=new ReadableStream({async start(controller){const close=()=>{if(closed)return;closed=true;clearInterval(timer);try{controller.close()}catch{}};req.signal.addEventListener('abort',close,{once:true});const poll=async()=>{if(closed)return;try{const state=await getState(),json=JSON.stringify(state);if(json!==last){last=json;controller.enqueue(enc.encode('data: '+json+'\n\n'))}else controller.enqueue(enc.encode(': keepalive\n\n'))}catch{close()}};await poll();if(!closed)timer=setInterval(poll,2000)},cancel(){closed=true;clearInterval(timer)}});return new Response(stream,{headers:{...cors(req),'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-cache, no-transform','X-Accel-Buffering':'no'}})}
export default {async fetch(req){const url=new URL(req.url),origin=req.headers.get('origin');if(origin&&!cors(req)['Access-Control-Allow-Origin'])return new Response('Origem não autorizada',{status:403});if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors(req)});const user=identity(req);if(!user)return reply(req,{error:'Link inválido.'},401);try{if(url.pathname==='/api/events'&&req.method==='GET')return events(req);if(url.pathname==='/api/state'&&req.method==='GET')return reply(req,await getState());if(url.pathname==='/api/action'&&req.method==='POST'){const text=await req.text();if(text.length>100000)return reply(req,{error:'Pedido demasiado grande.'},413);const {action,data}=JSON.parse(text);await mutate(action,data,user);return reply(req,{ok:true})}return reply(req,{error:'Não encontrado.'},404)}catch(e){console.error('Request error:',e.message);return reply(req,{error:'Não foi possível concluir o pedido.'},400)}}};

