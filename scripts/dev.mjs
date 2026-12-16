import http from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import app from '../worker/index.js';
const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('../drizzle/0000_rooms.sql',import.meta.url),'utf8'));
const env={DB:{prepare(query){return{bind(...args){return{async run(){return{meta:{changes:Number(db.prepare(query).run(...args).changes)}}},async first(){return db.prepare(query).get(...args)}}}}}}};
http.createServer(async(req,res)=>{try{let body=[];for await(const b of req)body.push(b);let response=await app.fetch(new Request('http://localhost'+req.url,{method:req.method,headers:req.headers,body:req.method==='GET'||req.method==='HEAD'?undefined:Buffer.concat(body)}),env);res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));}catch(e){res.writeHead(500);res.end('Preview error');}}).listen(Number(process.env.PORT||3000),'0.0.0.0');
