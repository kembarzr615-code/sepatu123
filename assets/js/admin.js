"use strict";

const API = "api/products";

const form = document.querySelector("#product-form");
const nameInput = document.querySelector("#p-name");
const priceInput = document.querySelector("#p-price");
const categoryInput = document.querySelector("#p-category");
const descInput = document.querySelector("#p-desc");
const badgeInput = document.querySelector("#p-badge");
const altInput = document.querySelector("#p-alt");
const photoInput = document.querySelector("#p-photo");
const thumb = document.querySelector("#thumb");
const fileNote = document.querySelector("#file-note");
const previewGrid = document.querySelector("#preview-grid");
const statusBox = document.querySelector("#status");
const saveButton = document.querySelector("#save-btn");
const resetButton = document.querySelector("#reset-form");
const listItems = document.querySelector("#list-items");
const listEmpty = document.querySelector("#list-empty");
const toast = document.querySelector("#toast");

let photo = { dataUrl: "", compressed: "" };
let saving = false;

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function slugify(value) {
  return (
    String(value)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "produk-baru"
  );
}

function formatRupiah(value) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

function showToast(message) {
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("show");
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => toast.classList.remove("show"), 2600);
}

function setStatus(message, kind) {
  if (!statusBox) return;
  statusBox.textContent = message;
  statusBox.className = "status" + (kind ? ` ${kind}` : "");
}

function currentOrigin() {
  if (!window.location.origin || window.location.origin === "null") return "file://";
  return window.location.origin;
}

function explainError(message) {
  if (/HTTP 404|HTTP 405|Not Found/i.test(message)) {
    return `Server API tidak ditemukan di ${currentOrigin()} — halaman terbuka di server yang salah. Jalankan "node server.js" lalu buka URL yang tercetak di terminal.`;
  }
  if (/Failed to fetch|NetworkError|fetch/i.test(message)) {
    return "Tidak bisa terhubung ke server. Jalankan: node server.js";
  }
  return message;
}

function compressImage(file, maxSide = 1280, quality = 0.82) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    const fallback = window.setTimeout(() => done(""), 4000);

    const reader = new FileReader();
    reader.onload = () => {
      const original = String(reader.result);
      const extension = (file.name.split(".").pop() || "").toLowerCase();
      const outputType = extension === "png" ? "image/png" : extension === "webp" ? "image/webp" : "image/jpeg";
      const image = new Image();
      image.onload = () => {
        window.clearTimeout(fallback);
        const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
        if (scale === 1 && file.size < 300 * 1024) {
          done(original);
          return;
        }
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const context = canvas.getContext("2d");
        if (!context) {
          done(original);
          return;
        }
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        try {
          done(canvas.toDataURL(outputType, quality));
        } catch {
          done(original);
        }
      };
      image.onerror = () => {
        window.clearTimeout(fallback);
        done(original);
      };
      image.src = original;
    };
    reader.onerror = () => {
      window.clearTimeout(fallback);
      done("");
    };
    reader.readAsDataURL(file);
  });
}

function setPhoto(file) {
  if (!file || !file.type.startsWith("image/")) {
    setStatus("File harus berupa gambar.", "err");
    return;
  }
  if (file.size > 8 * 1024 * 1024) {
    setStatus("Foto terlalu besar, maksimal 8 MB.", "err");
    return;
  }

  const reader = new FileReader();
  reader.onload = async () => {
    photo.dataUrl = String(reader.result);
    photo.compressed = await compressImage(file);

    if (thumb) thumb.style.backgroundImage = `url("${photo.dataUrl}")`;
    if (fileNote) {
      const sizeKb = Math.round((photo.compressed.length * 0.75) / 1024);
      fileNote.innerHTML = `Foto siap diunggah (±${sizeKb} KB setelah kompres).`;
    }
    renderPreview();
  };
  reader.readAsDataURL(file);
}

const PREVIEW_PLACEHOLDER =
  "data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='300'%3E%3Crect width='400' height='300' fill='%23f1efe9'/%3E%3Ctext x='200' y='155' font-family='Arial' font-size='16' fill='%239a958b' text-anchor='middle'%3EFoto%20produk%3C/text%3E%3C/svg%3E";

function collectData(options = {}) {
  const requirePhoto = options.requirePhoto !== false;
  const name = (nameInput?.value || "").trim();
  const price = Math.max(0, Number(priceInput?.value) || 0);
  const category = ["sneakers", "kulit", "formal", "aktivitas"].includes(categoryInput?.value)
    ? categoryInput.value
    : "sneakers";
  const desc = (descInput?.value || "").trim() || "Pilihan Czeni · Nyaman dipakai";
  const badge = (badgeInput?.value || "").trim();
  const alt = (altInput?.value || "").trim() || name;
  const image = photo.compressed || photo.dataUrl;

  if (!name) return { error: "Nama produk wajib diisi." };
  if (!price) return { error: "Harga wajib diisi." };
  if (!image && requirePhoto) return { error: "Foto produk wajib dipilih." };

  return { name, price, category, desc, badge, alt, image: image || PREVIEW_PLACEHOLDER };
}

function buildCard(data) {
  const name = escapeHtml(data.name);
  const image = escapeHtml(data.image);
  const badge = data.badge ? `<span>${escapeHtml(data.badge)}</span>` : "";
  const alt = escapeHtml(data.alt);
  const desc = escapeHtml(data.desc);
  const slug = escapeHtml(slugify(data.name));
  const category = escapeHtml(data.category);

  return `<article class="card" data-category="${category}" data-product-id="${slug}"><a class="photo" href="${image}"><img src="${image}" alt="${alt}" loading="lazy">${badge}</a><div class="product"><div><h3>${name}</h3><p>${desc}</p></div><a href="#" data-product="${name}" aria-label="Tanya ${name} via WhatsApp">↗</a></div>
<div class="product-buy">
  <span class="price">${formatRupiah(data.price)}</span>
  <button type="button" class="add-cart" data-id="${slug}" data-name="${name}" data-price="${data.price}" data-image="${image}" data-category="${category}" aria-label="Tambah ${name} ke keranjang">+ Keranjang</button>
</div></article>`;
}

function renderPreview() {
  if (!previewGrid) return;
  const data = collectData({ requirePhoto: false });
  if (data.error) {
    previewGrid.innerHTML = `<p class="preview-empty">Belum ada produk.<br>Isi nama dan harga untuk melihat pratinjau.</p>`;
    return;
  }
  previewGrid.innerHTML = buildCard(data);
}

async function loadProducts() {
  if (!listItems || !listEmpty) return;
  try {
    const response = await fetch(API, { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const items = await response.json();
    if (!Array.isArray(items)) throw new Error("Format data tidak valid");

    listEmpty.hidden = items.length > 0;
    listItems.innerHTML = items
      .map((item) => {
        const image = escapeHtml(item.image || "");
        return `<div class="list-item">
          <span class="q-thumb" style="background-image:url(&quot;${image}&quot;)"></span>
          <span class="q-info"><strong>${escapeHtml(item.name)}</strong><span>${formatRupiah(item.price)} · ${escapeHtml(item.category)} · ${escapeHtml(item.image)}</span></span>
          <a class="open" href="index.html#koleksi">Lihat ↗</a>
          <button type="button" data-delete="${escapeHtml(item.id)}">Hapus</button>
        </div>`;
      })
      .join("");
    if (statusBox?.classList.contains("err")) setStatus("");
  } catch (error) {
    listEmpty.hidden = false;
    listItems.innerHTML = "";
    const detail = explainError(error.message);
    listEmpty.textContent = `Gagal memuat data produk. ${detail}`;
    setStatus(detail, "err");
  }
}

async function saveProduct(payload) {
  const response = await fetch(API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || `HTTP ${response.status}`);
  return result;
}

form?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (saving) return;

  const data = collectData();
  if (data.error) {
    setStatus(data.error, "err");
    showToast(data.error);
    return;
  }

  saving = true;
  if (saveButton) saveButton.disabled = true;
  setStatus("Mengunggah foto & menyimpan produk…");

  try {
    const product = await saveProduct(data);
    setStatus(`Tersimpan: ${product.name} → ${product.image}`, "ok");
    showToast("Produk langsung tayang di katalog.");
    resetForm();
    await loadProducts();
  } catch (error) {
    setStatus(`Gagal menyimpan: ${explainError(error.message)}`, "err");
    showToast("Gagal menyimpan produk.");
  } finally {
    saving = false;
    if (saveButton) saveButton.disabled = false;
  }
});

listItems?.addEventListener("click", async (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement) || !target.dataset.delete) return;
  if (!window.confirm("Hapus produk ini dari katalog?")) return;

  try {
    const response = await fetch(`${API}/${encodeURIComponent(target.dataset.delete)}`, { method: "DELETE" });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || `HTTP ${response.status}`);
    showToast("Produk dihapus.");
    await loadProducts();
  } catch (error) {
    showToast(`Gagal hapus: ${error.message}`);
  }
});

function resetForm() {
  form?.reset();
  photo = { dataUrl: "", compressed: "" };
  if (thumb) thumb.style.backgroundImage = "";
  if (fileNote) {
    fileNote.innerHTML = "Format JPG/PNG/WebP, maksimal 6 MB. Foto otomatis dikompres sebelum diunggah.";
  }
  renderPreview();
}

photoInput?.addEventListener("change", () => {
  const file = photoInput.files && photoInput.files[0];
  if (file) setPhoto(file);
});

[nameInput, priceInput, categoryInput, descInput, badgeInput, altInput].forEach((input) => {
  input?.addEventListener("input", renderPreview);
  input?.addEventListener("change", renderPreview);
});

resetButton?.addEventListener("click", () => {
  resetForm();
  setStatus("");
  showToast("Form diisi ulang.");
});

renderPreview();
loadProducts();
