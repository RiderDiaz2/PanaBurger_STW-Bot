/* =========================================================
   MENÚ DIGITAL: búsqueda en vivo, control segmentado con
   indicador deslizante, tarjetas de producto, carrito de
   pedido, sheet de detalle, y envío del pedido a Telegram.
   Depende de menuData.js (RESTAURANT_INFO, MENU_CATEGORIES, MENU_ITEMS).
   ========================================================= */
(function () {
  "use strict";

  /* =========================================================
     CONFIGURACIÓN DE TELEGRAM
     Reemplaza estos valores con tu bot y chat reales.
     ⚠️ Advertencia: llamar a la API de Telegram directamente desde
     el navegador expone el token a cualquiera que inspeccione el
     código. Para producción, enruta sendOrderToTelegram() a través
     de una función serverless que guarde el token en el servidor.
     ========================================================= */
  const TELEGRAM_CONFIG = {
    BOT_TOKEN: "8834044837:AAGRql_eNLuvW2Fx04muj5rPvQGaUmOkefc",
    CHAT_ID: "-1004458484097",
  };

  /* ---------- Referencias del DOM ---------- */
  const DOM = {
    name: document.getElementById("restaurant-name"),
    location: document.getElementById("restaurant-location"),
    hours: document.getElementById("opening-hours"),
    statusBadge: document.getElementById("status-badge"),
    statusText: document.getElementById("status-text"),
    tableBadge: document.getElementById("table-badge"),
    tableBadgeText: document.getElementById("table-badge-text"),

    segmented: document.getElementById("category-control"),
    menuGrid: document.getElementById("menu-grid"),

    cartBar: document.getElementById("cart-bar"),
    cartBarBtn: document.getElementById("cart-bar-btn"),
    cartCount: document.getElementById("cart-count"),
    cartTotal: document.getElementById("cart-total"),

    overlay: document.getElementById("sheet-overlay"),

    // Sheet de producto
    itemSheet: document.getElementById("item-sheet"),
    itemSheetClose: document.getElementById("item-sheet-close"),
    itemHero: document.getElementById("item-hero"),
    itemImage: document.getElementById("item-image"),
    itemFallback: document.getElementById("item-fallback"),
    itemName: document.getElementById("item-name"),
    itemRating: document.getElementById("item-rating"),
    itemPopular: document.getElementById("item-popular"),
    itemPrice: document.getElementById("item-price"),
    itemDesc: document.getElementById("item-desc"),
    itemIngredients: document.getElementById("item-ingredients"),
    itemMinus: document.getElementById("item-minus"),
    itemPlus: document.getElementById("item-plus"),
    itemQty: document.getElementById("item-qty"),
    itemNotes: document.getElementById("item-notes"),
    itemAdd: document.getElementById("item-add"),
    itemAddLabel: document.getElementById("item-add-label"),
    itemAddTotal: document.getElementById("item-add-total"),

    // Sheet del carrito
    cartSheet: document.getElementById("cart-sheet"),
    cartSheetClose: document.getElementById("cart-sheet-close"),
    tableInput: document.getElementById("table-input"),
    tableFieldLabel: document.getElementById("table-field-label"),
    cartList: document.getElementById("cart-list"),
    cartEmpty: document.getElementById("cart-empty"),
    cartNotes: document.getElementById("cart-notes"),
    cartSummaryTotal: document.getElementById("cart-summary-total"),
    sendOrderBtn: document.getElementById("send-order-btn"),
    sendOrderLabel: document.getElementById("send-order-label"),
    sendOrderTotal: document.getElementById("send-order-total"),
    sendFeedback: document.getElementById("send-feedback"),
  };

  /* ---------- Estado de la app ---------- */
  const state = {
    category: "all",
    query: "",
    activeItemId: null,
    itemQuantity: 1,
    lastFocused: null,
    openSheetEl: null,

    cart: [],              // [{ id, quantity, notes }]
    tableNumber: "",
    tableFromUrl: false,
  };

  const CATEGORY_ICONS = Object.fromEntries(
    MENU_CATEGORIES.map((category) => [category.id, category.icon])
  );

  const MAX_QUANTITY = 20;

  /* =========================================================
     UTILIDADES
     ========================================================= */
 function normalizeText(value) {
  return String(value)
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char]);
}

function formatPrice(value) {
  return `$${Number(value).toFixed(2)}`;
}

function findItem(id) {
  return MENU_ITEMS.find((item) => item.id === id) || null;
}
  /* =========================================================
     HORARIO Y ESTADO DEL NEGOCIO
     ========================================================= */
  function getRestaurantTime() {
    return new Date(
      new Date().toLocaleString("en-US", { timeZone: RESTAURANT_INFO.timezone })
    );
  }

  function getHoursFor(date) {
    return RESTAURANT_INFO.hours[date.getDay()] || null;
  }

  function toMinutes(hhmm) {
    const [hours, minutes] = hhmm.split(":").map(Number);
    return hours * 60 + minutes;
  }

  function formatTime(hhmm) {
    const [hours, minutes] = hhmm.split(":").map(Number);
    const suffix = hours >= 12 ? "PM" : "AM";
    const hour12 = hours % 12 || 12;
    return `${hour12}:${String(minutes).padStart(2, "0")} ${suffix}`;
  }

  function isOpenAt(date) {
    const hours = getHoursFor(date);
    if (!hours) return false;

    const now = date.getHours() * 60 + date.getMinutes();
    const open = toMinutes(hours.open);
    const close = toMinutes(hours.close);

    // Maneja rangos que cruzan la medianoche (ej. 18:00 → 02:00)
    return close > open
      ? now >= open && now < close
      : now >= open || now < close;
  }

  function renderHeader() {
    const today = getHoursFor(getRestaurantTime());

    DOM.name.textContent = "PanaBurger";
    DOM.location.textContent = `San Mateo, Estado Aragua 📍`;
    DOM.hours.textContent = today
      ? `Hoy ${formatTime(today.open)} – ${formatTime(today.close)}`
      : "Cerrado hoy";
  }

  function updateStatus() {
    const isOpen = isOpenAt(getRestaurantTime());
    DOM.statusBadge.classList.toggle("status-badge--open", isOpen);
    DOM.statusText.textContent = isOpen ? "Abierto Ahora" : "Cerrado";
  }

  /* =========================================================
     NÚMERO DE MESA
     ========================================================= */
  function readTableFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get("mesa");
    return raw ? raw.trim() : "";
  }

  function initTableNumber() {
    const fromUrl = readTableFromUrl();
    state.tableNumber = fromUrl;
    state.tableFromUrl = Boolean(fromUrl);
    renderTableBadge();
  }

  function renderTableBadge() {
    const hasTable = Boolean(state.tableNumber);
    DOM.tableBadge.classList.toggle("is-set", hasTable);
    DOM.tableBadgeText.textContent = hasTable
      ? `Mesa ${state.tableNumber}`
      : "Mesa no especificada";
  }

  function renderTableField() {
    DOM.tableInput.value = state.tableNumber;
    DOM.tableInput.classList.toggle("is-auto", state.tableFromUrl);
    DOM.tableFieldLabel.textContent = state.tableFromUrl
      ? "Mesa detectada automáticamente"
      : "Número de mesa";
  }

  /* =========================================================
     CONTROL SEGMENTADO DE CATEGORÍAS
     ========================================================= */
  function renderNav() {
    const buttons = MENU_CATEGORIES.map((category) => `
      <button
        type="button"
        class="segmented__btn"
        role="tab"
        data-category="${escapeHTML(category.id)}"
        aria-selected="${category.id === state.category}"
      >${escapeHTML(category.label)}</button>
    `).join("");

    DOM.segmented.innerHTML = `<span class="segmented__indicator" aria-hidden="true"></span>${buttons}`;
  }

  function updateNavState() {
    DOM.segmented.querySelectorAll(".segmented__btn").forEach((button) => {
      button.setAttribute(
        "aria-selected",
        String(button.dataset.category === state.category)
      );
    });
  }

  function moveIndicator(animate = true) {
    const indicator = DOM.segmented.querySelector(".segmented__indicator");
    const active = DOM.segmented.querySelector('.segmented__btn[aria-selected="true"]');
    if (!indicator || !active) return;

    indicator.classList.toggle("is-static", !animate);
    indicator.style.width = `${active.offsetWidth}px`;
    indicator.style.transform = `translateX(${active.offsetLeft}px)`;
  }

  function scrollActiveTabIntoView() {
    const active = DOM.segmented.querySelector('.segmented__btn[aria-selected="true"]');
    if (!active) return;

    const target = active.offsetLeft - (DOM.segmented.clientWidth - active.offsetWidth) / 2;
    DOM.segmented.scrollTo({ left: target, behavior: "smooth" });
  }

  /* =========================================================
     RENDERIZADO DEL MENÚ
     ========================================================= */
  function getVisibleItems() {
    const query = state.query.trim().toLowerCase();

    return MENU_ITEMS
      .filter((item) => {
        const inCategory = state.category === "all" || item.category === state.category;
        const matchesQuery =
          !query ||
          item.name.toLowerCase().includes(query) ||
          item.description.toLowerCase().includes(query) ||
          item.ingredients.some((ingredient) => ingredient.toLowerCase().includes(query));

        return inCategory && matchesQuery;
      })
      .sort((a, b) => Number(b.available) - Number(a.available));
  }

  function createCardHTML(item) {
    const soldOut = !item.available;
    const icon = CATEGORY_ICONS[item.category] || "🍽️";

    const popularBadge = item.popular && !soldOut
      ? `<span class="pill pill--popular">🔥 Popular</span>`
      : "";

    const soldOutBadge = soldOut
      ? `<span class="pill pill--sold-out">Agotado</span>`
      : "";

    return `
      <article class="card${soldOut ? " card--unavailable" : ""}" data-id="${escapeHTML(item.id)}">
        <div class="card__media">
          <span class="card__fallback" aria-hidden="true">${icon}</span>
          <img
            class="card__image"
            src="${escapeHTML(item.image)}"
            alt="${escapeHTML(item.name)}"
            width="800"
            height="500"
            loading="lazy"
            decoding="async"
          />
          <div class="card__badges">
            <span class="pill pill--rating">⭐ ${item.rating.toFixed(1)}</span>
            ${popularBadge}
            ${soldOutBadge}
          </div>
          <span class="pill card__price">${formatPrice(item.price)}</span>
        </div>

        <div class="card__body">
          <h3 class="card__title">${escapeHTML(item.name)}</h3>
          <p class="card__desc">${escapeHTML(item.description)}</p>
        </div>

        <button
          type="button"
          class="card__add${soldOut ? " card__add--disabled" : ""}"
          data-id="${escapeHTML(item.id)}"
          aria-label="${soldOut ? `${escapeHTML(item.name)} no está disponible` : `Añadir ${escapeHTML(item.name)} al pedido`}"
          aria-disabled="${soldOut}"
        >+</button>
      </article>
    `;
  }

  function renderMenu() {
    const items = getVisibleItems();

    if (items.length === 0) {
      const message = state.query.trim()
        ? "No encontramos productos con ese nombre."
        : "No hay productos disponibles en esta categoría.";
      DOM.menuGrid.innerHTML = `<p class="menu-empty">${message}</p>`;
      return;
    }

    DOM.menuGrid.innerHTML = items.map(createCardHTML).join("");
  }

  /* =========================================================
     SHEETS: apertura y cierre compartidos
     ========================================================= */
  function openSheet(sheetEl, focusEl) {
    state.openSheetEl = sheetEl;
    state.lastFocused = document.activeElement;

    DOM.overlay.classList.add("is-open");
    sheetEl.classList.add("is-open");
    sheetEl.setAttribute("aria-hidden", "false");
    document.body.classList.add("is-locked");

    requestAnimationFrame(() => focusEl?.focus({ preventScroll: true }));
  }

  function closeSheet() {
    const sheetEl = state.openSheetEl;
    if (!sheetEl) return;

    DOM.overlay.classList.remove("is-open");
    sheetEl.classList.remove("is-open");
    sheetEl.setAttribute("aria-hidden", "true");
    document.body.classList.remove("is-locked");
    state.openSheetEl = null;

    if (state.lastFocused && typeof state.lastFocused.focus === "function") {
      state.lastFocused.focus({ preventScroll: true });
    }
  }

  /* =========================================================
     SHEET DE DETALLE DE PRODUCTO
     ========================================================= */
  function updateItemAddUI() {
    const item = findItem(state.activeItemId);
    if (!item) return;

    DOM.itemQty.textContent = state.itemQuantity;
    DOM.itemMinus.disabled = state.itemQuantity <= 1;
    DOM.itemPlus.disabled = state.itemQuantity >= MAX_QUANTITY;

    if (item.available) {
      DOM.itemAdd.classList.remove("is-disabled");
      DOM.itemAdd.disabled = false;
      DOM.itemAddLabel.textContent = "Añadir al Pedido";
      DOM.itemAddTotal.hidden = false;
      DOM.itemAddTotal.textContent = formatPrice(item.price * state.itemQuantity);
    } else {
      DOM.itemAdd.classList.add("is-disabled");
      DOM.itemAdd.disabled = true;
      DOM.itemAddLabel.textContent = "No disponible";
      DOM.itemAddTotal.hidden = true;
    }
  }

  function bumpElement(el) {
    el.classList.remove("is-bumped");
    void el.offsetWidth; // reinicia la animación CSS
    el.classList.add("is-bumped");
  }

  function openItemSheet(itemId) {
    const item = findItem(itemId);
    if (!item) return;

    state.activeItemId = item.id;
    state.itemQuantity = 1;

    DOM.itemHero.classList.remove("sheet__hero--fallback");
    DOM.itemImage.src = item.image;
    DOM.itemImage.alt = item.name;
    DOM.itemFallback.textContent = CATEGORY_ICONS[item.category] || "🍽️";

    DOM.itemName.textContent = item.name;
    DOM.itemRating.textContent = `⭐ ${item.rating.toFixed(1)}`;
    DOM.itemPopular.hidden = !item.popular || !item.available;
    DOM.itemPrice.textContent = formatPrice(item.price);
    DOM.itemDesc.textContent = item.description;
    DOM.itemIngredients.innerHTML = item.ingredients
      .map((ingredient) => `<li class="chip">${escapeHTML(ingredient)}</li>`)
      .join("");
    DOM.itemNotes.value = "";
    DOM.itemSheet.querySelector(".sheet__body").scrollTo(0, 0);

    updateItemAddUI();
    openSheet(DOM.itemSheet, DOM.itemSheetClose);
  }

  function handleItemQuantity(delta) {
    const next = Math.min(MAX_QUANTITY, Math.max(1, state.itemQuantity + delta));
    if (next === state.itemQuantity) return;

    state.itemQuantity = next;
    updateItemAddUI();
    bumpElement(DOM.itemQty);
  }

  /* =========================================================
     CARRITO (Tu Pedido)
     ========================================================= */
  function getCartCount() {
    return state.cart.reduce((sum, entry) => sum + entry.quantity, 0);
  }

  function getCartTotal() {
    return state.cart.reduce((sum, entry) => {
      const item = findItem(entry.id);
      return item ? sum + item.price * entry.quantity : sum;
    }, 0);
  }

  function addToCart(itemId, quantity, notes) {
    const existing = state.cart.find((entry) => entry.id === itemId);

    if (existing) {
      existing.quantity = Math.min(MAX_QUANTITY, existing.quantity + quantity);
      if (notes.trim()) existing.notes = notes.trim();
    } else {
      state.cart.push({ id: itemId, quantity, notes: notes.trim() });
    }

    renderCartBar();
    bumpElement(DOM.cartCount);
  }

  function updateCartQuantity(itemId, delta) {
    const entry = state.cart.find((cartEntry) => cartEntry.id === itemId);
    if (!entry) return;

    const next = entry.quantity + delta;
    if (next <= 0) {
      state.cart = state.cart.filter((cartEntry) => cartEntry.id !== itemId);
    } else {
      entry.quantity = Math.min(MAX_QUANTITY, next);
    }

    renderCartBar();
    renderCartSheet();
  }

  function removeFromCart(itemId) {
    state.cart = state.cart.filter((entry) => entry.id !== itemId);
    renderCartBar();
    renderCartSheet();
  }

  function renderCartBar() {
    const count = getCartCount();
    const total = getCartTotal();

    DOM.cartCount.textContent = count;
    DOM.cartTotal.textContent = formatPrice(total);
    DOM.cartBar.classList.toggle("is-visible", count > 0);
    DOM.cartBar.setAttribute("aria-hidden", String(count === 0));
  }

  function createCartItemHTML(entry) {
    const item = findItem(entry.id);
    if (!item) return "";

    const lineTotal = item.price * entry.quantity;

    return `
      <li class="cart-item" data-id="${escapeHTML(item.id)}">
        <div class="cart-item__row">
          <div>
            <p class="cart-item__name">${escapeHTML(item.name)}</p>
            <p class="cart-item__unit">${formatPrice(item.price)} c/u</p>
          </div>
          <span class="cart-item__total">${formatPrice(lineTotal)}</span>
        </div>
        <div class="cart-item__controls">
          <div class="stepper stepper--sm">
            <button type="button" class="stepper__btn" data-action="decrease" data-id="${escapeHTML(item.id)}" aria-label="Quitar una unidad de ${escapeHTML(item.name)}">−</button>
            <span class="stepper__value">${entry.quantity}</span>
            <button type="button" class="stepper__btn" data-action="increase" data-id="${escapeHTML(item.id)}" aria-label="Agregar una unidad de ${escapeHTML(item.name)}">+</button>
          </div>
          <button type="button" class="cart-item__remove" data-action="remove" data-id="${escapeHTML(item.id)}" aria-label="Eliminar ${escapeHTML(item.name)} del pedido">
            🗑️ Eliminar
          </button>
        </div>
      </li>
    `;
  }

  function renderCartSheet() {
    const hasItems = state.cart.length > 0;

    DOM.cartList.innerHTML = state.cart.map(createCartItemHTML).join("");
    DOM.cartEmpty.hidden = hasItems;

    const total = getCartTotal();
    DOM.cartSummaryTotal.textContent = formatPrice(total);
    DOM.sendOrderTotal.textContent = formatPrice(total);

    DOM.sendOrderBtn.disabled = !hasItems;
    DOM.sendOrderBtn.classList.toggle("is-disabled", !hasItems);

    renderTableField();
    clearFeedback();
  }

  function openCartSheet() {
    renderCartSheet();
    openSheet(DOM.cartSheet, DOM.cartSheetClose);
    if (!state.tableNumber) {
      setTimeout(() => DOM.tableInput.focus({ preventScroll: true }), 350);
    }
  }

  /* =========================================================
     ENVÍO DEL PEDIDO A TELEGRAM
     ========================================================= */
  function clearFeedback() {
    DOM.sendFeedback.textContent = "";
    DOM.sendFeedback.classList.remove("is-error", "is-success");
  }

  function showFeedback(message, type) {
    DOM.sendFeedback.textContent = message;
    DOM.sendFeedback.classList.remove("is-error", "is-success");
    if (type) DOM.sendFeedback.classList.add(type);
  }

  function setSending(isSending) {
    DOM.sendOrderBtn.classList.toggle("is-loading", isSending);
    DOM.sendOrderBtn.disabled = isSending;
    DOM.sendOrderLabel.textContent = isSending ? "Enviando..." : "Enviar a Mesa";
  }

  function buildTelegramMessage() {
    const lines = [];
    lines.push("🍽️ <b>Nuevo pedido — PanaBurger</b>");
    lines.push(`🪑 Mesa: ${escapeHTML(state.tableNumber)}`);
    lines.push("");

    state.cart.forEach((entry) => {
      const item = findItem(entry.id);
      if (!item) return;
      lines.push(`• ${entry.quantity}x ${escapeHTML(item.name)} — ${formatPrice(item.price * entry.quantity)}`);
      if (entry.notes) lines.push(`   📝 ${escapeHTML(entry.notes)}`);
    });

    lines.push("");
    lines.push(`<b>Total: ${formatPrice(getCartTotal())}</b>`);

    const generalNotes = DOM.cartNotes.value.trim();
    if (generalNotes) {
      lines.push("");
      lines.push(`💬 Notas: ${escapeHTML(generalNotes)}`);
    }

    lines.push("");
    lines.push(`🕒 ${new Date().toLocaleString("es-ES")}`);

    return lines.join("\n");
  }

  async function sendOrderToTelegram() {
    if (state.cart.length === 0) return;

    if (!state.tableNumber.trim()) {
      showFeedback("Ingresa el número de mesa antes de enviar tu pedido.", "is-error");
      DOM.tableInput.focus({ preventScroll: true });
      return;
    }

    setSending(true);
    clearFeedback();

    const message = buildTelegramMessage();

    try {
      const response = await fetch(
        `https://api.telegram.org/bot${TELEGRAM_CONFIG.BOT_TOKEN}/sendMessage`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: TELEGRAM_CONFIG.CHAT_ID,
            text: message,
            parse_mode: "HTML",
          }),
        }
      );

      const data = await response.json();
      if (!response.ok || !data.ok) {
        throw new Error(data.description || "Error de la API de Telegram");
      }

      handleOrderSuccess();
    } catch (error) {
      console.error("No se pudo enviar el pedido a Telegram:", error);
      showFeedback("No pudimos enviar tu pedido. Intenta de nuevo o avisa a un mesero.", "is-error");
    } finally {
      setSending(false);
    }
  }

  function handleOrderSuccess() {
    state.cart = [];
    DOM.cartNotes.value = "";
    renderCartBar();
    renderCartSheet();
    showFeedback("¡Pedido enviado! Tu mesero lo recibirá en breve. 🎉", "is-success");
  }

  /* =========================================================
     MANEJADORES DE EVENTOS
     ========================================================= */
  function handleCategoryClick(event) {
    const button = event.target.closest(".segmented__btn");
    if (!button) return;

    const { category } = button.dataset;
    if (category === state.category) return;

    state.category = category;
    updateNavState();
    moveIndicator(true);
    scrollActiveTabIntoView();
    renderMenu();
  }

  function handleGridClick(event) {
    const addButton = event.target.closest(".card__add");
    if (addButton) {
      event.stopPropagation();
      const item = findItem(addButton.dataset.id);
      if (item && item.available) {
        addToCart(item.id, 1, "");
      }
      return;
    }

    const card = event.target.closest(".card");
    if (card) openItemSheet(card.dataset.id);
  }

  function handleImageError(event) {
    if (event.target.tagName !== "IMG") return;
    const media = event.target.closest(".card__media");
    if (media) media.classList.add("card__media--fallback");
  }

  function handleCartListClick(event) {
    const button = event.target.closest("button[data-action]");
    if (!button) return;

    const { action, id } = button.dataset;
    if (action === "increase") updateCartQuantity(id, 1);
    if (action === "decrease") updateCartQuantity(id, -1);
    if (action === "remove") removeFromCart(id);
  }

  function handleTableInput() {
    state.tableNumber = DOM.tableInput.value.trim();
    state.tableFromUrl = false;
    renderTableField();
    renderTableBadge();
    clearFeedback();
  }

  function handleKeydown(event) {
    if (event.key === "Escape") closeSheet();
  }

  function bindEvents() {
    DOM.segmented.addEventListener("click", handleCategoryClick);
    DOM.menuGrid.addEventListener("click", handleGridClick);
    DOM.menuGrid.addEventListener("error", handleImageError, true);

    DOM.overlay.addEventListener("click", closeSheet);
    document.addEventListener("keydown", handleKeydown);
    window.addEventListener("resize", () => moveIndicator(false));

    // Sheet de producto
    DOM.itemSheetClose.addEventListener("click", closeSheet);
    DOM.itemMinus.addEventListener("click", () => handleItemQuantity(-1));
    DOM.itemPlus.addEventListener("click", () => handleItemQuantity(1));
    DOM.itemImage.addEventListener("error", () =>
      DOM.itemHero.classList.add("sheet__hero--fallback")
    );
    DOM.itemAdd.addEventListener("click", () => {
      const item = findItem(state.activeItemId);
      if (!item || !item.available) return;

      addToCart(item.id, state.itemQuantity, DOM.itemNotes.value);
      closeSheet();
    });

    // Barra y sheet del carrito
    DOM.cartBarBtn.addEventListener("click", openCartSheet);
    DOM.tableBadge.addEventListener("click", openCartSheet);
    DOM.cartSheetClose.addEventListener("click", closeSheet);
    DOM.cartList.addEventListener("click", handleCartListClick);
    DOM.tableInput.addEventListener("input", handleTableInput);
    DOM.sendOrderBtn.addEventListener("click", sendOrderToTelegram);
  }

  /* =========================================================
     INICIALIZACIÓN
     ========================================================= */
  function init() {
    initTableNumber();
    renderHeader();
    updateStatus();
    renderNav();
    renderMenu();
    renderCartBar();
    moveIndicator(false);
    bindEvents();

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => moveIndicator(false));
    }

    setInterval(() => {
      renderHeader();
      updateStatus();
    }, 60 * 1000);
  }

  init();
})();

  function buildTelegramMessage() {
    const lines = [];
    lines.push("🍽️ <b>Nuevo pedido — PanaBurger</b>");
    lines.push(`🪑 Mesa: ${escapeHTML(state.tableNumber)}`);
    lines.push("");

    state.cart.forEach((entry) => {
      const item = findItem(entry.id);
      if (!item) return;
      const notes = entry.notes ? ` <i>(${escapeHTML(entry.notes)})</i>` : "";
      lines.push(`• <b>${entry.quantity}x</b> ${escapeHTML(item.name)}${notes} — ${formatPrice(item.price * entry.quantity)}`);
    });

    lines.push("");
    if (DOM.cartNotes.value.trim()) {
      lines.push(`📝 <b>Notas adicionales:</b> ${escapeHTML(DOM.cartNotes.value.trim())}`);
      lines.push("");
    }
    lines.push(`💰 <b>Total: ${formatPrice(getCartTotal())}</b>`);

    return lines.join("\n");
  }