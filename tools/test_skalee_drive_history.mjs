// Node 24. No external network. Optional arguments are two pairs of synthetic key + ciphertext paths.
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { prepareBackup, recoverBackup, driveBackup } from "../components/skalee-cloud/skaleeDrivePersistent.js";

const args = process.argv.slice(2);
assert([0,4].includes(args.length));
const snapshots = [];
for (let i=0;i<2;i++) {
  const {key,packet:{body}} = args.length ?
    {key:readFileSync(args[2*i],"utf8"),packet:{body:readFileSync(args[2*i+1],"utf8")}} : await prepareBackup();
  const {format,id} = JSON.parse(body);
  const file = {id:"copy"+i,name:format+"-"+id+".json",appProperties:{skalee26:id},size:String(body.length),
    shared:false,ownedByMe:true,createdTime:new Date(1000+i*1000).toISOString()};
  snapshots.push({key,body,file});
}
const original = globalThis.fetch;
const run = options => driveBackup(options,"mock",new AbortController().signal,()=>true);
let downloads=0;
try {
  globalThis.fetch = async (url,options) => {
    assert(!options.method || options.method==="GET");
    const u = new URL(url);
    if (u.searchParams.has("alt")) {
      downloads++;
      return new Response(snapshots.find(s=>u.pathname.endsWith("/"+s.file.id)).body);
    }
    const query = u.searchParams.get("q");
    if (query.includes("appProperties")) return Response.json({files:snapshots.map(s=>s.file).filter(f=>query.includes(f.appProperties.skalee26))});
    if (u.searchParams.has("pageToken")) return Response.json({files:[snapshots[1].file]});
    return Response.json({files:[snapshots[0].file,{...snapshots[1].file,shared:true,id:"other"}],nextPageToken:"two"});
  };
  const versions = await run({history:true});
  assert.deepEqual(versions.map(v=>v.fileId),["copy1","copy0"]);
  const keyFile = new Blob([snapshots[0].key]);
  await assert.rejects(run({keyFile,version:versions[0]}),/version/);
  await assert.rejects(run({keyFile,version:{...versions[1],fileId:"wrong"}}),/version/);
  assert.equal(downloads,0);
  for (const i of [1,0]) {
    const {key,body} = snapshots[i];
    const version = versions[1-i];
    assert.match(await run({keyFile:new Blob([key]),version}),/20\/20/);
    const lots = await recoverBackup(key,body);
    assert.equal(lots.length,20);
    const db = new DatabaseSync(":memory:");
    try {
      db.exec("CREATE TABLE lots(codigo TEXT PRIMARY KEY, quantidade INTEGER NOT NULL CHECK(quantidade>0), loja TEXT NOT NULL) STRICT");
      function replace(rows) {
        db.exec("BEGIN; DELETE FROM lots");
        try {
          const insert=db.prepare("INSERT INTO lots VALUES (?,?,?)");
          for (const row of rows) insert.run(row.codigo,row.quantidade,row.loja);
          db.exec("COMMIT");
        } catch (e) { db.exec("ROLLBACK"); throw e; }
      }
      const read = () => db.prepare("SELECT * FROM lots ORDER BY rowid").all().map(row=>({...row}));
      replace(lots);
      assert.deepEqual(read(),lots);
      assert.throws(()=>replace([lots[1],lots[1]]),/UNIQUE/);
      assert.deepEqual(read(),lots);
      assert.equal(db.prepare("PRAGMA integrity_check").get().integrity_check,"ok");
      console.log(version.label,read().length,"lotes",db.prepare("SELECT sum(quantidade) n FROM lots").get().n,"unidades, integridade e rollback OK");
    } finally { db.close(); }
  }
  assert.equal(downloads,2);
} finally { globalThis.fetch=original; }
