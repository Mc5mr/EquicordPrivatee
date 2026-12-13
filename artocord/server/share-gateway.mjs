/* SPDX-License-Identifier: GPL-3.0-or-later */
import http from 'node:http';
const routes=new Set(['/v1/challenge','/v1/activate','/v1/refresh']);
export function createShareGateway(upstream) {
 const target=new URL(upstream);
 if(target.protocol!=='http:'||!['127.0.0.1','localhost','[::1]'].includes(target.hostname)||target.pathname!=='/'||target.search||target.hash||target.username||target.password)throw Error('Sharing requires a local artocord license service');
 const server=http.createServer(async(req,res)=>{
  const send=(status,error)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify({error}));};
  const health=req.method==='GET'&&req.url==='/health';
  if(!health&&!(req.method==='POST'&&routes.has(req.url)))return send(404,'not_found');
  // Browser origins, admin cookies and arbitrary proxy headers are never forwarded.
  if(req.headers.origin)return send(403,'origin_denied');
  if(!health&&!/^application\/json(?:\s*;.*)?$/i.test(req.headers['content-type']??''))return send(415,'json_required');
  try{
   const chunks=[];let length=0;
   for await(const chunk of req){length+=chunk.length;if(length>32768){send(413,'body_too_large');return;}chunks.push(chunk);}
   const body=Buffer.concat(chunks);
   const response=await fetch(new URL(req.url,target),{method:req.method,headers:health?{}:{'Content-Type':'application/json'},...(health?{}:{body}),redirect:'error',signal:AbortSignal.timeout(12000)});
   const bytes=await response.arrayBuffer();if(bytes.byteLength>32768)throw Error('Invalid upstream response');
   res.writeHead(response.status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...(response.status===429?{'Retry-After':'60'}:{})});res.end(Buffer.from(bytes));
  }catch{if(!res.headersSent)send(502,'license_service_unavailable');else res.destroy();}
 });
 server.requestTimeout=15000;server.headersTimeout=10000;server.keepAliveTimeout=5000;
 return {server,close:async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}};
}
