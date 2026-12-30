// node tools/test_skalee_drive_trial.mjs — local, sem rede nem credenciais.
import assert from "node:assert/strict";
import {fileScope, makeTrial, runTrial} from "../components/skalee-cloud/skaleeDriveTrial.js";
assert.equal(fileScope, "https://www.googleapis.com/auth/drive.file");
const a = await makeTrial();
const b = await makeTrial();
assert.notEqual(a.body, b.body);
assert.equal(await a.verify(a.body), 20);
await assert.rejects(a.verify(b.body));
await assert.rejects(a.verify(a.body.slice(1)));
const obj = JSON.parse(a.body);
obj.ciphertext = (obj.ciphertext.startsWith("A") ? "B" : "A") + obj.ciphertext.slice(1);
await assert.rejects(a.verify(JSON.stringify(obj)));

const original = globalThis.fetch;
try {
  for (const scenario of ["ok","forbidden","shared","switched","badId","corrupt","signedOut"]) {
    let calls = 0, data;
    globalThis.fetch = async (url, opts) => {
      ++calls;
      assert.equal(opts.redirect, "error");
      assert.equal(opts.credentials, "omit");
      if (calls === 1) {
        assert.equal(opts.method, "POST");
        assert.equal(url, "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,shared,ownedByMe");
        if (scenario === "forbidden") return new Response(null,{status:403});
        const parts = opts.body.split("--" + opts.headers["Content-Type"].split("boundary=")[1]);
        const metadata = JSON.parse(parts[1].split("\r\n\r\n")[1]);
        assert.match(metadata.name,/^Skalee-TESTE-2\.5-/);
        data = parts[2].split("\r\n\r\n")[1].trim();
        assert(!data.includes("FICTICIO"));
        return Response.json({name:metadata.name, ownedByMe:true, shared:scenario==="shared", id:scenario==="badId"?"../other":"own"});
      }
      assert.equal(calls,2);
      assert.equal(opts.method ?? "GET","GET");
      assert.equal(url,"https://www.googleapis.com/drive/v3/files/own?alt=media");
      return new Response(scenario==="corrupt"?data.slice(1):data);
    };
    const task = runTrial("dummy",new AbortController().signal,
      () => scenario !== "signedOut" && !(scenario==="switched" && calls), () => {});
    if (scenario === "ok") assert.match(await task,/^20\/20/);
    else await assert.rejects(task);
    assert.equal(calls,scenario==="signedOut"?0:["ok","corrupt"].includes(scenario)?2:1);
  }
} finally { globalThis.fetch = original; }
console.log("OK: isolamento, envio, recuperação e integridade do ensaio 2.5");
