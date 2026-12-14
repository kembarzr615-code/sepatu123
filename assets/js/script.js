"use strict";

const number = "6289675666166";
const checkoutNumber = "6288706347849";
const checkoutWhatsAppDisplay = "+62 887-0634-7849";
const CART_KEY = "czeni-shoes-cart";
const SIZES = Array.from({ length: 11 }, (_, index) => index + 33);

function formatRupiah(value) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function chat(message, recipient = number) {
  window.open(
    `https://wa.me/${recipient}?text=${encodeURIComponent(message)}`,
    "_blank",
    "noopener,noreferrer"
  );
}

function publicImageUrl(image) {
  if (!image) return "";
  try {
    const url = new URL(image, document.baseURI);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

function normalizeCart(value) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item) => item && item.id && item.name && Number(item.price) >= 0)
    .map((item) => ({
      id: String(item.id),
      name: String(item.name),
      price: Math.max(0, Number(item.price) || 0),
      image: String(item.image || ""),
      size: SIZES.includes(Number(item.size)) ? Number(item.size) : 38,
      qty: Math.max(1, Math.min(99, Number(item.qty) || 1)),
    }));
}

function loadCart() {
  try {
    return normalizeCart(JSON.parse(localStorage.getItem(CART_KEY) || "[]"));
  } catch {
    return [];
  }
}

let cart = loadCart();

function persistCart() {
  try {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
  } catch {
    // Cart remains available for this page when storage is unavailable.
  }
}

const cartToggle = document.querySelector(".cart-toggle");
const cartDrawer = document.querySelector("#cart-drawer");
const cartOverlay = document.querySelector("#cart-overlay");
const cartClose = document.querySelector(".cart-close");
const cartItems = document.querySelector("#cart-items");
const cartEmpty = document.querySelector("#cart-empty");
const cartCount = document.querySelector("#cart-count");
const cartSubtotal = document.querySelector("#cart-subtotal");
const checkoutButton = document.querySelector("#checkout");

function cartTotal() {
  return cart.reduce((total, item) => total + item.price * item.qty, 0);
}

function cartQuantity() {
  return cart.reduce((total, item) => total + item.qty, 0);
}

function renderCart() {
  if (cartItems) {
    cartItems.innerHTML = cart
      .map((item) => {
        const id = escapeHtml(item.id);
        const name = escapeHtml(item.name);
        const image = escapeHtml(item.image);
        const sizeOptions = SIZES.map(
          (size) => `<option value="${size}"${size === item.size ? " selected" : ""}>${size}</option>`
        ).join("");

        return `<article class="cart-item" data-id="${id}">
          <img src="${image}" alt="" loading="lazy">
          <div class="cart-item-info">
            <h3>${name}</h3>
            <span class="cart-item-price">${formatRupiah(item.price * item.qty)}</span>
            <label class="sr-only" for="size-${id}">Ukuran ${name}</label>
            <select class="item-size" id="size-${id}" data-action="size" data-id="${id}">${sizeOptions}</select>
            <div class="qty-row">
              <button type="button" class="qty-btn" data-action="minus" data-id="${id}" aria-label="Kurangi ${name}">−</button>
              <span class="qty" aria-label="Jumlah ${name}">${item.qty}</span>
              <button type="button" class="qty-btn" data-action="plus" data-id="${id}" aria-label="Tambah ${name}">+</button>
              <button type="button" class="item-remove" data-action="remove" data-id="${id}">Hapus</button>
            </div>
          </div>
        </article>`;
      })
      .join("");
  }

  const quantity = cartQuantity();
  if (cartCount) {
    cartCount.textContent = String(quantity);
    cartCount.hidden = quantity === 0;
  }
  if (cartEmpty) cartEmpty.hidden = cart.length > 0;
  if (cartSubtotal) cartSubtotal.textContent = formatRupiah(cartTotal());
  if (checkoutButton) checkoutButton.disabled = cart.length === 0;
  if (cartToggle) {
    cartToggle.setAttribute("aria-label", `Keranjang belanja (${quantity} item)`);
  }
}

function saveCart() {
  persistCart();
  renderCart();
}

function addToCart(button) {
  const id = button.dataset.id || "";
  if (!id) return;

  const existing = cart.find((item) => item.id === id);
  if (existing) {
    existing.qty = Math.min(99, existing.qty + 1);
  } else {
    cart.push({
      id,
      name: button.dataset.name || "Produk Czeni",
      price: Math.max(0, Number(button.dataset.price) || 0),
      image: button.dataset.image || "",
      size: 38,
      qty: 1,
    });
  }

  saveCart();
  openCart();
}

let lastFocused = null;

function setCartOpen(open) {
  if (!cartDrawer || !cartOverlay || !cartToggle) return;

  cartDrawer.classList.toggle("open", open);
  cartDrawer.setAttribute("aria-hidden", String(!open));
  cartOverlay.hidden = !open;
  cartOverlay.classList.toggle("open", open);
  cartToggle.setAttribute("aria-expanded", String(open));
  document.body.classList.toggle("cart-open", open);

  if (open) {
    lastFocused = document.activeElement;
    const closeButton = cartDrawer.querySelector(".cart-close");
    if (closeButton instanceof HTMLElement) closeButton.focus();
  } else if (lastFocused instanceof HTMLElement) {
    lastFocused.focus();
  }
}

function openCart() {
  setCartOpen(true);
}

const productGrid = document.querySelector("#product-grid");

// Delegated clicks: new admin products are appended after load.
if (productGrid) {
  productGrid.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;

    const addButton = target.closest(".add-cart");
    if (addButton instanceof HTMLElement) {
      addToCart(addButton);
      return;
    }

    const inquiry = target.closest("[data-product]");
    if (inquiry instanceof HTMLElement) {
      event.preventDefault();
      chat(`Halo Czeni Shoes, saya ingin bertanya tentang ${inquiry.dataset.product || "produk ini"}. Apakah tersedia?`);
    }
  });
}

if (cartToggle) {
  cartToggle.addEventListener("click", () => {
    setCartOpen(!cartDrawer?.classList.contains("open"));
  });
}
if (cartClose) cartClose.addEventListener("click", () => setCartOpen(false));
if (cartOverlay) cartOverlay.addEventListener("click", () => setCartOpen(false));

if (cartItems) {
  cartItems.addEventListener("click", (event) => {
    const target = event.target instanceof HTMLElement ? event.target.closest("[data-action]") : null;
    if (!(target instanceof HTMLElement)) return;

    const id = target.dataset.id || "";
    const item = cart.find((entry) => entry.id === id);
    if (!item) return;

    const action = target.dataset.action;
    if (action === "plus") item.qty = Math.min(99, item.qty + 1);
    if (action === "minus") item.qty -= 1;
    if (action === "remove" || (action === "minus" && item.qty <= 0)) {
      cart = cart.filter((entry) => entry.id !== id);
    }

    if (action === "plus" || action === "minus" || action === "remove") saveCart();
  });

  cartItems.addEventListener("change", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLSelectElement) || target.dataset.action !== "size") return;
    const item = cart.find((entry) => entry.id === target.dataset.id);
    if (!item) return;
    item.size = Number(target.value);
    persistCart();
  });
}

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && cartDrawer?.classList.contains("open")) setCartOpen(false);
});

function checkoutMessage() {
  const orderReference = `CZN-${Date.now().toString(36).toUpperCase()}`;
  const orderDate = new Intl.DateTimeFormat("id-ID", { dateStyle: "long" }).format(new Date());
  const productSubtotal = cartTotal();

  const lines = [
    "Halo Czeni Shoes,",
    "",
    "PERMINTAAN CHECKOUT",
    `Referensi checkout : ${orderReference}`,
    `Tanggal permintaan : ${orderDate}`,
    `Nomor tujuan WA    : ${checkoutWhatsAppDisplay}`,
    "",
    "RINCIAN PRODUK",
  ];

  cart.forEach((item, index) => {
    lines.push(`${index + 1}. ${item.name}`);
    lines.push(`   Ukuran      : ${item.size}`);
    lines.push(`   Jumlah      : ${item.qty}`);
    lines.push(`   Harga satuan: ${formatRupiah(item.price)} (harga contoh)`);
    lines.push(`   Subtotal    : ${formatRupiah(item.price * item.qty)} (harga contoh)`);
    const imageUrl = publicImageUrl(item.image);
    if (imageUrl) lines.push(`   Foto produk : ${imageUrl}`);
    lines.push("");
  });

  lines.push("RINGKASAN PEMBAYARAN");
  lines.push(`Subtotal produk : ${formatRupiah(productSubtotal)} (harga contoh)`);
  lines.push("Ongkir          : Konfirmasi");
  lines.push("Pembayaran      : Konfirmasi");
  lines.push(`Total sementara : ${formatRupiah(productSubtotal)} (harga contoh; belum termasuk ongkir)`);
  lines.push("");
  lines.push("DATA PEMESAN");
  lines.push("Nama              :");
  lines.push("No. WhatsApp      :");
  lines.push("Alamat pengiriman :");
  lines.push("Catatan           :");
  lines.push("");
  lines.push("KONFIRMASI");
  lines.push("Mohon konfirmasi harga terbaru, stok, ukuran, ongkir, dan pembayaran.");
  lines.push("Gambar produk disertakan jika perangkat mendukung Web Share; tautan gambar disertakan jika tersedia.");
  return lines.join("\n");
}

async function checkoutImageFiles() {
  if (typeof File !== "function" || !navigator.share || !navigator.canShare) return [];

  const results = await Promise.allSettled(
    cart.map(async (item, index) => {
      const response = await fetch(item.image);
      if (!response.ok) throw new Error(`Gagal memuat ${item.image}`);
      const blob = await response.blob();
      const type = blob.type || "image/jpeg";
      const extension = type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg";
      const safeId = String(item.id || `produk-${index + 1}`).replace(/[^a-z0-9-]+/gi, "-");
      return new File([blob], `${safeId}.${extension}`, { type });
    })
  );

  return results
    .filter((result) => result.status === "fulfilled")
    .map((result) => result.value);
}

async function checkoutViaWhatsApp() {
  if (cart.length === 0) return;

  const message = checkoutMessage();
  const shareTitle = `Checkout Czeni Shoes — ${checkoutWhatsAppDisplay}`;

  if (navigator.share) {
    try {
      const files = await checkoutImageFiles();
      if (files.length && navigator.canShare?.({ files })) {
        await navigator.share({ title: shareTitle, text: message, files });
        return;
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      // Fall back to WhatsApp text/public image links when native image sharing is unavailable.
    }
  }

  chat(message, checkoutNumber);
}

if (checkoutButton) {
  checkoutButton.addEventListener("click", () => {
    void checkoutViaWhatsApp();
  });
}

// Collection filters + search.
const filterButtons = document.querySelectorAll(".filters button");
let activeFilter = "semua";
let searchQuery = "";

function applyFilters() {
  const query = searchQuery.trim().toLowerCase();
  document.querySelectorAll(".card").forEach((card) => {
    const matchesFilter =
      activeFilter === "semua" || card.getAttribute("data-category") === activeFilter;
    const text = (card.textContent || "").toLowerCase();
    const matchesQuery = !query || text.includes(query);
    if (card instanceof HTMLElement) card.hidden = !matchesFilter || !matchesQuery;
  });
}

function selectFilter(filter) {
  activeFilter = filter;
  filterButtons.forEach((button) => {
    const selected = button.getAttribute("data-filter") === filter;
    button.classList.toggle("active", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
  applyFilters();
}

filterButtons.forEach((button) => {
  button.addEventListener("click", () => selectFilter(button.getAttribute("data-filter") || "semua"));
});

const searchForm = document.querySelector(".search-form");
const searchInput = document.querySelector(".search-input");

if (searchInput instanceof HTMLInputElement) {
  searchInput.addEventListener("input", () => {
    searchQuery = searchInput.value;
    applyFilters();
  });
}

if (searchForm instanceof HTMLFormElement) {
  searchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    searchQuery = searchInput instanceof HTMLInputElement ? searchInput.value : "";
    selectFilter("semua");
    document.querySelector("#koleksi")?.scrollIntoView();
  });
}

// Mobile navigation.
const menu = document.querySelector(".menu");
const nav = document.querySelector("nav");
if (menu && nav) {
  menu.addEventListener("click", () => {
    const open = menu.getAttribute("aria-expanded") === "true";
    menu.setAttribute("aria-expanded", String(!open));
    nav.classList.toggle("open", !open);
  });
  nav.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      nav.classList.remove("open");
      menu.setAttribute("aria-expanded", "false");
    });
  });
}

const year = document.querySelector("#year");
if (year) year.textContent = String(new Date().getFullYear());

renderCart();
applyFilters();

// Products added from admin.html (data/products.json).
function remoteCard(item) {
  const name = escapeHtml(item.name);
  const id = escapeHtml(item.id);
  const image = escapeHtml(item.image || "");
  const category = escapeHtml(item.category || "sneakers");
  const desc = escapeHtml(item.desc || "");
  const badge = item.badge ? `<span>${escapeHtml(item.badge)}</span>` : "";
  const alt = escapeHtml(item.alt || item.name || "Produk Czeni");
  const price = Math.max(0, Number(item.price) || 0);

  return `<article class="card" data-category="${category}" data-product-id="${id}"><a class="photo" href="${image}"><img src="${image}" alt="${alt}" loading="lazy">${badge}</a><div class="product"><div><h3>${name}</h3><p>${desc}</p></div><a href="#" data-product="${name}" aria-label="Tanya ${name} via WhatsApp">↗</a></div>
<div class="product-buy">
  <span class="price">${formatRupiah(price)}</span>
  <button type="button" class="add-cart" data-id="${id}" data-name="${name}" data-price="${price}" data-image="${image}" data-category="${category}" aria-label="Tambah ${name} ke keranjang">+ Keranjang</button>
</div></article>`;
}

async function loadAdminProducts() {
  if (!productGrid) return;
  try {
    const response = await fetch("data/products.json", { cache: "no-store" });
    if (!response.ok) return;
    const items = await response.json();
    if (!Array.isArray(items)) return;
    const valid = items.filter((item) => item && item.id && item.name && item.image);
    if (!valid.length) return;
    productGrid.insertAdjacentHTML("beforeend", valid.map(remoteCard).join(""));
    applyFilters();
  } catch {
    // Dibuka tanpa server (file://): katalog tetap menampilkan produk statis.
  }
}

loadAdminProducts();
