const socket = io();

// ============================================================================
// ESTADO GLOBAL DE LA APLICACIÓN
// ============================================================================
const state = {
  token: localStorage.getItem('pos_mat_token') || '',
  user: null,
  activeView: 'pos',
  materiales: [],
  clientes: [],
  ventas: [],
  dashboard: null,
  corteActual: null,
  historialCortes: [],

  // Estado del carrito POS
  cart: [],
  posSearch: '',
  posCategory: 'TODOS',
  deliveryMode: 'MOSTRADOR',
  discountPct: 0,
  applyIva: true,

  // Estado del modal de cobro
  checkoutMethod: 'EFECTIVO',
  convertingQuote: null,
};

const VIEW_META = {
  pos: {
    title: 'Punto de Venta',
    subtitle: 'Venta de materiales en mostrador y entregas a obra',
  },
  dashboard: {
    title: 'Dashboard y Reportes',
    subtitle: 'Indicadores ejecutivos, ventas de los últimos 7 días y alertas',
  },
  ventas: {
    title: 'Ventas y Cotizaciones',
    subtitle: 'Historial de folios, reimpresión de tickets y cancelaciones',
  },
  inventario: {
    title: 'Inventario de Materiales',
    subtitle: 'Control de existencias, precios de venta y entradas de proveedor',
  },
  clientes: {
    title: 'Clientes y Crédito',
    subtitle: 'Directorio de contratistas, líneas de crédito y abonos',
  },
  corte: {
    title: 'Corte de Caja',
    subtitle: 'Resumen de ingresos del turno actual y cierre de arqueo',
  },
};

const $ = (id) => document.getElementById(id);

function fmtMoney(n) {
  return (
    '$' +
    Number(n || 0).toLocaleString('es-MX', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

function fmtDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function showToast(message, type = 'success') {
  const wrap = $('toast-container');
  const el = document.createElement('div');
  el.className = `toast is-${type}`;
  const icon =
    type === 'error' ? 'ri-error-warning-fill' : 'ri-checkbox-circle-fill';
  el.innerHTML = `<i class="${icon}"></i><span>${message}</span>`;
  wrap.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 3600);
}

async function apiFetch(url, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }
  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && url !== '/api/auth/login') {
    cerrarSesionLocal();
    throw new Error(data.error || 'Sesión expirada');
  }
  if (!res.ok) {
    throw new Error(data.error || 'Error en la operación');
  }
  return data;
}

// ============================================================================
// 1. AUTENTICACIÓN Y ARRANQUE
// ============================================================================
function mostrarLogin() {
  $('login-screen').classList.remove('hidden');
  $('app-shell').classList.add('hidden');
  $('login-error').classList.add('hidden');
}

function mostrarApp() {
  $('login-screen').classList.add('hidden');
  $('app-shell').classList.remove('hidden');

  if (state.user) {
    $('user-name').textContent = state.user.nombre;
    $('user-role').textContent = state.user.rol;
    const iniciales = state.user.nombre
      .split(' ')
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase();
    $('user-avatar').textContent = iniciales || 'US';
  }
}

function cerrarSesionLocal() {
  state.token = '';
  state.user = null;
  localStorage.removeItem('pos_mat_token');
  mostrarLogin();
}

async function cargarBootstrap() {
  const data = await apiFetch('/api/bootstrap');
  state.user = data.user;
  aplicarDatosGlobales(data);
  mostrarApp();
}

function aplicarDatosGlobales(payload) {
  if (payload.materiales) state.materiales = payload.materiales;
  if (payload.clientes) state.clientes = payload.clientes;
  if (payload.ventas) state.ventas = payload.ventas;
  if (payload.dashboard) state.dashboard = payload.dashboard;
  if (payload.corteActual) state.corteActual = payload.corteActual;
  if (payload.historialCortes) state.historialCortes = payload.historialCortes;

  sincronizarCarrito();
  renderClientesSelect();
  renderCatalogoPOS();
  renderCarritoPOS();
  renderDashboard();
  renderHistorialVentas();
  renderInventario();
  renderClientesGrid();
  renderCorteCaja();

  const alertas = state.dashboard?.kpis?.stockBajoCount || 0;
  const badge = $('nav-badge-stock');
  if (alertas > 0) {
    badge.textContent = alertas;
    badge.classList.remove('hidden');
  } else {
    badge.classList.add('hidden');
  }

  if (state.corteActual) {
    $('topbar-turno-text').textContent = `Turno ${state.corteActual.folio_corte}`;
  }
}

async function iniciarApp() {
  iniciarReloj();
  if (!state.token) {
    mostrarLogin();
    return;
  }
  try {
    await cargarBootstrap();
  } catch (err) {
    cerrarSesionLocal();
  }
}

function iniciarReloj() {
  const actualizar = () => {
    const ahora = new Date();
    $('live-clock').textContent = ahora.toLocaleTimeString('es-MX', {
      hour12: false,
    });
  };
  actualizar();
  setInterval(actualizar, 1000);
}

// ============================================================================
// 2. NAVEGACIÓN ENTRE VISTAS
// ============================================================================
function cambiarVista(viewName) {
  state.activeView = viewName;

  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === viewName);
  });

  document.querySelectorAll('.view-section').forEach((sec) => {
    sec.classList.toggle('active', sec.id === `view-${viewName}`);
  });

  const meta = VIEW_META[viewName] || VIEW_META.pos;
  $('view-title').textContent = meta.title;
  $('view-subtitle').textContent = meta.subtitle;
}

// ============================================================================
// 3. VISTA 1: PUNTO DE VENTA (CATÁLOGO Y CARRITO)
// ============================================================================
function renderClientesSelect() {
  const sel = $('pos-client-select');
  const prev = sel.value;
  sel.innerHTML = '';

  state.clientes.forEach((c) => {
    const opt = document.createElement('option');
    opt.value = c.id;
    const creditoInfo =
      c.limite_credito > 0
        ? ` (Créd. disp: ${fmtMoney(Math.max(0, c.limite_credito - c.saldo_pendiente))})`
        : '';
    opt.textContent = `${c.nombre}${creditoInfo}`;
    sel.appendChild(opt);
  });

  if (prev && state.clientes.some((c) => String(c.id) === String(prev))) {
    sel.value = prev;
  }
}

function obtenerCantidadEnCarrito(id) {
  const item = state.cart.find((i) => String(i.id) === String(id));
  return item ? item.cantidad : 0;
}

function sincronizarCarrito() {
  state.cart = state.cart
    .map((item) => {
      const m = state.materiales.find((x) => String(x.id) === String(item.id));
      if (!m) return null;
      return {
        ...m,
        cantidad: Math.min(item.cantidad, Math.max(1, m.stock || item.cantidad)),
      };
    })
    .filter(Boolean);
}

function renderCatalogoPOS() {
  const grid = $('pos-materials-grid');
  const q = state.posSearch.trim().toLowerCase();

  const filtrados = state.materiales.filter((m) => {
    const matchCat =
      state.posCategory === 'TODOS' || m.categoria === state.posCategory;
    const matchText =
      !q ||
      m.nombre.toLowerCase().includes(q) ||
      m.sku.toLowerCase().includes(q) ||
      m.categoria.toLowerCase().includes(q) ||
      (m.unidad || '').toLowerCase().includes(q);
    return matchCat && matchText;
  });

  $('pos-catalog-count').textContent = `${filtrados.length} materiales`;
  grid.innerHTML = '';

  if (filtrados.length === 0) {
    grid.innerHTML = `<div class="cart-empty" style="grid-column:1/-1;"><i class="ri-search-eye-line"></i><p>No se encontraron materiales con ese filtro.</p></div>`;
    return;
  }

  filtrados.forEach((m) => {
    const qty = obtenerCantidadEnCarrito(m.id);
    const sinStock = Number(m.stock) <= 0;
    const stockBajo = Number(m.stock) <= Number(m.stock_minimo);
    const badgeClass = sinStock
      ? 'badge-danger'
      : stockBajo
        ? 'badge-warning'
        : 'badge-success';

    const card = document.createElement('article');
    card.className = `mat-card ${qty > 0 ? 'in-cart' : ''} ${sinStock ? 'out-of-stock' : ''}`;
    card.innerHTML = `
      ${qty > 0 ? `<span class="mat-qty-badge">${qty}</span>` : ''}
      <div>
        <div class="mat-card-top">
          <div class="mat-icon"><i class="${m.icono || 'ri-building-4-line'}"></i></div>
          <span class="mat-sku">${m.sku}</span>
        </div>
        <h4 class="mat-title" style="margin-top:0.5rem;">${m.nombre}</h4>
      </div>
      <div>
        <div class="mat-meta-row" style="margin-bottom:0.45rem;">
          <span>${m.unidad}</span>
          <span class="badge ${badgeClass}">Stock: ${m.stock}</span>
        </div>
        <div class="mat-foot">
          <span class="mat-price">${fmtMoney(m.precio_venta)}</span>
          <span class="mat-add-pill"><i class="ri-add-line"></i></span>
        </div>
      </div>
    `;

    if (!sinStock) {
      card.addEventListener('click', () => agregarAlCarrito(m, 1));
    }
    grid.appendChild(card);
  });
}

function agregarAlCarrito(material, delta) {
  const idx = state.cart.findIndex((i) => String(i.id) === String(material.id));
  if (idx !== -1) {
    const nueva = state.cart[idx].cantidad + delta;
    if (nueva <= 0) {
      state.cart.splice(idx, 1);
    } else if (nueva > material.stock) {
      showToast(`Stock máximo alcanzado (${material.stock} ${material.unidad})`, 'error');
      return;
    } else {
      state.cart[idx].cantidad = nueva;
    }
  } else if (delta > 0) {
    if (material.stock < 1) {
      showToast('Material sin existencias en patio', 'error');
      return;
    }
    state.cart.push({ ...material, cantidad: 1 });
  }
  renderCatalogoPOS();
  renderCarritoPOS();
}

function fijarCantidadCarrito(materialId, valor) {
  const idx = state.cart.findIndex((i) => String(i.id) === String(materialId));
  if (idx === -1) return;
  const num = Number(valor);
  if (isNaN(num) || num <= 0) {
    state.cart.splice(idx, 1);
  } else if (num > state.cart[idx].stock) {
    showToast(`Stock disponible: ${state.cart[idx].stock}`, 'error');
    state.cart[idx].cantidad = state.cart[idx].stock;
  } else {
    state.cart[idx].cantidad = num;
  }
  renderCatalogoPOS();
  renderCarritoPOS();
}

function calcularTotalesOrden() {
  const subtotal = Number(
    state.cart
      .reduce((acc, it) => acc + Number(it.precio_venta) * Number(it.cantidad), 0)
      .toFixed(2)
  );
  const descPct = Math.min(50, Math.max(0, Number(state.discountPct) || 0));
  const descuento = Number(((subtotal * descPct) / 100).toFixed(2));
  const base = Number((subtotal - descuento).toFixed(2));
  const iva = state.applyIva ? Number((base * 0.16).toFixed(2)) : 0;
  const flete =
    state.deliveryMode === 'ENTREGA_OBRA'
      ? Math.max(0, Number($('pos-flete-amount').value) || 0)
      : 0;
  const total = Number((base + iva + flete).toFixed(2));
  return { subtotal, descPct, descuento, iva, flete, total };
}

function renderCarritoPOS() {
  const list = $('pos-cart-list');
  const totals = calcularTotalesOrden();

  $('cart-items-count').textContent = `${state.cart.length} ${
    state.cart.length === 1 ? 'concepto' : 'conceptos'
  }`;

  $('pos-subtotal').textContent = fmtMoney(totals.subtotal);
  $('pos-iva-val').textContent = fmtMoney(totals.iva);
  $('pos-grand-total').textContent = fmtMoney(totals.total);

  if (totals.descuento > 0) {
    $('pos-discount-line').classList.remove('hidden');
    $('pos-discount-val').textContent = `-${fmtMoney(totals.descuento)} (${totals.descPct}%)`;
  } else {
    $('pos-discount-line').classList.add('hidden');
  }

  if (totals.flete > 0 && state.cart.length > 0) {
    $('pos-flete-line').classList.remove('hidden');
    $('pos-flete-val').textContent = fmtMoney(totals.flete);
  } else {
    $('pos-flete-line').classList.add('hidden');
  }

  const vacio = state.cart.length === 0;
  $('btn-open-checkout').disabled = vacio;
  $('btn-save-quote').disabled = vacio;
  $('btn-cancel-order').disabled = vacio;

  if (vacio) {
    list.innerHTML = `
      <div class="cart-empty">
        <i class="ri-inbox-archive-line"></i>
        <p>Orden sin materiales</p>
        <span>Selecciona cemento, varilla o bloques del catálogo.</span>
      </div>
    `;
    return;
  }

  list.innerHTML = '';
  state.cart.forEach((it) => {
    const row = document.createElement('div');
    row.className = 'cart-row';
    const sub = it.precio_venta * it.cantidad;
    row.innerHTML = `
      <div class="cart-row-info">
        <strong title="${it.nombre}">${it.nombre}</strong>
        <small>${fmtMoney(it.precio_venta)} / ${it.unidad}</small>
      </div>
      <div class="cart-row-controls">
        <div class="qty-box">
          <button type="button" class="btn-dec"><i class="ri-subtract-line"></i></button>
          <input type="number" class="qty-input" value="${it.cantidad}" min="1" max="${it.stock}" />
          <button type="button" class="btn-inc"><i class="ri-add-line"></i></button>
        </div>
        <span class="cart-row-sub">${fmtMoney(sub)}</span>
      </div>
    `;
    row.querySelector('.btn-dec').addEventListener('click', () => agregarAlCarrito(it, -1));
    row.querySelector('.btn-inc').addEventListener('click', () => agregarAlCarrito(it, 1));
    row.querySelector('.qty-input').addEventListener('change', (e) => {
      fijarCantidadCarrito(it.id, e.target.value);
    });
    list.appendChild(row);
  });
}

function limpiarOrdenPOS() {
  state.cart = [];
  state.discountPct = 0;
  $('pos-discount-pct').value = '0';
  $('pos-delivery-address').value = '';
  renderCatalogoPOS();
  renderCarritoPOS();
}

// ============================================================================
// 4. MODAL DE COBRO Y TICKET IMPRIMIBLE
// ============================================================================
function abrirModalCobro(cotizacionAConvertir = null) {
  state.convertingQuote = cotizacionAConvertir;
  state.checkoutMethod = 'EFECTIVO';
  $('cobro-error').classList.add('hidden');
  $('cobro-notas').value = '';

  let clienteNombre = 'Público en General';
  let entregaTexto = 'Mostrador';
  let articulosTexto = '';
  let totalCobrar = 0;

  if (cotizacionAConvertir) {
    $('cobro-modal-title').textContent = `Convertir ${cotizacionAConvertir.folio} a Venta`;
    $('cobro-modal-sub').textContent =
      'Se descontará el inventario y se emitirá un folio de venta oficial.';
    clienteNombre = cotizacionAConvertir.cliente_nombre;
    entregaTexto =
      cotizacionAConvertir.tipo_entrega === 'ENTREGA_OBRA'
        ? `Obra: ${cotizacionAConvertir.direccion_entrega || 'A domicilio'}`
        : 'Mostrador';
    articulosTexto = `${cotizacionAConvertir.items.length} conceptos`;
    totalCobrar = Number(cotizacionAConvertir.total);
  } else {
    const cli =
      state.clientes.find((c) => String(c.id) === String($('pos-client-select').value)) ||
      state.clientes[0];
    const totals = calcularTotalesOrden();
    $('cobro-modal-title').textContent = 'Finalizar Venta en Caja';
    $('cobro-modal-sub').textContent =
      'Selecciona el método de pago y verifica el cambio a entregar.';
    clienteNombre = cli ? cli.nombre : 'Público en General';
    entregaTexto =
      state.deliveryMode === 'ENTREGA_OBRA'
        ? `Entrega a Obra (Flete ${fmtMoney(totals.flete)})`
        : 'Mostrador';
    articulosTexto = `${state.cart.length} conceptos`;
    totalCobrar = totals.total;
  }

  $('cobro-cliente').textContent = clienteNombre;
  $('cobro-entrega').textContent = entregaTexto;
  $('cobro-articulos').textContent = articulosTexto;
  $('cobro-total').textContent = fmtMoney(totalCobrar);
  $('cobro-total').dataset.raw = String(totalCobrar);

  $('cobro-efectivo-input').value = '';
  seleccionarMetodoPago('EFECTIVO');
  abrirModal('modal-cobro');
  setTimeout(() => $('cobro-efectivo-input').focus(), 60);
}

function seleccionarMetodoPago(metodo) {
  state.checkoutMethod = metodo;
  document.querySelectorAll('.pay-method-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.method === metodo);
  });

  $('pay-panel-efectivo').classList.toggle('hidden', metodo !== 'EFECTIVO');
  $('pay-panel-digital').classList.toggle(
    'hidden',
    metodo !== 'TARJETA' && metodo !== 'TRANSFERENCIA'
  );
  $('pay-panel-credito').classList.toggle('hidden', metodo !== 'CREDITO');

  const total = Number($('cobro-total').dataset.raw || 0);

  if (metodo === 'EFECTIVO') {
    actualizarCambioCobro();
  } else if (metodo === 'TARJETA' || metodo === 'TRANSFERENCIA') {
    $('pay-digital-title').textContent =
      metodo === 'TARJETA'
        ? 'Cobro con Terminal Bancaria (Débito / Crédito)'
        : 'Cobro por Transferencia Bancaria (SPEI)';
    $('pay-digital-desc').textContent = `Monto exacto a confirmar: ${fmtMoney(total)}.`;
    $('btn-confirm-sale').disabled = false;
  } else if (metodo === 'CREDITO') {
    const cliId = state.convertingQuote
      ? state.convertingQuote.cliente_id
      : $('pos-client-select').value;
    const cli = state.clientes.find((c) => String(c.id) === String(cliId));
    const limite = Number(cli?.limite_credito || 0);
    const pendiente = Number(cli?.saldo_pendiente || 0);
    const disponible = Number(Math.max(0, limite - pendiente).toFixed(2));

    if (limite <= 0) {
      $('credito-status-title').textContent = 'Sin Línea de Crédito';
      $('credito-status-desc').textContent =
        'Este cliente solo opera de contado. Elige otro cliente o método de pago.';
      $('btn-confirm-sale').disabled = true;
    } else if (total > disponible) {
      $('credito-status-title').textContent = 'Crédito Disponible Insuficiente';
      $('credito-status-desc').textContent = `Disponible: ${fmtMoney(disponible)} | Requerido: ${fmtMoney(total)}.`;
      $('btn-confirm-sale').disabled = true;
    } else {
      $('credito-status-title').textContent = `Crédito Autorizado — ${cli.nombre}`;
      $('credito-status-desc').textContent = `Disponible actual: ${fmtMoney(disponible)} | Nuevo saldo tras venta: ${fmtMoney(pendiente + total)}.`;
      $('btn-confirm-sale').disabled = false;
    }
  }
}

function actualizarCambioCobro() {
  if (state.checkoutMethod !== 'EFECTIVO') return;
  const total = Number($('cobro-total').dataset.raw || 0);
  const raw = $('cobro-efectivo-input').value;
  const recibido = raw === '' ? 0 : Number(raw);

  const box = $('cobro-change-box');
  if (isNaN(recibido) || recibido < total) {
    const falta = Math.max(0, total - (isNaN(recibido) ? 0 : recibido));
    box.classList.add('is-insufficient');
    $('cobro-change-label').textContent = 'EFECTIVO INSUFICIENTE';
    $('cobro-change-val').textContent = `Faltan ${fmtMoney(falta)}`;
    $('btn-confirm-sale').disabled = true;
  } else {
    const cambio = Number((recibido - total).toFixed(2));
    box.classList.remove('is-insufficient');
    $('cobro-change-label').textContent = 'CAMBIO A DEVOLVER';
    $('cobro-change-val').textContent = fmtMoney(cambio);
    $('btn-confirm-sale').disabled = false;
  }
}

async function confirmarOperacionCaja() {
  $('cobro-error').classList.add('hidden');
  const efectivo = Number($('cobro-efectivo-input').value || 0);

  try {
    let res;
    if (state.convertingQuote) {
      res = await apiFetch(`/api/ventas/${state.convertingQuote.id}/convertir`, {
        method: 'POST',
        body: JSON.stringify({
          metodo_pago: state.checkoutMethod,
          efectivo_recibido: efectivo,
        }),
      });
      showToast(`Cotización convertida a venta ${res.venta.folio}`);
    } else {
      const payload = {
        tipo_documento: 'VENTA',
        cliente_id: $('pos-client-select').value,
        items: state.cart.map((it) => ({
          material_id: it.id,
          sku: it.sku,
          cantidad: it.cantidad,
        })),
        descuento_pct: Number($('pos-discount-pct').value || 0),
        iva_aplicado: $('pos-iva-toggle').checked,
        flete_monto: Number($('pos-flete-amount').value || 0),
        metodo_pago: state.checkoutMethod,
        efectivo_recibido: efectivo,
        tipo_entrega: state.deliveryMode,
        direccion_entrega: $('pos-delivery-address').value.trim(),
        notas: $('cobro-notas').value.trim(),
      };
      res = await apiFetch('/api/ventas', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      limpiarOrdenPOS();
      showToast(`Venta ${res.venta.folio} completada con éxito`);
    }

    cerrarModal('modal-cobro');
    mostrarTicketVenta(res.venta);
  } catch (err) {
    $('cobro-error').textContent = err.message;
    $('cobro-error').classList.remove('hidden');
  }
}

async function guardarCotizacion() {
  if (state.cart.length === 0) return;
  try {
    const payload = {
      tipo_documento: 'COTIZACION',
      cliente_id: $('pos-client-select').value,
      items: state.cart.map((it) => ({
        material_id: it.id,
        sku: it.sku,
        cantidad: it.cantidad,
      })),
      descuento_pct: Number($('pos-discount-pct').value || 0),
      iva_aplicado: $('pos-iva-toggle').checked,
      flete_monto: Number($('pos-flete-amount').value || 0),
      tipo_entrega: state.deliveryMode,
      direccion_entrega: $('pos-delivery-address').value.trim(),
      notas: 'Cotización sujeta a disponibilidad. Vigencia 7 días.',
    };
    const res = await apiFetch('/api/ventas', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    limpiarOrdenPOS();
    showToast(`Cotización ${res.venta.folio} guardada`);
    mostrarTicketVenta(res.venta);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function mostrarTicketVenta(venta) {
  const esCot = venta.tipo_documento === 'COTIZACION';
  const filas = (venta.items || [])
    .map(
      (it) => `
      <tr>
        <td>${it.cantidad} ${it.unidad || ''}</td>
        <td>${it.nombre}</td>
        <td class="num">${fmtMoney(it.subtotal)}</td>
      </tr>
    `
    )
    .join('');

  $('ticket-printable').innerHTML = `
    <div class="ticket-header">
      <h4>MATERIALES EL ROBLE S.A.</h4>
      <p>Casa de Materiales para la Construcción</p>
      <p>RFC: MRO180420KL9 · Sucursal Matriz</p>
      <p><strong>${esCot ? 'COTIZACIÓN DE MATERIALES' : 'COMPROBANTE DE VENTA'}</strong></p>
    </div>

    <div class="ticket-meta">
      <div><strong>Folio:</strong> ${venta.folio}</div>
      <div><strong>Fecha:</strong> ${fmtDateTime(venta.fecha)}</div>
      <div><strong>Cliente:</strong> ${venta.cliente_nombre}</div>
      <div><strong>Atendió:</strong> ${venta.cajero_nombre}</div>
      <div><strong>Entrega:</strong> ${
        venta.tipo_entrega === 'ENTREGA_OBRA'
          ? `Obra (${venta.direccion_entrega || 'Domicilio'})`
          : 'En Mostrador / Patio'
      }</div>
      <div><strong>Estado:</strong> ${venta.estado}</div>
    </div>

    <table class="ticket-table">
      <thead>
        <tr>
          <th>Cant.</th>
          <th>Material</th>
          <th class="num">Importe</th>
        </tr>
      </thead>
      <tbody>${filas}</tbody>
    </table>

    <div class="ticket-totals">
      <div><span>Subtotal:</span><span>${fmtMoney(venta.subtotal)}</span></div>
      ${
        venta.descuento_monto > 0
          ? `<div><span>Descuento (${venta.descuento_pct}%):</span><span>-${fmtMoney(venta.descuento_monto)}</span></div>`
          : ''
      }
      ${
        venta.iva_monto > 0
          ? `<div><span>IVA (16%):</span><span>${fmtMoney(venta.iva_monto)}</span></div>`
          : ''
      }
      ${
        venta.flete_monto > 0
          ? `<div><span>Flete a Obra:</span><span>${fmtMoney(venta.flete_monto)}</span></div>`
          : ''
      }
      <div class="ticket-grand"><span>TOTAL:</span><span>${fmtMoney(venta.total)}</span></div>
      ${
        !esCot
          ? `<div><span>Método de Pago:</span><span>${venta.metodo_pago}</span></div>`
          : ''
      }
      ${
        venta.metodo_pago === 'EFECTIVO' && !esCot
          ? `<div><span>Efectivo Recibido:</span><span>${fmtMoney(venta.efectivo_recibido)}</span></div>
             <div><span><strong>Cambio Entregado:</strong></span><span><strong>${fmtMoney(venta.cambio)}</strong></span></div>`
          : ''
      }
    </div>

    ${venta.notas ? `<p style="font-size:0.68rem;"><strong>Nota:</strong> ${venta.notas}</p>` : ''}

    <div class="ticket-footer">
      <p>¡Gracias por construir con Materiales El Roble!</p>
      <p>Revise su mercancía al salir de patio.</p>
    </div>
  `;

  abrirModal('modal-ticket');
}

// ============================================================================
// 5. VISTA 2: DASHBOARD Y REPORTES
// ============================================================================
function renderDashboard() {
  const d = state.dashboard;
  if (!d) return;

  $('kpi-hoy').textContent = fmtMoney(d.kpis.ingresosHoy);
  $('kpi-hoy-ops').textContent = `${d.kpis.operacionesHoy} ventas hoy`;
  $('kpi-7dias').textContent = fmtMoney(d.kpis.ingresos7Dias);
  $('kpi-7dias-ops').textContent = `${d.kpis.operaciones7Dias} ventas cerradas`;
  $('kpi-ticket').textContent = fmtMoney(d.kpis.ticketPromedio);
  $('kpi-cotizaciones').textContent = `${d.kpis.cotizacionesPendientes} cotizaciones pendientes`;
  $('kpi-cobrar').textContent = fmtMoney(d.kpis.cuentasPorCobrar);
  $('kpi-stock-bajo').textContent = `${d.kpis.stockBajoCount} materiales con stock bajo`;

  // Gráfica 7 días
  const chart = $('chart-7dias');
  const maxDia = Math.max(...d.serie7Dias.map((x) => x.total), 1);
  chart.innerHTML = d.serie7Dias
    .map((item) => {
      const pct = Math.max(4, Math.round((item.total / maxDia) * 100));
      const corto =
        item.total >= 1000
          ? `$${(item.total / 1000).toFixed(1)}k`
          : `$${item.total.toFixed(0)}`;
      return `
        <div class="bar-col" title="${item.fecha}: ${fmtMoney(item.total)} (${item.operaciones} ops)">
          <span class="bar-value">${corto}</span>
          <div class="bar-track">
            <div class="bar-fill" style="height:${pct}%"></div>
          </div>
          <span class="bar-label">${item.etiqueta}</span>
        </div>
      `;
    })
    .join('');

  // Métodos de pago
  const metodosWrap = $('chart-metodos');
  const totalMetodos =
    Object.values(d.porMetodoPago).reduce((a, b) => a + b, 0) || 1;
  const etiquetas = {
    EFECTIVO: { label: 'Efectivo', color: '#10b981' },
    TRANSFERENCIA: { label: 'Transferencia SPEI', color: '#3b82f6' },
    TARJETA: { label: 'Tarjeta Débito / Crédito', color: '#f97316' },
    CREDITO: { label: 'Crédito a Contratistas', color: '#f59e0b' },
  };
  metodosWrap.innerHTML = Object.entries(d.porMetodoPago)
    .map(([key, val]) => {
      const pct = Math.round((val / totalMetodos) * 100);
      const cfg = etiquetas[key] || { label: key, color: '#f97316' };
      return `
        <div class="breakdown-item">
          <div class="breakdown-head">
            <span>${cfg.label} (${pct}%)</span>
            <strong>${fmtMoney(val)}</strong>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${pct}%;background:${cfg.color}"></div>
          </div>
        </div>
      `;
    })
    .join('');

  // Top materiales
  const topBody = $('dash-top-body');
  topBody.innerHTML = d.topMateriales
    .map(
      (m) => `
      <tr>
        <td class="mono">${m.sku}</td>
        <td><strong>${m.nombre}</strong></td>
        <td class="col-right mono">${m.cantidad} ${m.unidad}</td>
        <td class="col-right mono text-emerald"><strong>${fmtMoney(m.ingresos)}</strong></td>
      </tr>
    `
    )
    .join('');

  // Alertas de stock bajo
  const alertsWrap = $('dash-alerts-list');
  if (d.alertasStock.length === 0) {
    alertsWrap.innerHTML = `<div class="cart-empty"><i class="ri-checkbox-circle-line"></i><p>Todo el inventario está en niveles óptimos.</p></div>`;
  } else {
    alertsWrap.innerHTML = '';
    d.alertasStock.forEach((m) => {
      const row = document.createElement('div');
      row.className = 'alert-row';
      row.innerHTML = `
        <div>
          <strong>${m.nombre}</strong>
          <small>Stock: ${m.stock} ${m.unidad} (Mínimo: ${m.stock_minimo})</small>
        </div>
        <button type="button" class="btn-secondary" style="padding:0.35rem 0.65rem;font-size:0.74rem;">
          <i class="ri-add-line"></i> Surtir
        </button>
      `;
      row.querySelector('button').addEventListener('click', () => abrirModalStock(m));
      alertsWrap.appendChild(row);
    });
  }
}

// ============================================================================
// 6. VISTA 3: HISTORIAL DE VENTAS Y COTIZACIONES
// ============================================================================
function renderHistorialVentas() {
  const tbody = $('ventas-table-body');
  const q = $('ventas-search').value.trim().toLowerCase();
  const est = $('ventas-filter-estado').value;
  const met = $('ventas-filter-metodo').value;

  const filtradas = state.ventas.filter((v) => {
    const matchText =
      !q ||
      v.folio.toLowerCase().includes(q) ||
      v.cliente_nombre.toLowerCase().includes(q) ||
      v.cajero_nombre.toLowerCase().includes(q);
    const matchEst = est === 'TODAS' || v.estado === est;
    const matchMet = met === 'TODOS' || v.metodo_pago === met;
    return matchText && matchEst && matchMet;
  });

  tbody.innerHTML = '';
  if (filtradas.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:var(--text-dim);padding:1.5rem;">Sin registros que coincidan con el filtro.</td></tr>`;
    return;
  }

  filtradas.forEach((v) => {
    const badgeEstado =
      v.estado === 'COMPLETADA'
        ? '<span class="badge badge-success">COMPLETADA</span>'
        : v.estado === 'PENDIENTE'
          ? '<span class="badge badge-warning">COTIZACIÓN</span>'
          : '<span class="badge badge-danger">CANCELADA</span>';

    const entrega =
      v.tipo_entrega === 'ENTREGA_OBRA'
        ? '<span class="badge badge-info"><i class="ri-truck-line"></i> Obra</span>'
        : 'Mostrador';

    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td class="mono"><strong>${v.folio}</strong></td>
      <td class="mono">${fmtDateTime(v.fecha)}</td>
      <td>${v.cliente_nombre}</td>
      <td>${entrega}</td>
      <td class="mono">${v.metodo_pago}</td>
      <td>${badgeEstado}</td>
      <td class="col-right mono"><strong>${fmtMoney(v.total)}</strong></td>
      <td class="col-right">
        <div class="table-actions">
          <button type="button" class="btn-icon-sm btn-ver-ticket" title="Ver / Imprimir ticket">
            <i class="ri-printer-line"></i>
          </button>
          ${
            v.tipo_documento === 'COTIZACION' && v.estado === 'PENDIENTE'
              ? `<button type="button" class="btn-icon-sm is-success btn-convertir" title="Convertir cotización a venta">
                   <i class="ri-shopping-bag-3-line"></i>
                 </button>`
              : ''
          }
          ${
            v.estado !== 'CANCELADA'
              ? `<button type="button" class="btn-icon-sm is-danger btn-cancelar-vta" title="Cancelar operación">
                   <i class="ri-close-circle-line"></i>
                 </button>`
              : ''
          }
        </div>
      </td>
    `;

    tr.querySelector('.btn-ver-ticket').addEventListener('click', () =>
      mostrarTicketVenta(v)
    );

    const btnConv = tr.querySelector('.btn-convertir');
    if (btnConv) {
      btnConv.addEventListener('click', () => abrirModalCobro(v));
    }

    const btnCan = tr.querySelector('.btn-cancelar-vta');
    if (btnCan) {
      btnCan.addEventListener('click', async () => {
        if (!confirm(`¿Seguro que deseas cancelar ${v.folio}? El stock será devuelto al inventario.`)) {
          return;
        }
        try {
          await apiFetch(`/api/ventas/${v.id}/cancelar`, { method: 'POST' });
          showToast(`${v.folio} cancelada y stock restaurado`);
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    }

    tbody.appendChild(tr);
  });
}

// ============================================================================
// 7. VISTA 4: INVENTARIO DE MATERIALES
// ============================================================================
function renderInventario() {
  const tbody = $('inv-table-body');
  const q = $('inv-search').value.trim().toLowerCase();

  $('inv-kpi-skus').textContent = state.materiales.length;
  $('inv-kpi-valor').textContent = fmtMoney(
    state.dashboard?.kpis?.valorInventario || 0
  );
  $('inv-kpi-bajo').textContent = state.dashboard?.kpis?.stockBajoCount || 0;

  const filtrados = state.materiales.filter(
    (m) =>
      !q ||
      m.nombre.toLowerCase().includes(q) ||
      m.sku.toLowerCase().includes(q) ||
      m.categoria.toLowerCase().includes(q) ||
      (m.proveedor || '').toLowerCase().includes(q)
  );

  tbody.innerHTML = '';
  filtrados.forEach((m) => {
    const bajo = Number(m.stock) <= Number(m.stock_minimo);
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td class="mono"><strong>${m.sku}</strong></td>
      <td>
        <strong>${m.nombre}</strong>
        <div style="font-size:0.7rem;color:var(--text-dim);">${m.proveedor || ''}</div>
      </td>
      <td>${m.categoria}</td>
      <td>${m.unidad}</td>
      <td class="col-right mono">${fmtMoney(m.precio_compra)}</td>
      <td class="col-right mono text-emerald"><strong>${fmtMoney(m.precio_venta)}</strong></td>
      <td class="col-right">
        <span class="badge ${bajo ? 'badge-danger' : 'badge-success'}">
          ${m.stock} (Mín. ${m.stock_minimo})
        </span>
      </td>
      <td class="col-right">
        <div class="table-actions">
          <button type="button" class="btn-icon-sm is-success btn-stock" title="Entrada de stock">
            <i class="ri-add-box-line"></i>
          </button>
          <button type="button" class="btn-icon-sm btn-edit" title="Editar material">
            <i class="ri-pencil-line"></i>
          </button>
          <button type="button" class="btn-icon-sm is-danger btn-del" title="Eliminar">
            <i class="ri-delete-bin-6-line"></i>
          </button>
        </div>
      </td>
    `;

    tr.querySelector('.btn-stock').addEventListener('click', () => abrirModalStock(m));
    tr.querySelector('.btn-edit').addEventListener('click', () => abrirModalMaterial(m));
    tr.querySelector('.btn-del').addEventListener('click', async () => {
      if (!confirm(`¿Eliminar "${m.nombre}" (${m.sku}) del catálogo?`)) return;
      try {
        await apiFetch(`/api/materiales/${m.id}`, { method: 'DELETE' });
        showToast('Material eliminado del inventario');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    tbody.appendChild(tr);
  });
}

function sugerirSkuLocal() {
  let max = 0;
  state.materiales.forEach((m) => {
    const match = String(m.sku || '').match(/(\d+)/);
    if (match) max = Math.max(max, parseInt(match[1], 10));
  });
  return `MAT-${String(max + 1).padStart(3, '0')}`;
}

function abrirModalMaterial(mat = null) {
  $('mat-error').classList.add('hidden');
  if (mat) {
    $('mat-modal-title').textContent = `Editar Material (${mat.sku})`;
    $('mat-id').value = mat.id;
    $('mat-sku').value = mat.sku;
    $('mat-categoria').value = mat.categoria;
    $('mat-nombre').value = mat.nombre;
    $('mat-unidad').value = mat.unidad;
    $('mat-proveedor').value = mat.proveedor || '';
    $('mat-costo').value = mat.precio_compra;
    $('mat-precio').value = mat.precio_venta;
    $('mat-stock').value = mat.stock;
    $('mat-minimo').value = mat.stock_minimo;
  } else {
    $('mat-modal-title').textContent = 'Registrar Nuevo Material';
    $('mat-id').value = '';
    $('mat-sku').value = sugerirSkuLocal();
    $('mat-categoria').value = 'Cementos y Morteros';
    $('mat-nombre').value = '';
    $('mat-unidad').value = 'Bulto 50kg';
    $('mat-proveedor').value = '';
    $('mat-costo').value = '';
    $('mat-precio').value = '';
    $('mat-stock').value = '50';
    $('mat-minimo').value = '15';
  }
  abrirModal('modal-material');
}

function abrirModalStock(mat) {
  $('stock-mat-id').value = mat.id;
  $('stock-modal-name').textContent = `${mat.sku} — ${mat.nombre} (Actual: ${mat.stock} ${mat.unidad})`;
  $('stock-tipo').value = 'ENTRADA';
  $('stock-cantidad').value = '20';
  abrirModal('modal-stock');
}

// ============================================================================
// 8. VISTA 5: CLIENTES Y CRÉDITO
// ============================================================================
function renderClientesGrid() {
  const grid = $('clientes-grid');
  grid.innerHTML = '';

  state.clientes.forEach((c) => {
    const limite = Number(c.limite_credito || 0);
    const saldo = Number(c.saldo_pendiente || 0);
    const pct = limite > 0 ? Math.min(100, Math.round((saldo / limite) * 100)) : 0;

    const card = document.createElement('article');
    card.className = 'client-card';
    card.innerHTML = `
      <div class="client-card-head">
        <div>
          <strong>${c.nombre}</strong>
          <div style="margin-top:0.2rem;"><span class="badge badge-info">${c.tipo}</span></div>
        </div>
        ${
          saldo > 0
            ? `<button type="button" class="btn-primary btn-abonar" style="padding:0.4rem 0.7rem;font-size:0.74rem;">
                 <i class="ri-hand-coin-line"></i> Abonar
               </button>`
            : `<span class="badge badge-success">Al corriente</span>`
        }
      </div>

      <div class="client-meta">
        <span><i class="ri-file-text-line"></i> RFC: <strong class="mono">${c.rfc}</strong></span>
        <span><i class="ri-phone-line"></i> ${c.telefono || 'Sin teléfono'}</span>
        <span><i class="ri-map-pin-line"></i> ${c.direccion || 'Sin dirección'}</span>
      </div>

      <div class="client-credit-box">
        <div class="client-credit-nums">
          <span>Saldo Pendiente: <strong class="mono ${saldo > 0 ? 'text-crimson' : 'text-emerald'}">${fmtMoney(saldo)}</strong></span>
          <span>Límite: <strong class="mono">${fmtMoney(limite)}</strong></span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${pct}%;background:${pct > 75 ? '#ef4444' : '#f97316'}"></div>
        </div>
      </div>
    `;

    const btnAb = card.querySelector('.btn-abonar');
    if (btnAb) {
      btnAb.addEventListener('click', () => {
        $('abono-error').classList.add('hidden');
        $('abono-client-id').value = c.id;
        $('abono-client-name').textContent = c.nombre;
        $('abono-saldo-actual').textContent = fmtMoney(saldo);
        $('abono-monto').value = saldo.toFixed(2);
        $('abono-monto').max = saldo;
        abrirModal('modal-abono');
      });
    }

    grid.appendChild(card);
  });
}

// ============================================================================
// 9. VISTA 6: CORTE DE CAJA
// ============================================================================
function renderCorteCaja() {
  const c = state.corteActual;
  if (!c) return;

  $('corte-folio').textContent = c.folio_corte;
  $('corte-apertura').textContent = `Abierto: ${fmtDateTime(c.fecha_apertura)} · ${c.total_operaciones} ventas registradas`;
  $('corte-fondo').textContent = fmtMoney(c.fondo_inicial);
  $('corte-efectivo').textContent = fmtMoney(c.ventas_efectivo);
  $('corte-abonos').textContent = fmtMoney(c.abonos_efectivo);
  $('corte-tarjeta').textContent = fmtMoney(c.ventas_tarjeta);
  $('corte-transferencia').textContent = fmtMoney(c.ventas_transferencia);
  $('corte-credito').textContent = fmtMoney(c.ventas_credito);
  $('corte-esperado').textContent = fmtMoney(c.efectivo_esperado);

  actualizarDiferenciaCorte();

  const tbody = $('corte-history-body');
  if (state.historialCortes.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;color:var(--text-dim);padding:1.2rem;">Sin cortes cerrados aún.</td></tr>`;
  } else {
    tbody.innerHTML = state.historialCortes
      .map((h) => {
        const diffClass =
          h.diferencia === 0
            ? 'text-emerald'
            : h.diferencia > 0
              ? 'text-brand'
              : 'text-crimson';
        return `
          <tr>
            <td class="mono"><strong>${h.folio_corte}</strong></td>
            <td class="mono">${fmtDateTime(h.fecha_cierre)}</td>
            <td>${h.cajero}</td>
            <td class="col-right mono">${fmtMoney(h.efectivo_esperado)}</td>
            <td class="col-right mono">${fmtMoney(h.efectivo_contado)}</td>
            <td class="col-right mono ${diffClass}"><strong>${fmtMoney(h.diferencia)}</strong></td>
            <td>${h.notas || '—'}</td>
          </tr>
        `;
      })
      .join('');
  }
}

function actualizarDiferenciaCorte() {
  if (!state.corteActual) return;
  const esperado = Number(state.corteActual.efectivo_esperado || 0);
  const raw = $('input-corte-contado').value;
  if (raw === '') {
    $('corte-diff-val').textContent = '$0.00';
    $('corte-diff-val').className = '';
    return;
  }
  const contado = Number(raw);
  const diff = Number((contado - esperado).toFixed(2));
  const valEl = $('corte-diff-val');
  if (diff === 0) {
    valEl.textContent = '$0.00 (Cuadrado)';
    valEl.className = 'text-emerald';
  } else if (diff > 0) {
    valEl.textContent = `+${fmtMoney(diff)} (Sobrante)`;
    valEl.className = 'text-brand';
  } else {
    valEl.textContent = `-${fmtMoney(Math.abs(diff))} (Faltante)`;
    valEl.className = 'text-crimson';
  }
}

// ============================================================================
// 10. MODALES Y EVENTOS DEL DOM
// ============================================================================
function abrirModal(id) {
  $(id).classList.remove('hidden');
}

function cerrarModal(id) {
  $(id).classList.add('hidden');
}

document.querySelectorAll('[data-close]').forEach((btn) => {
  btn.addEventListener('click', () => cerrarModal(btn.dataset.close));
});

document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) backdrop.classList.add('hidden');
  });
});

// Login Events
document.querySelectorAll('.demo-pill').forEach((pill) => {
  pill.addEventListener('click', () => {
    $('login-username').value = pill.dataset.user;
    $('login-password').value = pill.dataset.pass;
  });
});

$('btn-toggle-pass').addEventListener('click', () => {
  const inp = $('login-password');
  const icon = $('btn-toggle-pass').querySelector('i');
  if (inp.type === 'password') {
    inp.type = 'text';
    icon.className = 'ri-eye-off-line';
  } else {
    inp.type = 'password';
    icon.className = 'ri-eye-line';
  }
});

$('form-login').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('login-error').classList.add('hidden');
  const username = $('login-username').value.trim();
  const password = $('login-password').value;

  try {
    const res = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    state.token = res.token;
    state.user = res.user;
    localStorage.setItem('pos_mat_token', res.token);
    await cargarBootstrap();
    showToast(`Bienvenido, ${res.user.nombre}`);
  } catch (err) {
    $('login-error').textContent = err.message;
    $('login-error').classList.remove('hidden');
  }
});

$('btn-logout').addEventListener('click', async () => {
  try {
    await apiFetch('/api/auth/logout', { method: 'POST' });
  } catch (_) {}
  cerrarSesionLocal();
});

// Sidebar Navigation
document.querySelectorAll('.nav-item').forEach((btn) => {
  btn.addEventListener('click', () => cambiarVista(btn.dataset.view));
});

// POS Events
$('pos-search').addEventListener('input', (e) => {
  state.posSearch = e.target.value;
  renderCatalogoPOS();
});

$('pos-categories').querySelectorAll('.cat-pill').forEach((pill) => {
  pill.addEventListener('click', () => {
    $('pos-categories')
      .querySelectorAll('.cat-pill')
      .forEach((p) => p.classList.remove('active'));
    pill.classList.add('active');
    state.posCategory = pill.dataset.cat;
    renderCatalogoPOS();
  });
});

document.querySelectorAll('.delivery-tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document
      .querySelectorAll('.delivery-tab')
      .forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    state.deliveryMode = tab.dataset.delivery;
    $('delivery-extra-fields').classList.toggle(
      'hidden',
      state.deliveryMode !== 'ENTREGA_OBRA'
    );
    renderCarritoPOS();
  });
});

$('pos-flete-amount').addEventListener('input', renderCarritoPOS);
$('pos-discount-pct').addEventListener('input', (e) => {
  state.discountPct = Number(e.target.value || 0);
  renderCarritoPOS();
});
$('pos-iva-toggle').addEventListener('change', (e) => {
  state.applyIva = e.target.checked;
  renderCarritoPOS();
});

$('btn-clear-cart').addEventListener('click', limpiarOrdenPOS);
$('btn-cancel-order').addEventListener('click', () => {
  if (state.cart.length === 0) return;
  limpiarOrdenPOS();
  showToast('Orden cancelada en caja', 'error');
});

$('btn-open-checkout').addEventListener('click', () => abrirModalCobro(null));
$('btn-save-quote').addEventListener('click', guardarCotizacion);

// Modal Cobro Events
document.querySelectorAll('.pay-method-btn').forEach((btn) => {
  btn.addEventListener('click', () => seleccionarMetodoPago(btn.dataset.method));
});

$('cobro-efectivo-input').addEventListener('input', actualizarCambioCobro);
$('btn-bill-exacto').addEventListener('click', () => {
  $('cobro-efectivo-input').value = Number($('cobro-total').dataset.raw || 0).toFixed(2);
  actualizarCambioCobro();
});
document.querySelectorAll('.bill-btn[data-bill]').forEach((btn) => {
  btn.addEventListener('click', () => {
    $('cobro-efectivo-input').value = Number(btn.dataset.bill).toFixed(2);
    actualizarCambioCobro();
  });
});

$('btn-confirm-sale').addEventListener('click', confirmarOperacionCaja);
$('btn-print-ticket').addEventListener('click', () => window.print());

// Filtros Ventas e Inventario
$('ventas-search').addEventListener('input', renderHistorialVentas);
$('ventas-filter-estado').addEventListener('change', renderHistorialVentas);
$('ventas-filter-metodo').addEventListener('change', renderHistorialVentas);
$('inv-search').addEventListener('input', renderInventario);

// Formularios CRUD
$('btn-new-material').addEventListener('click', () => abrirModalMaterial(null));
$('form-material').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('mat-error').classList.add('hidden');
  const id = $('mat-id').value.trim();
  const payload = {
    nombre: $('mat-nombre').value.trim(),
    categoria: $('mat-categoria').value,
    unidad: $('mat-unidad').value.trim(),
    proveedor: $('mat-proveedor').value.trim(),
    precio_compra: Number($('mat-costo').value || 0),
    precio_venta: Number($('mat-precio').value || 0),
    stock: Number($('mat-stock').value || 0),
    stock_minimo: Number($('mat-minimo').value || 10),
  };

  try {
    await apiFetch(id ? `/api/materiales/${id}` : '/api/materiales', {
      method: id ? 'PUT' : 'POST',
      body: JSON.stringify(payload),
    });
    cerrarModal('modal-material');
    showToast(id ? 'Material actualizado' : 'Material registrado en catálogo');
  } catch (err) {
    $('mat-error').textContent = err.message;
    $('mat-error').classList.remove('hidden');
  }
});

$('form-stock').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = $('stock-mat-id').value;
  try {
    await apiFetch(`/api/materiales/${id}/stock`, {
      method: 'POST',
      body: JSON.stringify({
        tipo: $('stock-tipo').value,
        cantidad: Number($('stock-cantidad').value || 0),
      }),
    });
    cerrarModal('modal-stock');
    showToast('Inventario actualizado correctamente');
  } catch (err) {
    showToast(err.message, 'error');
  }
});

$('btn-new-client').addEventListener('click', () => {
  $('form-cliente').reset();
  abrirModal('modal-cliente');
});

$('form-cliente').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await apiFetch('/api/clientes', {
      method: 'POST',
      body: JSON.stringify({
        nombre: $('cli-nombre').value.trim(),
        tipo: $('cli-tipo').value,
        rfc: $('cli-rfc').value.trim(),
        telefono: $('cli-telefono').value.trim(),
        direccion: $('cli-direccion').value.trim(),
        limite_credito: Number($('cli-credito').value || 0),
      }),
    });
    cerrarModal('modal-cliente');
    showToast('Cliente registrado correctamente');
  } catch (err) {
    showToast(err.message, 'error');
  }
});

$('form-abono').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('abono-error').classList.add('hidden');
  const id = $('abono-client-id').value;
  try {
    await apiFetch(`/api/clientes/${id}/abono`, {
      method: 'POST',
      body: JSON.stringify({
        monto: Number($('abono-monto').value || 0),
        metodo_pago: $('abono-metodo').value,
      }),
    });
    cerrarModal('modal-abono');
    showToast('Abono registrado en cuenta del cliente');
  } catch (err) {
    $('abono-error').textContent = err.message;
    $('abono-error').classList.remove('hidden');
  }
});

// Corte de caja
$('input-corte-contado').addEventListener('input', actualizarDiferenciaCorte);
$('form-corte-cerrar').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!confirm('¿Confirmas cerrar el turno actual y abrir un nuevo corte de caja?')) {
    return;
  }
  try {
    const res = await apiFetch('/api/corte/cerrar', {
      method: 'POST',
      body: JSON.stringify({
        efectivo_contado: Number($('input-corte-contado').value || 0),
        nuevo_fondo_inicial: Number($('input-corte-nuevo-fondo').value || 2500),
        notas: $('input-corte-notas').value.trim(),
      }),
    });
    $('input-corte-contado').value = '';
    $('input-corte-notas').value = '';
    showToast(`Corte ${res.corteCerrado.folio_corte} cerrado correctamente`);
  } catch (err) {
    showToast(err.message, 'error');
  }
});

// Sincronización en tiempo real por Socket.IO
socket.on('pos:sync', (payload) => {
  if (state.token) {
    aplicarDatosGlobales(payload);
  }
});

iniciarApp();
