// Ensaio descartável. Sem dados da sessão, entradas de arquivo ou acesso ao banco.
export const fileScope = "https://www.googleapis.com/auth/drive.file";
const format = "Skalee-Test-2.5/GZIP/AES-256-GCM";
const encode = text => new TextEncoder().encode(text);
const base64 = data => btoa(String.fromCharCode(...new Uint8Array(data)));
const decode = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));
const digest = async data => base64(await crypto.subtle.digest("SHA-256", data));

export async function makeTrial() {
  const rows = Array.from({length: 20}, (_, i) => ({
    lote: "FICTICIO-" + (i + 1), produto: "Teste " + (i + 1), unidades: 3 * (i + 1)
  }));
  const plain = encode(JSON.stringify({simulacao: true, rows}));
  const zipped = await new Response(new Blob([plain]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await crypto.subtle.generateKey({name:"AES-GCM", length:256}, false, ["encrypt","decrypt"]);
  const params = {name:"AES-GCM", iv, additionalData:encode(format)};
  const encrypted = await crypto.subtle.encrypt(params, key, zipped);
  const body = JSON.stringify({format, iv:base64(iv), ciphertext:base64(encrypted)});
  const hash = await digest(plain);
  return {
    name: "Skalee-TESTE-2.5-" + crypto.randomUUID() + ".json",
    body,
    async verify(download) {
      if (download.length !== body.length) throw Error("size");
      const backup = JSON.parse(download);
      if (backup.format !== format || backup.iv !== base64(iv)) throw Error("format");
      const restored = await crypto.subtle.decrypt({...params,iv:decode(backup.iv)},key,decode(backup.ciphertext));
      const bytes = await new Response(new Blob([restored]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
      if (await digest(bytes) !== hash || download !== body) throw Error("integrity");
      return JSON.parse(new TextDecoder().decode(bytes)).rows.length;
    }
  };
}

// Somente criação. O único GET aceita o ID retornado por este POST.
export async function runTrial(token, signal, current, progress) {
  const trial = await makeTrial();
  const boundary = "skalee_" + crypto.randomUUID();
  const meta = {name:trial.name, mimeType:"application/json",appProperties:{skalee:"trial25"}};
  const part = "--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n";
  const options = {signal, redirect:"error",credentials:"omit",cache:"no-store"};
  const headers = {Authorization:"Bearer " + token};
  if (!current()) throw Error("session");
  progress("Enviando " + trial.name);
  const created = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,shared,ownedByMe", {
    ...options, method:"POST",headers:{...headers,"Content-Type":"multipart/related; boundary=" + boundary},
    body:part + JSON.stringify(meta) + "\r\n" + part + trial.body + "\r\n--" + boundary + "--\r\n"
  });
  if (!created.ok) throw Error("upload");
  const file = await created.json();
  if (!current() || !file.ownedByMe || file.shared !== false || file.name !== trial.name ||
      typeof file.id !== "string" || !/^[\w-]+$/.test(file.id)) throw Error("metadata");
  progress("Conferindo " + trial.name);
  const response = await fetch("https://www.googleapis.com/drive/v3/files/" + file.id + "?alt=media",{...options,headers});
  if (!response.ok || !current()) throw Error("read");
  const count = await trial.verify(await response.text());
  return count + "/20 lotes fictícios recuperados em memória. SHA-256 confere. Arquivo de teste no Drive: " + trial.name;
}
