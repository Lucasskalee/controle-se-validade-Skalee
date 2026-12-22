const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = Number(process.env.PORT) || 3000;
const ROOT = path.resolve(__dirname, "..");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml; charset=utf-8",
  ".ico": "image/x-icon",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".wasm": "application/wasm",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8"
};

const REWRITES = {
  "/": "/index.html",
  "/portal": "/portal.html",
  "/conquistas-lab": "/conquistas-lab.html",
  "/boot-lab": "/boot-lab.html",
  "/cloud-lab": "/cloud-lab.html"
};

const server = http.createServer((req, res) => {
  let reqPath = "/";
  try {
    reqPath = decodeURIComponent((req.url || "/").split("?")[0]);
  } catch {
    res.writeHead(400);
    res.end("Requisição inválida");
    return;
  }

  if (REWRITES[reqPath]) {
    reqPath = REWRITES[reqPath];
  }

  let filePath = path.resolve(ROOT, "." + reqPath);

  // Security check: stay within workspace
  if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
    res.writeHead(403);
    res.end("Acesso negado");
    return;
  }

  fs.stat(filePath, (err, stats) => {
    if ((err || !stats.isFile()) && !path.extname(filePath)) {
      const htmlPath = path.resolve(ROOT, "." + reqPath + ".html");
      if (htmlPath.startsWith(ROOT + path.sep)) {
        return fs.stat(htmlPath, (htmlErr, htmlStats) => {
          if (htmlErr || !htmlStats.isFile()) {
            res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
            res.end(`404: Arquivo não encontrado (${reqPath})`);
            return;
          }
          res.writeHead(200, {
            "Content-Type": "text/html; charset=utf-8",
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": "no-cache"
          });
          fs.createReadStream(htmlPath).pipe(res);
        });
      }
    }

    if (err || !stats.isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end(`404: Arquivo não encontrado (${reqPath})`);
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || "application/octet-stream";

    res.writeHead(200, {
      "Content-Type": contentType,
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "no-cache"
    });

    fs.createReadStream(filePath).pipe(res);
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`\n======================================================`);
  console.log(`🚀 SERVIDOR LOCAL SKALEE ATIVO!`);
  console.log(`🌐 Aplicação Principal: http://localhost:${PORT}/`);
  console.log(`📋 Auditoria de Validades: http://localhost:${PORT}/#audit`);
  console.log(`======================================================\n`);
});
