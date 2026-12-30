// Only the built-in synthetic fixture can enter the upload path.
const format = "Skalee-TESTE-2.6";
const enc = new TextEncoder();
const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const digest = async s => b64(await crypto.subtle.digest("SHA-256", enc.encode(s)));
function check(ok, code = "invalid") {
  if (!ok) throw new Error(code);
}
function fixture(id) {
  return JSON.stringify({format,id,lotes:Array.from({length:20}, (_,i) =>
    ({codigo:"FICTICIO-"+(i+1),quantidade:i+3,loja:"Teste "+(1+i%3)}))});
}
const keyFor = (raw, usage) => crypto.subtle.importKey("raw",raw,"AES-GCM",false,[usage]);
const params = (id,iv) => ({name:"AES-GCM",iv,additionalData:enc.encode(format+":"+id)});
export async function prepareBackup() {
  const id = crypto.randomUUID();
  const raw = crypto.getRandomValues(new Uint8Array(32));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const packed = new Blob([fixture(id)]).stream().pipeThrough(new CompressionStream("gzip"));
  const data = await crypto.subtle.encrypt(params(id,iv),await keyFor(raw,"encrypt"),await new Response(packed).arrayBuffer());
  const body = JSON.stringify({format,id,iv:b64(iv),data:b64(data)});
  const key = JSON.stringify({format,id,secret:b64(raw),sha256:await digest(body)});
  raw.fill(0);
  return {key,packet:{id,body}};
}
function parseKey(text) {
  check(typeof text === "string" && text.length <= 1024);
  const k = JSON.parse(text);
  check(k.format === format && typeof k.id === "string" && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(k.id));
  check(bytes(k.secret).length === 32 && bytes(k.sha256).length === 32);
  return k;
}
export async function recoverBackup(text,body) {
  const k = parseKey(text);
  check(typeof body === "string" && body.length <= 8192 && await digest(body) === k.sha256);
  const obj = JSON.parse(body);
  check(obj.id === k.id && obj.format === format && bytes(obj.iv).length === 12);
  const packed = await crypto.subtle.decrypt(params(k.id,bytes(obj.iv)),await keyFor(bytes(k.secret),"decrypt"),bytes(obj.data));
  const reader = new Blob([packed]).stream().pipeThrough(new DecompressionStream("gzip")).getReader();
  const expected = fixture(k.id);
  let restored = "";
  try {
    for (;;) {
      const {value,done} = await reader.read();
      if (done) break;
      restored += new TextDecoder("utf-8",{fatal:true}).decode(value);
      check(restored.length <= expected.length);
    }
  } finally { await reader.cancel(); }
  check(restored === expected);
  return JSON.parse(restored).lotes;
}
const api = "https://www.googleapis.com/drive/v3/files";
export async function driveBackup({keyFile,packet},token,signal,current) {
  check(keyFile && keyFile.size <= 1024);
  const text = await keyFile.text();
  const {id} = parseKey(text);
  if (packet) await recoverBackup(text,packet.body);
  const request = async (url,opts={}) => {
    check(current() && !signal.aborted,"session");
    const res = await fetch(url,{...opts,headers:{...opts.headers,Authorization:"Bearer "+token},
      cache:"no-store",credentials:"omit",redirect:"error",signal});
    check(res.ok && current(),"drive");
    return res;
  };
  const fields = "id,ownedByMe,shared,appProperties,size";
  const query = new URLSearchParams({spaces:"drive",pageSize:"2",fields:"nextPageToken,incompleteSearch,files("+fields+")",
    q:"trashed = false and 'me' in owners and appProperties has { key='skalee26' and value='"+id+"' }"});
  const list = await (await request(api+"?"+query)).json();
  check(!list.nextPageToken && !list.incompleteSearch && Array.isArray(list.files),"ambiguous");
  let file;
  if (packet) {
    check(!list.files.length,"exists");
    const boundary = "skalee"+crypto.randomUUID();
    const meta = JSON.stringify({name:format+"-"+id+".json",appProperties:{skalee26:id}});
    const body = "--"+boundary+"\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"+meta+
      "\r\n--"+boundary+"\r\nContent-Type: application/json\r\n\r\n"+packet.body+"\r\n--"+boundary+"--\r\n";
    file = await (await request("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields="+fields,
      {method:"POST",headers:{"Content-Type":"multipart/related; boundary="+boundary},body})).json();
  } else {
    check(list.files.length === 1,"missing");
    file = list.files[0];
  }
  check(file?.ownedByMe === true && file.shared === false && file.appProperties?.skalee26 === id &&
    typeof file.id === "string" && /^[\w-]+$/.test(file.id) && Number(file.size)>0 && Number(file.size)<=8192,"private");
  const res = await request(api+"/"+file.id+"?alt=media");
  const lots = await recoverBackup(text,await res.text());
  check(current(),"session");
  return (packet ? "Backup criado e conferido" : "Recuperação confirmada")+" · "+lots.length+"/20 lotes fictícios · "+id;
}
