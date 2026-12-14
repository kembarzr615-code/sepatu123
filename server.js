"use strict";

/**
 * Server Czeni Shoes — Node.js tanpa dependency.
 * Jalankan:  node server.js
 * Buka:     http://localhost:3000/          (katalog)
 *           http://localhost:3000/admin.html (admin upload foto)
 *
 * Endpoint API:
 *   GET    /api/products        daftar produk
 *   POST   /api/products        simpan produk + foto (JSON, foto base64)
 *   DELETE /api/products/:id    hapus produk + filenya
 */

const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.join(ROOT, "data");
const PRODUCTS_FILE = path.join(DATA_DIR, "products.json");
const IMAGES_DIR = path.join(ROOT, "assets", "images");
const MAX_BODY = 14 * 1024 * 1024;
const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
const CATEGORIES = ["sneakers", "kulit", "formal", "aktivitas"];

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".jfif": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
};

function slugify(value) {
  return (
    String(value)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "produk"
  );
}

function readProducts() {
  try {
    const parsed = JSON.parse(fs.readFileSync(PRODUCTS_FILE, "utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeProducts(items) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(PRODUCTS_FILE, JSON.stringify(items, null, 2), "utf8");
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error("Payload terlalu besar (maksimal 14 MB)."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function extensionFor(mime) {
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  return "jpeg";
}

async function handleList(res) {
  sendJson(res, 200, readProducts());
}

async function handleCreate(req, res) {
  let payload;
  try {
    payload = JSON.parse(await readBody(req));
  } catch (error) {
    return sendJson(res, 400, { error: error.message || "Body JSON tidak valid." });
  }

  const name = String(payload.name || "").trim();
  const price = Number(payload.price) || 0;
  const category = CATEGORIES.includes(payload.category) ? payload.category : "sneakers";
  const desc = String(payload.desc || "").trim() || "Pilihan Czeni · Nyaman dipakai";
  const badge = String(payload.badge || "").trim();
  const alt = String(payload.alt || "").trim() || name;

  if (!name) return sendJson(res, 400, { error: "Nama produk wajib diisi." });
  if (price <= 0) return sendJson(res, 400, { error: "Harga wajib diisi." });

  const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=\s]+)$/.exec(String(payload.image || ""));
  if (!match) return sendJson(res, 400, { error: "Foto wajib diunggah (JPEG/PNG/WebP)." });

  const buffer = Buffer.from(match[2], "base64");
  if (!buffer.length) return sendJson(res, 400, { error: "Foto kosong." });
  if (buffer.length > MAX_IMAGE_BYTES) {
    return sendJson(res, 400, { error: "Ukuran foto terlalu besar (maksimal 6 MB)." });
  }

  const timestamp = Date.now().toString(36);
  const filename = `${slugify(name)}-${timestamp}.${extensionFor(match[1])}`;
  fs.mkdirSync(IMAGES_DIR, { recursive: true });
  fs.writeFileSync(path.join(IMAGES_DIR, filename), buffer);

  const product = {
    id: `${slugify(name)}-${timestamp}`,
    name,
    price: Math.round(price),
    category,
    desc,
    badge,
    alt,
    image: `assets/images/${filename}`,
    createdAt: new Date().toISOString(),
  };

  const items = readProducts();
  items.unshift(product);
  writeProducts(items);

  console.log(`[simpan] ${product.name} → ${product.image}`);
  sendJson(res, 201, product);
}

async function handleDelete(res, id) {
  const items = readProducts();
  const target = items.find((item) => item && item.id === id);
  if (!target) return sendJson(res, 404, { error: "Produk tidak ditemukan." });

  writeProducts(items.filter((item) => item && item.id !== id));

  if (typeof target.image === "string" && target.image.startsWith("assets/images/")) {
    const fileName = path.basename(target.image);
    const filePath = path.join(IMAGES_DIR, fileName);
    if (filePath.startsWith(IMAGES_DIR + path.sep)) {
      fs.promises.unlink(filePath).catch(() => {});
    }
  }

  console.log(`[hapus] ${target.name}`);
  sendJson(res, 200, { ok: true, id });
}

function serveStatic(req, res, pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    res.writeHead(400).end("Bad request");
    return;
  }

  if (decoded === "/") decoded = "/index.html";
  const filePath = path.normalize(path.join(ROOT, decoded));
  if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
    res.writeHead(403).end("Forbidden");
    return;
  }

  fs.stat(filePath, (error, stat) => {
    if (error || !stat.isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("404 — tidak ditemukan: " + decoded);
      return;
    }
    const type = MIME[path.extname(filePath).toLowerCase()] || "application/octet-stream";
    res.writeHead(200, { "Content-Type": type, "Cache-Control": "no-cache" });
    fs.createReadStream(filePath).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const { pathname } = url;

  try {
    if (pathname === "/api/products" && req.method === "GET") return await handleList(res);
    if (pathname === "/api/products" && req.method === "POST") return await handleCreate(req, res);

    const deleteMatch = /^\/api\/products\/([^/]+)$/.exec(pathname);
    if (deleteMatch && req.method === "DELETE") return await handleDelete(res, decodeURIComponent(deleteMatch[1]));

    if (req.method === "GET" || req.method === "HEAD") return serveStatic(req, res, pathname);

    res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("405 — method not allowed");
  } catch (error) {
    console.error("[error]", error.message);
    if (!res.headersSent) sendJson(res, 500, { error: error.message || "Gagal memproses permintaan." });
    else res.end();
  }
});

fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(PRODUCTS_FILE)) writeProducts([]);

let currentPort = PORT;

function listen(port, attempt = 0) {
  const onError = (error) => {
    if (error.code === "EADDRINUSE" && attempt < 30) {
      server.removeListener("listening", onListening);
      listen(port + 1, attempt + 1);
      return;
    }
    console.error(`[error] Gagal membuka port ${port}: ${error.message}`);
    process.exit(1);
  };

  const onListening = () => {
    currentPort = port;
    server.removeListener("error", onError);
    server.on("error", (error) => console.error("[error]", error.message));
    console.log("Czeni Shoes berjalan di:");
    console.log(`  Katalog : http://localhost:${port}/`);
    console.log(`  Admin   : http://localhost:${port}/admin.html`);
    console.log(`  Data    : ${PRODUCTS_FILE}`);
    if (port !== PORT) console.log(`  Catatan : port ${PORT} dipakai proses lain, memakai port ${port}.`);
  };

  server.once("error", onError);
  server.once("listening", onListening);
  server.listen(port);
}

listen(PORT);
