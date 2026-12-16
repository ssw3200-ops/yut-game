import http from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import app from '../worker/index.js';
const db=new DatabaseSync(':memory:');for(const file of ['0000_rooms.sql','0001_chat.sql','0002_chat_index.sql'])db.exec(readFileSync(new URL('../drizzle/'+file,import.meta.url),'utf8'));
const env={DB:{prepare(query){return{bind(...args){return{async run(){return{meta:{changes:Number(db.prepare(query).run(...args).changes)}}},async first(){return db.prepare(query).get(...args)},async all(){return {results:db.prepare(query).all(...args)}}}}}}}};
http.createServer(async(req,res)=>{try{let body=[];for await(const b of req)body.push(b);let response=await app.fetch(new Request('http://localhost'+req.url,{method:req.method,headers:req.headers,body:req.method==='GET'||req.method==='HEAD'?undefined:Buffer.concat(body)}),env);res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));}catch(e){res.writeHead(500);res.end('Preview error');}}).listen(Number(process.env.PORT||3000),'0.0.0.0');
