// node tools/test_skalee_drive_persistent.mjs — somente dados fictícios e transporte simulado
import assert from "node:assert/strict";
import {prepareBackup, recoverBackup, driveBackup} from "../components/skalee-cloud/skaleeDrivePersistent.js";

const {key,packet} = await prepareBackup();
const other = await prepareBackup();
const {body,id} = packet;
assert(!body.includes("FICTICIO") && !body.includes(JSON.parse(key).secret));
const fresh = await import("../components/skalee-cloud/skaleeDrivePersistent.js?fresh");
const lots = await fresh.recoverBackup(key,body);
assert.equal(lots.length,20);
assert.equal(lots[19].codigo,"FICTICIO-20");
await assert.rejects(recoverBackup(other.key,body));
await assert.rejects(recoverBackup(JSON.stringify({...JSON.parse(key),secret:JSON.parse(other.key).secret}),body));
await assert.rejects(recoverBackup(key,body.slice(0,-2)));
await assert.rejects(recoverBackup(key,body+" "));
const keyFile = new Blob([key]);
const meta = {ownedByMe:true,shared:false,id:"example",size:String(body.length),appProperties:{skalee26:id}};
const original = globalThis.fetch;
let files=[], calls=[], active=true;
const run = (packet=null) => driveBackup({keyFile,packet},"mock",new AbortController().signal,()=>active);
try {
  globalThis.fetch = async (url,options) => {
    calls.push(options.method || "GET");
    assert.equal(options.credentials,"omit");
    assert.equal(options.redirect,"error");
    if (options.method === "POST") {
      assert(options.body.includes(body) && !options.body.includes(JSON.parse(key).secret));
      files=[meta];
      return Response.json(meta);
    }
    if (url.includes("?alt=media")) {
      assert(url.endsWith("/example?alt=media"));
      return new Response(body);
    }
    assert(new URL(url).searchParams.get("q").includes(id));
    return Response.json({files});
  };
  await assert.rejects(run(),/missing/);
  assert.match(await run(packet),/20\/20/);
  assert.match(await run(),/20\/20/);
  await assert.rejects(run(packet),/exists/);
  assert.deepEqual(calls,["GET","GET","POST","GET","GET","GET","GET"]);
  calls=[];
  for (const invalid of [{shared:true},{ownedByMe:false},{appProperties:{}},{size:"9000"},{id:"../other"}]) {
    files=[{...meta,...invalid}];
    await assert.rejects(run(),/private/);
  }
  files=[meta,meta];
  await assert.rejects(run(),/missing/);
  active=false;
  await assert.rejects(run(packet),/session/);
  assert.deepEqual(calls,Array(6).fill("GET"));
} finally { globalThis.fetch = original; }
console.log("OK 2.6: recuperação, chave, integridade, privacidade, sessão e duplicidade");
