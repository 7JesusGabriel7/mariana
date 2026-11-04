// ============================================================================
// APP.JS — LOGICA SPA DEL SISTEMA POS Y LEALTAD IOT (PRODUCCION CON ESP32)
// ============================================================================

const socket = io();

// Iconos vectoriales disponibles para elegir al crear/editar productos
const ICONOS_DISPONIBLES = [
  'ri-hammer-line',
  'ri-tools-line',
  'ri-flashlight-line',
  'ri-scissors-cut-line',
  'ri-ruler-2-line',
  'ri-settings-5-line',
  'ri-slice-line',
  'ri-compasses-2-line',
  'ri-focus-3-line',
  'ri-disc-line',
  'ri-lock-2-line',
  'ri-shield-check-line',
  'ri-stack-line',
  'ri-paint-brush-line',
];

// Estado local del Frontend
let catalogo = [];
let filtroBusqueda = '';
let categoriaActiva = 'TODOS';
let carrito = []; // [{ id, sku, nombre, precio, icono, cantidad }]
let estadoPOS = {
  modo: 'IDLE',
  total: 0,
  esperandoTarjeta: false,
};

// Referencias del DOM
const dom = {
  esp32Badge: document.getElementById('esp32-badge'),
  esp32Text: document.getElementById('esp32-text'),
  socketBadge: document.getElementById('socket-badge'),
  socketText: document.getElementById('socket-text'),
  productosGrid: document.getElementById('productos-grid'),
  catalogoContador: document.getElementById('catalogo-contador'),
  inputBuscarProducto: document.getElementById('input-buscar-producto'),
  categoriasBar: document.getElementById('categorias-bar'),
  btnNuevoProducto: document.getElementById('btn-nuevo-producto'),
  carritoLista: document.getElementById('carrito-lista'),
  totalArticulos: document.getElementById('total-articulos'),
  totalMonto: document.getElementById('total-monto'),
  puntosPreview: document.getElementById('puntos-acumular-preview'),
  btnVaciarCarrito: document.getElementById('btn-vaciar-carrito'),
  btnAcumular: document.getElementById('btn-acumular'),
  btnPagar: document.getElementById('btn-pagar'),
  btnCobroGeneral: document.getElementById('btn-cobro-general'),
  btnCancelarCompra: document.getElementById('btn-cancelar-compra'),
  btnCancelarEspera: document.getElementById('btn-cancelar-espera'),
  readerBanner: document.getElementById('estado-lector-banner'),
  readerIcon: document.getElementById('reader-icon'),
  readerTitle: document.getElementById('reader-title'),
  readerSubtitle: document.getElementById('reader-subtitle'),
  tablaUsuariosBody: document.getElementById('tabla-usuarios-body'),
  usuariosContador: document.getElementById('usuarios-contador'),
  terminalLog: document.getElementById('terminal-log'),
  btnLimpiarBitacora: document.getElementById('btn-limpiar-bitacora'),

  // Modal 1: Compra Completada Exitosamente / Resultado Transacción
  modalTransaccion: document.getElementById('modal-transaccion'),
  receiptModalCard: document.getElementById('receipt-modal-card'),
  receiptHeaderBox: document.getElementById('receipt-header-box'),
  receiptIcon: document.getElementById('receipt-icon'),
  receiptBadge: document.getElementById('receipt-badge'),
  receiptTitle: document.getElementById('receipt-title'),
  receiptSubtitle: document.getElementById('receipt-subtitle'),
  recCliente: document.getElementById('rec-cliente'),
  recUid: document.getElementById('rec-uid'),
  recTotal: document.getElementById('rec-total'),
  recSaldoAnt: document.getElementById('rec-saldo-ant'),
  recMovLabel: document.getElementById('rec-mov-label'),
  recMovVal: document.getElementById('rec-mov-val'),
  recExtraEfectivoRow: document.getElementById('rec-extra-efectivo-row'),
  recExtraEfectivoVal: document.getElementById('rec-extra-efectivo-val'),
  recBalanceLabel: document.getElementById('rec-balance-label'),
  recSaldoNuevo: document.getElementById('rec-saldo-nuevo'),
  cashComplementBox: document.getElementById('cash-complement-box'),
  labelFaltanteExacto: document.getElementById('label-faltante-exacto'),
  inputEfectivoRecibido: document.getElementById('input-efectivo-recibido'),
  btnBillExacto: document.getElementById('btn-bill-exacto'),
  cashChangeBanner: document.getElementById('cash-change-banner'),
  cashChangeLabel: document.getElementById('cash-change-label'),
  cashChangeAmount: document.getElementById('cash-change-amount'),
  btnCancelarCompraModal: document.getElementById('btn-cancelar-compra-modal'),
  btnConfirmarPagoMixto: document.getElementById('btn-confirmar-pago-mixto'),
  btnCerrarTransaccion: document.getElementById('btn-cerrar-transaccion'),

  // Modal 2: Agregar / Editar Producto
  modalProducto: document.getElementById('modal-producto'),
  modalProdTitulo: document.getElementById('modal-prod-titulo'),
  modalProdSubtitulo: document.getElementById('modal-prod-subtitulo'),
  formProducto: document.getElementById('form-producto'),
  inputProdId: document.getElementById('input-prod-id'),
  inputProdSku: document.getElementById('input-prod-sku'),
  inputProdPrecio: document.getElementById('input-prod-precio'),
  inputProdNombre: document.getElementById('input-prod-nombre'),
  inputProdCategoria: document.getElementById('input-prod-categoria'),
  inputProdIcono: document.getElementById('input-prod-icono'),
  iconPickerGrid: document.getElementById('icon-picker-grid'),
  modalProdError: document.getElementById('modal-prod-error'),
  btnEliminarProducto: document.getElementById('btn-eliminar-producto'),
  btnCerrarModalProd: document.getElementById('btn-cerrar-modal-prod'),

  // Modal 3: Registro de Tarjeta RFID
  modalRegistro: document.getElementById('modal-registro'),
  modalAlertBanner: document.getElementById('modal-alert-banner'),
  modalIcono: document.getElementById('modal-icono'),
  modalTitulo: document.getElementById('modal-titulo'),
  modalSubtitulo: document.getElementById('modal-subtitulo'),
  formRegistro: document.getElementById('form-registro-usuario'),
  inputUidNuevo: document.getElementById('input-uid-nuevo'),
  inputNombreNuevo: document.getElementById('input-nombre-nuevo'),
  inputPuntosIniciales: document.getElementById('input-puntos-iniciales'),
  modalErrorMsg: document.getElementById('modal-error-msg'),
  btnCerrarModal: document.getElementById('btn-cerrar-modal'),
  btnAbrirModalManual: document.getElementById('btn-abrir-modal-manual'),
};

// ============================================================================
// 1. INDICADOR DE CONEXION DEL ESP32 FISICO
// ============================================================================

function actualizarEstadoESP32(info = {}) {
  if (info.conectado) {
    dom.esp32Badge.className = 'status-pill status-online';
    dom.esp32Text.textContent = info.ip
      ? `ESP32 Conectado (${info.ip})`
      : 'ESP32 Conectado';
  } else {
    dom.esp32Badge.className = 'status-pill status-offline';
    dom.esp32Text.textContent = 'ESP32 Desconectado';
  }
}

// ============================================================================
// 2. CATALOGO DE PRODUCTOS, FILTROS Y CARRITO DE COMPRA
// ============================================================================

function obtenerTotalCarrito() {
  return Number(
    carrito
      .reduce((acc, item) => acc + item.precio * item.cantidad, 0)
      .toFixed(2)
  );
}

function obtenerCantidadEnCarrito(idProducto) {
  const encontrado = carrito.find((item) => String(item.id) === String(idProducto));
  return encontrado ? encontrado.cantidad : 0;
}

function coincideCategoria(prodCategoria, filtroCat) {
  if (filtroCat === 'TODOS') return true;
  const cat = (prodCategoria || '').toLowerCase();
  if (filtroCat === 'Herramienta') {
    return cat.includes('herramienta') || cat.includes('plomería') || cat.includes('accesorios');
  }
  if (filtroCat === 'Electricidad') {
    return cat.includes('electricidad') || cat.includes('eléctrica');
  }
  if (filtroCat === 'Medición') {
    return cat.includes('medición') || cat.includes('corte') || cat.includes('fijación');
  }
  if (filtroCat === 'Seguridad') {
    return cat.includes('seguridad') || cat.includes('pintura') || cat.includes('abrasivo');
  }
  return true;
}

function renderizarCatalogo() {
  dom.productosGrid.innerHTML = '';
  dom.catalogoContador.textContent = `${catalogo.length} SKUs`;

  const termino = filtroBusqueda.trim().toLowerCase();
  const productosFiltrados = catalogo.filter((p) => {
    const pasaTexto =
      p.nombre.toLowerCase().includes(termino) ||
      p.sku.toLowerCase().includes(termino) ||
      p.categoria.toLowerCase().includes(termino);
    const pasaCat = coincideCategoria(p.categoria, categoriaActiva);
    return pasaTexto && pasaCat;
  });

  if (productosFiltrados.length === 0) {
    dom.productosGrid.innerHTML = `
      <div style="grid-column: 1 / -1; text-align: center; padding: 2rem; color: #71717a;">
        <i class="ri-search-eye-line" style="font-size: 1.8rem; display: block; margin-bottom: 0.4rem;"></i>
        No se encontraron productos con ese filtro.
      </div>
    `;
    return;
  }

  productosFiltrados.forEach((prod) => {
    const qtyEnCarrito = obtenerCantidadEnCarrito(prod.id);
    const claseIcono =
      prod.icono && prod.icono.startsWith('ri-') ? prod.icono : 'ri-tools-line';

    const card = document.createElement('article');
    card.className = `product-item ${qtyEnCarrito > 0 ? 'in-cart' : ''}`;
    card.innerHTML = `
      ${qtyEnCarrito > 0 ? `<span class="product-qty-badge">${qtyEnCarrito}</span>` : ''}
      <div>
        <div class="product-item-head">
          <div class="product-icon-box">
            <i class="${claseIcono}"></i>
          </div>
          <div class="product-head-right">
            <span class="product-sku-tag">${prod.sku}</span>
            <button type="button" class="btn-edit-product" title="Editar producto">
              <i class="ri-pencil-line"></i>
            </button>
          </div>
        </div>
        <h3 class="product-title" style="margin-top: 0.55rem;">${prod.nombre}</h3>
        <p class="product-cat">${prod.categoria}</p>
      </div>
      <div class="product-foot">
        <span class="product-price">$${Number(prod.precio).toFixed(2)}</span>
        <span class="product-add-icon" title="Agregar a la orden">
          <i class="ri-add-line"></i>
        </span>
      </div>
    `;

    // Botón de editar producto (detiene la propagación para no agregar al carrito)
    card.querySelector('.btn-edit-product').addEventListener('click', (e) => {
      e.stopPropagation();
      abrirModalProducto(prod);
    });

    // Clic en la tarjeta agrega el producto a la orden
    card.addEventListener('click', () => modificarCantidadCarrito(prod, 1));
    dom.productosGrid.appendChild(card);
  });
}

function sincronizarCarritoConCatalogo() {
  carrito = carrito
    .map((item) => {
      const actualizado = catalogo.find((p) => String(p.id) === String(item.id));
      if (!actualizado) return null;
      return {
        ...actualizado,
        cantidad: item.cantidad,
      };
    })
    .filter(Boolean);
  renderizarCarrito();
}

function modificarCantidadCarrito(producto, delta) {
  if (estadoPOS.esperandoTarjeta) {
    cambiarEstadoServidor('IDLE', 0);
  }

  const idx = carrito.findIndex((item) => String(item.id) === String(producto.id));
  if (idx !== -1) {
    carrito[idx].cantidad += delta;
    if (carrito[idx].cantidad <= 0) {
      carrito.splice(idx, 1);
    }
  } else if (delta > 0) {
    carrito.push({ ...producto, cantidad: delta });
  }

  renderizarCatalogo();
  renderizarCarrito();
}

function vaciarCarrito() {
  carrito = [];
  if (estadoPOS.esperandoTarjeta) {
    cambiarEstadoServidor('IDLE', 0);
  }
  renderizarCatalogo();
  renderizarCarrito();
}

function renderizarCarrito() {
  const total = obtenerTotalCarrito();
  const puntos15 = Number((total * 0.15).toFixed(2));
  const totalUnidades = carrito.reduce((acc, item) => acc + item.cantidad, 0);

  dom.totalArticulos.textContent = `${totalUnidades} ${
    totalUnidades === 1 ? 'unidad' : 'unidades'
  }`;
  dom.totalMonto.textContent = `$${total.toFixed(2)}`;
  dom.puntosPreview.textContent = `+${puntos15.toFixed(2)} PTS`;

  if (carrito.length === 0) {
    dom.carritoLista.innerHTML = `
      <div class="cart-empty-state">
        <i class="ri-inbox-archive-line"></i>
        <p>Orden sin artículos</p>
        <span>Haz clic en los productos del catálogo para sumarlos al total.</span>
      </div>
    `;
    dom.btnAcumular.disabled = true;
    dom.btnPagar.disabled = true;
    dom.btnCobroGeneral.disabled = true;
    dom.btnCancelarCompra.disabled = true;
    return;
  }

  dom.btnAcumular.disabled = false;
  dom.btnPagar.disabled = false;
  dom.btnCobroGeneral.disabled = false;
  dom.btnCancelarCompra.disabled = false;

  dom.carritoLista.innerHTML = '';
  carrito.forEach((item) => {
    const subtotal = (item.precio * item.cantidad).toFixed(2);
    const claseIcono =
      item.icono && item.icono.startsWith('ri-') ? item.icono : 'ri-tools-line';

    const row = document.createElement('div');
    row.className = 'cart-row';
    row.innerHTML = `
      <div class="cart-row-left">
        <i class="${claseIcono} cart-row-icon"></i>
        <span class="cart-row-name">${item.nombre}</span>
      </div>
      <div class="cart-row-right">
        <div class="qty-controls">
          <button class="btn-qty btn-restar" title="Restar 1"><i class="ri-subtract-line"></i></button>
          <span class="qty-number">${item.cantidad}</span>
          <button class="btn-qty btn-sumar" title="Sumar 1"><i class="ri-add-line"></i></button>
        </div>
        <span class="cart-row-subtotal">$${subtotal}</span>
      </div>
    `;

    row
      .querySelector('.btn-restar')
      .addEventListener('click', () => modificarCantidadCarrito(item, -1));
    row
      .querySelector('.btn-sumar')
      .addEventListener('click', () => modificarCantidadCarrito(item, 1));
    dom.carritoLista.appendChild(row);
  });
}

// ============================================================================
// 3. MODAL DE AGREGAR / EDITAR PRODUCTOS DEL CATALOGO
// ============================================================================

function renderizarSelectorIconos(iconoSeleccionado = 'ri-tools-line') {
  dom.inputProdIcono.value = iconoSeleccionado;
  dom.iconPickerGrid.innerHTML = '';

  ICONOS_DISPONIBLES.forEach((claseIcono) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `icon-option ${claseIcono === iconoSeleccionado ? 'selected' : ''}`;
    btn.innerHTML = `<i class="${claseIcono}"></i>`;
    btn.addEventListener('click', () => {
      renderizarSelectorIconos(claseIcono);
    });
    dom.iconPickerGrid.appendChild(btn);
  });
}

function sugerirSiguienteSku() {
  let maxNum = 0;
  catalogo.forEach((p) => {
    const match = String(p.sku || '').match(/(\d+)/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  });
  return `FER-${String(maxNum + 1).padStart(3, '0')}`;
}

function abrirModalProducto(productoExistente = null) {
  dom.modalProdError.classList.add('hidden');

  if (productoExistente) {
    // Modo Edición
    dom.modalProdTitulo.textContent = 'Editar Producto Existente';
    dom.modalProdSubtitulo.textContent = `Modificando el artículo [${productoExistente.sku}] del catálogo.`;
    dom.inputProdId.value = productoExistente.id;
    dom.inputProdSku.value = productoExistente.sku;
    dom.inputProdNombre.value = productoExistente.nombre;
    dom.inputProdPrecio.value = productoExistente.precio;
    dom.inputProdCategoria.value = productoExistente.categoria || 'Herramienta Manual';
    renderizarSelectorIconos(productoExistente.icono || 'ri-tools-line');
    dom.btnEliminarProducto.classList.remove('hidden');
  } else {
    // Modo Nuevo Producto
    dom.modalProdTitulo.textContent = 'Agregar Nuevo Producto';
    dom.modalProdSubtitulo.textContent =
      'Registra un nuevo artículo en el inventario de la ferretería.';
    dom.inputProdId.value = '';
    dom.inputProdSku.value = sugerirSiguienteSku();
    dom.inputProdNombre.value = '';
    dom.inputProdPrecio.value = '';
    dom.inputProdCategoria.value = 'Herramienta Manual';
    renderizarSelectorIconos('ri-tools-line');
    dom.btnEliminarProducto.classList.add('hidden');
  }

  dom.modalProducto.classList.remove('hidden');
  setTimeout(() => dom.inputProdNombre.focus(), 50);
}

function cerrarModalProducto() {
  dom.modalProducto.classList.add('hidden');
}

// ============================================================================
// 4. MODAL DE COBRO / CAMBIO Y COMPROBANTE DE COMPRA COMPLETADA
// ============================================================================

let contextoPagoMixto = null;

function actualizarCalculoCambioMixto() {
  if (!contextoPagoMixto) return;

  const faltante = Number(contextoPagoMixto.faltante || 0);
  const recibidoRaw = dom.inputEfectivoRecibido.value;
  const recibido = recibidoRaw === '' ? 0 : Number(recibidoRaw);

  if (faltante <= 0) {
    const extraCambio = Math.max(0, isNaN(recibido) ? 0 : recibido);
    dom.cashChangeBanner.classList.remove('is-insufficient');
    dom.cashChangeLabel.textContent = 'CUBIERTO 100% CON PUNTOS — CAMBIO';
    dom.cashChangeAmount.textContent = `$${extraCambio.toFixed(2)}`;
    dom.btnConfirmarPagoMixto.disabled = false;
    return;
  }

  if (isNaN(recibido) || recibido < faltante) {
    const restaTodavia = Math.max(0, faltante - (isNaN(recibido) ? 0 : recibido));
    dom.cashChangeBanner.classList.add('is-insufficient');
    dom.cashChangeLabel.textContent = 'EFECTIVO INSUFICIENTE (FALTA POR CUBRIR)';
    dom.cashChangeAmount.textContent = `Faltan $${restaTodavia.toFixed(2)}`;
    dom.btnConfirmarPagoMixto.disabled = true;
  } else {
    const cambio = Number((recibido - faltante).toFixed(2));
    dom.cashChangeBanner.classList.remove('is-insufficient');
    dom.cashChangeLabel.textContent = 'CAMBIO A DEVOLVER AL CLIENTE';
    dom.cashChangeAmount.textContent = `$${cambio.toFixed(2)}`;
    dom.btnConfirmarPagoMixto.disabled = false;
  }
}

function mostrarModalCompraExitosa(resultado) {
  contextoPagoMixto = null;
  const esAcumular = resultado.accion === 'ACUMULAR';
  const esGeneral = resultado.accion === 'GENERAL';
  const esPagoMixto = resultado.accion === 'PAGO_MIXTO';
  const u = resultado.usuario || {};
  const totalCompra = Number(resultado.compra?.total || 0);
  const recibidoEfec = Number(resultado.compra?.efectivo_recibido || 0);
  const cambioEfec = Number(resultado.compra?.cambio_entregado || 0);
  const saldoAnt = Number(u.saldo_anterior || 0);
  const saldoNuevo = Number(u.puntos_actuales || 0);

  // Ocultar controles de calculadora y mostrar botón Aceptar
  dom.receiptModalCard.classList.remove('is-mixed-mode');
  dom.cashComplementBox.classList.add('hidden');
  dom.btnCancelarCompraModal.classList.add('hidden');
  dom.btnConfirmarPagoMixto.classList.add('hidden');
  dom.btnCerrarTransaccion.classList.remove('hidden');
  dom.recExtraEfectivoRow.classList.add('hidden');
  dom.recBalanceLabel.textContent = 'NUEVO SALDO EN TARJETA';

  dom.receiptHeaderBox.className = 'receipt-hero receipt-success';
  dom.receiptIcon.className = 'ri-checkbox-circle-fill';
  dom.receiptTitle.textContent = '¡Compra Completada Exitosamente!';

  if (esGeneral) {
    const perdidos = Number(u.puntos_perdidos || 0);
    dom.receiptBadge.textContent = 'VENTA A CLIENTE EN GENERAL';
    dom.receiptSubtitle.textContent =
      'Pago directo registrado sin tarjeta RFID. Los puntos de esta compra se perdieron.';
    dom.recCliente.textContent = u.nombre || 'Cliente en General';
    dom.recUid.innerHTML = `<i class="ri-user-unfollow-line"></i> ${u.uid_tarjeta || 'SIN TARJETA'}`;
    dom.recTotal.textContent = `$${totalCompra.toFixed(2)}`;
    dom.recSaldoAnt.textContent = 'SIN MEMBRESÍA';
    dom.recMovLabel.innerHTML = '<i class="ri-forbid-2-line"></i> Puntos Perdidos (15%)';
    dom.recMovVal.textContent = `${perdidos.toFixed(2)} PTS`;
    dom.recMovVal.className = 'r-val-highlight is-error';

    dom.recExtraEfectivoRow.classList.remove('hidden');
    dom.recExtraEfectivoVal.textContent = `Pagó con $${recibidoEfec.toFixed(2)}`;

    dom.recBalanceLabel.textContent = 'CAMBIO / VUELTO A ENTREGAR';
    dom.recSaldoNuevo.textContent = `$${cambioEfec.toFixed(2)}`;

    dom.modalTransaccion.classList.remove('hidden');
    setTimeout(() => dom.btnCerrarTransaccion.focus(), 60);
    return;
  }

  if (esPagoMixto) {
    const descontados = Number(u.puntos_descontados || 0);
    const faltanteEfec = Number(resultado.compra?.faltante_efectivo || 0);

    dom.receiptBadge.textContent = 'PAGO MIXTO (PUNTOS + EFECTIVO)';
    dom.receiptSubtitle.textContent =
      'Se descontaron los puntos disponibles de la tarjeta y el faltante se cubrió en efectivo.';
    dom.recCliente.textContent = u.nombre || 'Cliente';
    dom.recUid.innerHTML = `<i class="ri-rfid-line"></i> ${u.uid_tarjeta || '—'}`;
    dom.recTotal.textContent = `$${totalCompra.toFixed(2)}`;
    dom.recSaldoAnt.textContent = `${saldoAnt.toFixed(2)} PTS`;
    dom.recMovLabel.innerHTML = '<i class="ri-bank-card-2-line"></i> Puntos Usados + Efectivo';
    dom.recMovVal.textContent = `-${descontados.toFixed(2)} PTS + $${faltanteEfec.toFixed(2)}`;
    dom.recMovVal.className = 'r-val-highlight is-deduct';

    dom.recExtraEfectivoRow.classList.remove('hidden');
    dom.recExtraEfectivoVal.textContent = `Pagó con $${recibidoEfec.toFixed(2)} (Saldo RFID: 0.00 PTS)`;

    dom.recBalanceLabel.textContent = 'CAMBIO / VUELTO A ENTREGAR';
    dom.recSaldoNuevo.textContent = `$${cambioEfec.toFixed(2)}`;

    dom.modalTransaccion.classList.remove('hidden');
    setTimeout(() => dom.btnCerrarTransaccion.focus(), 60);
    return;
  }

  if (esAcumular) {
    const ganados = Number(u.puntos_ganados || 0);
    dom.receiptBadge.textContent = 'ACUMULACIÓN DE PUNTOS (15%)';
    dom.receiptSubtitle.textContent =
      'Se cobró la venta en efectivo y se abonaron los puntos a la tarjeta RFID.';
    dom.recMovLabel.innerHTML = '<i class="ri-award-line"></i> Puntos Abonados (15%)';
    dom.recMovVal.textContent = `+${ganados.toFixed(2)} PTS`;
    dom.recMovVal.className = 'r-val-highlight';

    dom.recExtraEfectivoRow.classList.remove('hidden');
    dom.recExtraEfectivoVal.textContent = `Pagó con $${recibidoEfec.toFixed(2)} | Cambio: $${cambioEfec.toFixed(2)}`;
  } else {
    const descontados = Number(u.puntos_descontados || totalCompra);
    dom.receiptBadge.textContent = 'PAGO CON PUNTOS APROBADO';
    dom.receiptSubtitle.textContent =
      'El importe total de la compra fue cubierto con el saldo de puntos RFID.';
    dom.recMovLabel.innerHTML = '<i class="ri-bank-card-2-line"></i> Puntos Canjeados';
    dom.recMovVal.textContent = `-${descontados.toFixed(2)} PTS`;
    dom.recMovVal.className = 'r-val-highlight is-deduct';

    dom.recExtraEfectivoRow.classList.remove('hidden');
    dom.recExtraEfectivoVal.textContent = 'Cubierto 100% con Puntos (Cambio: $0.00)';
  }

  dom.recCliente.textContent = u.nombre || 'Cliente';
  dom.recUid.innerHTML = `<i class="ri-rfid-line"></i> ${u.uid_tarjeta || '—'}`;
  dom.recTotal.textContent = `$${totalCompra.toFixed(2)}`;
  dom.recSaldoAnt.textContent = `${saldoAnt.toFixed(2)} PTS`;
  dom.recSaldoNuevo.textContent = `${saldoNuevo.toFixed(2)} PTS`;

  dom.modalTransaccion.classList.remove('hidden');
  setTimeout(() => dom.btnCerrarTransaccion.focus(), 60);
}

function abrirModalPreCheckout(resultado) {
  const tipo = resultado.tipoCheckout || 'PAGO_MIXTO';
  const u = resultado.usuario || {};
  const requerido = Number(u.puntos_requeridos || 0);
  const disponible = Number(u.puntos_actuales || 0);
  const faltante = Number(u.puntos_faltantes !== undefined ? u.puntos_faltantes : requerido);

  contextoPagoMixto = {
    tipoCheckout: tipo,
    uid_tarjeta: u.uid_tarjeta || 'SIN TARJETA',
    nombre: u.nombre || 'Cliente en General',
    totalCompra: requerido,
    puntosDisponibles: disponible,
    faltante,
  };

  dom.receiptModalCard.classList.add('is-mixed-mode');
  dom.recExtraEfectivoRow.classList.add('hidden');
  dom.recCliente.textContent = contextoPagoMixto.nombre;
  dom.recTotal.textContent = `$${requerido.toFixed(2)}`;

  if (tipo === 'GENERAL') {
    const perdidos = Number((requerido * 0.15).toFixed(2));
    dom.receiptHeaderBox.className = 'receipt-hero receipt-rejected';
    dom.receiptIcon.className = 'ri-cash-line';
    dom.receiptBadge.textContent = 'COBRO EN CAJA — CLIENTE EN GENERAL';
    dom.receiptTitle.textContent = 'Cobro en Efectivo (Sin Tarjeta RFID)';
    dom.receiptSubtitle.textContent =
      'Ingresa con cuánto dinero paga el cliente para calcular su cambio o cancela la orden.';
    dom.recUid.innerHTML = '<i class="ri-user-unfollow-line"></i> SIN TARJETA';
    dom.recSaldoAnt.textContent = 'N/A';
    dom.recMovLabel.innerHTML = '<i class="ri-forbid-2-line"></i> Puntos que se pierden (15%)';
    dom.recMovVal.textContent = `${perdidos.toFixed(2)} PTS`;
    dom.recMovVal.className = 'r-val-highlight is-error';
    dom.recBalanceLabel.textContent = 'TOTAL A COBRAR EN EFECTIVO';
    dom.recSaldoNuevo.textContent = `$${faltante.toFixed(2)}`;
    dom.labelFaltanteExacto.textContent = `Cobrar: $${faltante.toFixed(2)}`;
    dom.btnConfirmarPagoMixto.innerHTML = '<i class="ri-cash-line"></i><span>Confirmar Cobro y Finalizar</span>';
  } else if (tipo === 'ACUMULAR') {
    const ganados = Number(u.puntos_ganados || requerido * 0.15);
    dom.receiptHeaderBox.className = 'receipt-hero receipt-success';
    dom.receiptIcon.className = 'ri-award-line';
    dom.receiptBadge.textContent = 'MODO ACUMULAR PUNTOS (+15%)';
    dom.receiptTitle.textContent = 'Cobrar Compra y Abonar Puntos RFID';
    dom.receiptSubtitle.textContent =
      'Ingresa con cuánto efectivo paga el cliente para calcular su cambio y sumarle sus puntos.';
    dom.recUid.innerHTML = `<i class="ri-rfid-line"></i> ${u.uid_tarjeta || '—'}`;
    dom.recSaldoAnt.textContent = `${disponible.toFixed(2)} PTS`;
    dom.recMovLabel.innerHTML = '<i class="ri-award-line"></i> Puntos a Abonar (+15%)';
    dom.recMovVal.textContent = `+${ganados.toFixed(2)} PTS`;
    dom.recMovVal.className = 'r-val-highlight';
    dom.recBalanceLabel.textContent = 'TOTAL A COBRAR EN EFECTIVO';
    dom.recSaldoNuevo.textContent = `$${faltante.toFixed(2)}`;
    dom.labelFaltanteExacto.textContent = `Cobrar: $${faltante.toFixed(2)}`;
    dom.btnConfirmarPagoMixto.innerHTML = '<i class="ri-check-double-line"></i><span>Cobrar y Abonar Puntos</span>';
  } else if (tipo === 'PAGAR_PUNTOS_TOTAL') {
    const nuevoSaldo = Math.max(0, disponible - requerido);
    dom.receiptHeaderBox.className = 'receipt-hero receipt-success';
    dom.receiptIcon.className = 'ri-bank-card-2-line';
    dom.receiptBadge.textContent = 'SALDO RFID SUFICIENTE';
    dom.receiptTitle.textContent = 'Confirmar Pago con Puntos RFID';
    dom.receiptSubtitle.textContent =
      'La tarjeta cubre el 100% de la compra. Puedes confirmar el canje o cancelar la compra.';
    dom.recUid.innerHTML = `<i class="ri-rfid-line"></i> ${u.uid_tarjeta || '—'}`;
    dom.recSaldoAnt.textContent = `${disponible.toFixed(2)} PTS`;
    dom.recMovLabel.innerHTML = '<i class="ri-bank-card-2-line"></i> Puntos a Descontar';
    dom.recMovVal.textContent = `-${requerido.toFixed(2)} PTS`;
    dom.recMovVal.className = 'r-val-highlight is-deduct';
    dom.recBalanceLabel.textContent = 'SALDO RESTANTE EN TARJETA';
    dom.recSaldoNuevo.textContent = `${nuevoSaldo.toFixed(2)} PTS`;
    dom.labelFaltanteExacto.textContent = 'Efectivo requerido: $0.00';
    dom.btnConfirmarPagoMixto.innerHTML = '<i class="ri-bank-card-2-line"></i><span>Confirmar Pago con Puntos</span>';
  } else {
    dom.receiptHeaderBox.className = 'receipt-hero receipt-rejected';
    dom.receiptIcon.className = 'ri-coins-line';
    dom.receiptBadge.textContent = 'SALDO PARCIAL EN TARJETA';
    dom.receiptTitle.textContent = 'Faltan Puntos — ¿Completar con Dinero?';
    dom.receiptSubtitle.textContent =
      'Se descontarán los puntos disponibles de la tarjeta y el resto se cobra en efectivo.';
    dom.recUid.innerHTML = `<i class="ri-rfid-line"></i> ${u.uid_tarjeta || '—'}`;
    dom.recSaldoAnt.textContent = `${disponible.toFixed(2)} PTS`;
    dom.recMovLabel.innerHTML = '<i class="ri-bank-card-2-line"></i> Puntos a Descontar';
    dom.recMovVal.textContent = `-${disponible.toFixed(2)} PTS`;
    dom.recMovVal.className = 'r-val-highlight is-deduct';
    dom.recBalanceLabel.textContent = 'RESTANTE EN EFECTIVO';
    dom.recSaldoNuevo.textContent = `$${faltante.toFixed(2)}`;
    dom.labelFaltanteExacto.textContent = `Faltan: $${faltante.toFixed(2)}`;
    dom.btnConfirmarPagoMixto.innerHTML = '<i class="ri-cash-line"></i><span>Cobrar Faltante y Finalizar</span>';
  }

  dom.inputEfectivoRecibido.value = faltante <= 0 ? '0.00' : '';
  dom.cashComplementBox.classList.remove('hidden');
  dom.btnCancelarCompraModal.classList.remove('hidden');
  dom.btnConfirmarPagoMixto.classList.remove('hidden');
  dom.btnCerrarTransaccion.classList.add('hidden');

  actualizarCalculoCambioMixto();

  dom.modalTransaccion.classList.remove('hidden');
  setTimeout(() => {
    if (faltante > 0) {
      dom.inputEfectivoRecibido.focus();
    } else {
      dom.btnConfirmarPagoMixto.focus();
    }
  }, 80);
}

function cerrarModalTransaccion() {
  contextoPagoMixto = null;
  dom.modalTransaccion.classList.add('hidden');
}

// ============================================================================
// 5. GESTION DE ESTADO DEL POS
// ============================================================================

async function cambiarEstadoServidor(modo, total, cancelada = false) {
  try {
    const res = await fetch('/api/estado', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ modo, total, cancelada }),
    });
    const data = await res.json();
    if (!res.ok) {
      alert(data.error || 'No se pudo cambiar el estado');
    }
  } catch (err) {
    console.error('Error al cambiar estado del POS:', err);
  }
}

function cancelarCompraCompleta() {
  carrito = [];
  cerrarModalTransaccion();
  cambiarEstadoServidor('IDLE', 0, true);
  renderizarCatalogo();
  renderizarCarrito();
}

function actualizarBannerEstado(estado) {
  estadoPOS = estado;
  dom.readerBanner.className = 'rfid-state-box';

  if (estado.modo === 'ACUMULAR' && estado.esperandoTarjeta) {
    const pts = (estado.total * 0.15).toFixed(2);
    dom.readerBanner.classList.add('state-waiting-accumulate');
    dom.readerIcon.className = 'ri-radar-line';
    dom.btnCancelarEspera.classList.remove('hidden');
    dom.readerTitle.textContent = 'ESPERANDO TARJETA RFID — MODO ACUMULAR';
    dom.readerSubtitle.textContent = `Acerca la tarjeta al RC522 para abonar +${pts} pts (15% de $${estado.total.toFixed(2)})`;
  } else if (estado.modo === 'PAGAR' && estado.esperandoTarjeta) {
    dom.readerBanner.classList.add('state-waiting-pay');
    dom.readerIcon.className = 'ri-radar-line';
    dom.btnCancelarEspera.classList.remove('hidden');
    dom.readerTitle.textContent = 'ESPERANDO TARJETA RFID — MODO PAGO';
    dom.readerSubtitle.textContent = `Acerca la tarjeta al RC522 para descontar ${estado.total.toFixed(2)} pts`;
  } else {
    dom.readerBanner.classList.add('state-idle');
    dom.readerIcon.className = 'ri-rfid-line';
    dom.btnCancelarEspera.classList.add('hidden');
    dom.readerTitle.textContent = 'LECTOR RC522 EN REPOSO';
    dom.readerSubtitle.textContent = 'Agrega productos y selecciona una operación.';
  }
}

// ============================================================================
// 6. TABLA DE TARJETAS REGISTRADAS Y MODAL DE SEGURIDAD RFID
// ============================================================================

function renderizarUsuarios(usuarios = []) {
  dom.usuariosContador.textContent = `${usuarios.length} ${
    usuarios.length === 1 ? 'registro' : 'registros'
  }`;
  dom.tablaUsuariosBody.innerHTML = '';

  if (usuarios.length === 0) {
    dom.tablaUsuariosBody.innerHTML = `
      <tr>
        <td colspan="3" class="col-center" style="color: #71717a; padding: 1.5rem;">
          Sin tarjetas RFID registradas en la base de datos. Pasa una tarjeta por el lector RC522 o haz clic en "Registrar UID".
        </td>
      </tr>
    `;
    return;
  }

  usuarios.forEach((u) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>
        <span class="uid-badge">
          <i class="ri-rfid-line"></i>
          ${u.uid_tarjeta}
        </span>
      </td>
      <td><strong>${u.nombre}</strong></td>
      <td class="col-right">
        <span class="points-pill">${Number(u.puntos_actuales).toFixed(2)} PTS</span>
      </td>
    `;
    dom.tablaUsuariosBody.appendChild(tr);
  });
}

function abrirModalRegistro({ uid = '', esAlertaSeguridad = true } = {}) {
  dom.modalErrorMsg.classList.add('hidden');
  dom.inputUidNuevo.value = uid;
  dom.inputNombreNuevo.value = '';
  dom.inputPuntosIniciales.value = '0';

  if (esAlertaSeguridad) {
    dom.modalAlertBanner.classList.remove('manual-mode');
    dom.modalIcono.className = 'ri-alarm-warning-line';
    dom.modalTitulo.textContent = 'Tarjeta RFID Desconocida Detectada';
    dom.modalSubtitulo.textContent = `El UID [${uid}] leído por el ESP32 no existe en MongoDB. La operación fue rechazada. Ingresa el nombre del cliente para autorizarlo.`;
  } else {
    dom.modalAlertBanner.classList.add('manual-mode');
    dom.modalIcono.className = 'ri-id-card-line';
    dom.modalTitulo.textContent = 'Alta Manual de Tarjeta RFID';
    dom.modalSubtitulo.textContent =
      'Ingresa el código UID hexadecimal del tag RC522 y el nombre del cliente.';
  }

  dom.modalRegistro.classList.remove('hidden');
  setTimeout(() => {
    if (uid) {
      dom.inputNombreNuevo.focus();
    } else {
      dom.inputUidNuevo.focus();
    }
  }, 50);
}

function cerrarModalRegistro() {
  dom.modalRegistro.classList.add('hidden');
}

// ============================================================================
// 7. BITACORA DE EVENTOS EN VIVO
// ============================================================================

function obtenerConfigIconoLog(tipo) {
  if (tipo === 'exito') {
    return { icono: 'ri-checkbox-circle-fill', etiqueta: 'EXITO' };
  }
  if (tipo === 'error') {
    return { icono: 'ri-close-circle-fill', etiqueta: 'RECHAZO' };
  }
  return { icono: 'ri-information-fill', etiqueta: 'SISTEMA' };
}

function agregarEventoBitacora(evento, alInicio = true) {
  const tipo = evento.tipo || 'info';
  const cfg = obtenerConfigIconoLog(tipo);

  const mensajeLimpio = (evento.mensaje || '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .trim();

  const row = document.createElement('div');
  row.className = `log-row log-${tipo}`;
  row.innerHTML = `
    <i class="${cfg.icono} log-icon"></i>
    <div class="log-content">
      <span class="log-time">[${evento.hora || '--:--:--'}]</span>
      <span class="log-status-tag">${cfg.etiqueta}</span>
      <span class="log-text">${mensajeLimpio}</span>
    </div>
  `;

  if (alInicio) {
    dom.terminalLog.prepend(row);
  } else {
    dom.terminalLog.appendChild(row);
  }
}

// ============================================================================
// 8. EVENTOS DEL DOM Y SUSCRIPCIONES SOCKET.IO
// ============================================================================

dom.inputBuscarProducto.addEventListener('input', (e) => {
  filtroBusqueda = e.target.value;
  renderizarCatalogo();
});

dom.categoriasBar.querySelectorAll('.cat-pill').forEach((btn) => {
  btn.addEventListener('click', () => {
    dom.categoriasBar.querySelectorAll('.cat-pill').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    categoriaActiva = btn.getAttribute('data-cat');
    renderizarCatalogo();
  });
});

// Abrir modal para crear producto nuevo
dom.btnNuevoProducto.addEventListener('click', () => {
  abrirModalProducto(null);
});

dom.btnCerrarModalProd.addEventListener('click', cerrarModalProducto);

dom.modalProducto.addEventListener('click', (e) => {
  if (e.target === dom.modalProducto) cerrarModalProducto();
});

// Guardar (Crear o Editar) producto
dom.formProducto.addEventListener('submit', async (e) => {
  e.preventDefault();
  dom.modalProdError.classList.add('hidden');

  const id = dom.inputProdId.value.trim();
  const payload = {
    sku: dom.inputProdSku.value.trim().toUpperCase(),
    nombre: dom.inputProdNombre.value.trim(),
    categoria: dom.inputProdCategoria.value,
    precio: Number(dom.inputProdPrecio.value),
    icono: dom.inputProdIcono.value || 'ri-tools-line',
  };

  try {
    const url = id ? `/api/productos/${id}` : '/api/productos';
    const method = id ? 'PUT' : 'POST';

    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();

    if (!res.ok) {
      dom.modalProdError.textContent = data.error || 'Error al guardar el producto.';
      dom.modalProdError.classList.remove('hidden');
      return;
    }

    cerrarModalProducto();
  } catch (err) {
    dom.modalProdError.textContent = 'Error de conexión con el servidor.';
    dom.modalProdError.classList.remove('hidden');
  }
});

// Eliminar producto desde el modal de edición
dom.btnEliminarProducto.addEventListener('click', async () => {
  const id = dom.inputProdId.value.trim();
  if (!id) return;

  const nombre = dom.inputProdNombre.value;
  if (!confirm(`¿Seguro que deseas eliminar "${nombre}" del catálogo?`)) {
    return;
  }

  try {
    const res = await fetch(`/api/productos/${id}`, { method: 'DELETE' });
    if (res.ok) {
      cerrarModalProducto();
    }
  } catch (err) {
    console.error('Error al eliminar producto:', err);
  }
});

// Cerrar modal de comprobante de compra exitosa
dom.btnCerrarTransaccion.addEventListener('click', cerrarModalTransaccion);
dom.modalTransaccion.addEventListener('click', (e) => {
  if (e.target === dom.modalTransaccion) cerrarModalTransaccion();
});

dom.btnAcumular.addEventListener('click', () => {
  const total = obtenerTotalCarrito();
  if (total > 0) cambiarEstadoServidor('ACUMULAR', total);
});

dom.btnPagar.addEventListener('click', () => {
  const total = obtenerTotalCarrito();
  if (total > 0) cambiarEstadoServidor('PAGAR', total);
});

dom.btnCobroGeneral.addEventListener('click', () => {
  const total = obtenerTotalCarrito();
  if (total <= 0) return;

  abrirModalPreCheckout({
    tipoCheckout: 'GENERAL',
    usuario: {
      nombre: 'Cliente en General',
      uid_tarjeta: 'SIN TARJETA',
      puntos_actuales: 0,
      puntos_requeridos: total,
      puntos_faltantes: total,
    },
  });
});

dom.btnCancelarEspera.addEventListener('click', () => {
  cambiarEstadoServidor('IDLE', 0);
});

dom.btnCancelarCompra.addEventListener('click', cancelarCompraCompleta);
dom.btnCancelarCompraModal.addEventListener('click', cancelarCompraCompleta);

// Calculadora de efectivo recibido y cambio automático en modal de caja
dom.inputEfectivoRecibido.addEventListener('input', actualizarCalculoCambioMixto);

dom.btnBillExacto.addEventListener('click', () => {
  if (!contextoPagoMixto) return;
  dom.inputEfectivoRecibido.value = Number(contextoPagoMixto.faltante).toFixed(2);
  actualizarCalculoCambioMixto();
});

document.querySelectorAll('.bill-pill[data-bill]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const montoBillete = Number(btn.getAttribute('data-bill') || 0);
    dom.inputEfectivoRecibido.value = montoBillete.toFixed(2);
    actualizarCalculoCambioMixto();
  });
});

dom.btnConfirmarPagoMixto.addEventListener('click', async () => {
  if (!contextoPagoMixto) return;

  const efectivoRecibido = Number(dom.inputEfectivoRecibido.value || 0);
  if (efectivoRecibido < contextoPagoMixto.faltante) return;

  try {
    if (contextoPagoMixto.tipoCheckout === 'GENERAL') {
      const res = await fetch('/api/cobro-general', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          total: contextoPagoMixto.totalCompra,
          efectivo_recibido: efectivoRecibido,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'No se pudo procesar el cobro en general.');
      }
      return;
    }

    const res = await fetch('/api/finalizar-compra', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tipo_checkout: contextoPagoMixto.tipoCheckout,
        uid_tarjeta: contextoPagoMixto.uid_tarjeta,
        total_compra: contextoPagoMixto.totalCompra,
        efectivo_recibido: efectivoRecibido,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      alert(data.error || 'Error al finalizar la compra.');
    }
  } catch (err) {
    console.error('Error al confirmar compra:', err);
  }
});

dom.btnVaciarCarrito.addEventListener('click', vaciarCarrito);

dom.btnLimpiarBitacora.addEventListener('click', () => {
  dom.terminalLog.innerHTML = '';
});

dom.btnAbrirModalManual.addEventListener('click', () => {
  abrirModalRegistro({ uid: '', esAlertaSeguridad: false });
});

dom.btnCerrarModal.addEventListener('click', cerrarModalRegistro);

dom.modalRegistro.addEventListener('click', (e) => {
  if (e.target === dom.modalRegistro) cerrarModalRegistro();
});

dom.formRegistro.addEventListener('submit', async (e) => {
  e.preventDefault();
  dom.modalErrorMsg.classList.add('hidden');

  const uid_tarjeta = dom.inputUidNuevo.value.trim().toUpperCase();
  const nombre = dom.inputNombreNuevo.value.trim();
  const puntos_actuales = Number(dom.inputPuntosIniciales.value) || 0;

  try {
    const res = await fetch('/api/usuarios', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uid_tarjeta, nombre, puntos_actuales }),
    });
    const data = await res.json();

    if (!res.ok) {
      dom.modalErrorMsg.textContent =
        data.error || 'Error al registrar tarjeta.';
      dom.modalErrorMsg.classList.remove('hidden');
      return;
    }

    cerrarModalRegistro();
  } catch (err) {
    dom.modalErrorMsg.textContent = 'Error de conexión con el servidor.';
    dom.modalErrorMsg.classList.remove('hidden');
  }
});

// Eventos Socket.IO
socket.on('connect', () => {
  dom.socketBadge.className = 'status-pill status-online';
  dom.socketText.textContent = 'Servidor Online';
});

socket.on('disconnect', () => {
  dom.socketBadge.className = 'status-pill status-offline';
  dom.socketText.textContent = 'Servidor Offline';
});

socket.on('init:datos', (datos) => {
  if (datos.catalogo) {
    catalogo = datos.catalogo;
    renderizarCatalogo();
  }
  if (datos.usuarios) {
    renderizarUsuarios(datos.usuarios);
  }
  if (datos.estadoPOS) {
    actualizarBannerEstado(datos.estadoPOS);
  }
  if (datos.estadoESP32) {
    actualizarEstadoESP32(datos.estadoESP32);
  }
  if (Array.isArray(datos.bitacora)) {
    dom.terminalLog.innerHTML = '';
    datos.bitacora.forEach((ev) => agregarEventoBitacora(ev, false));
  }
});

socket.on('catalogo:actualizado', (nuevoCatalogo) => {
  catalogo = nuevoCatalogo;
  renderizarCatalogo();
  sincronizarCarritoConCatalogo();
});

socket.on('esp32:estado', (infoESP32) => {
  actualizarEstadoESP32(infoESP32);
});

socket.on('pos:estado', (nuevoEstado) => {
  actualizarBannerEstado(nuevoEstado);
});

socket.on('usuarios:actualizados', (usuarios) => {
  renderizarUsuarios(usuarios);
});

socket.on('bitacora:evento', (evento) => {
  agregarEventoBitacora(evento, true);
});

socket.on('pos:transaccion_exitosa', (resultado) => {
  carrito = [];
  renderizarCatalogo();
  renderizarCarrito();
  mostrarModalCompraExitosa(resultado);
});

socket.on('pos:pre_checkout', (datos) => {
  abrirModalPreCheckout(datos);
});

socket.on('pos:transaccion_rechazada', (resultado) => {
  abrirModalPreCheckout(resultado);
});

socket.on('rfid:lectura', (consulta) => {
  const u = consulta.usuario || {};
  dom.readerBanner.className = 'rfid-state-box state-waiting-accumulate';
  dom.readerIcon.className = 'ri-bank-card-line';
  dom.readerTitle.textContent = `TARJETA DETECTADA: ${(u.nombre || 'CLIENTE').toUpperCase()} (${u.uid_tarjeta || '—'})`;
  dom.readerSubtitle.textContent = `Saldo disponible: ${Number(u.puntos_actuales || 0).toFixed(2)} PTS — Selecciona productos y haz clic en Acumular o Pagar.`;

  setTimeout(() => {
    if (!estadoPOS.esperandoTarjeta) {
      actualizarBannerEstado(estadoPOS);
    }
  }, 6000);
});

socket.on('rfid:desconocido', (payload) => {
  abrirModalRegistro({
    uid: payload.uid,
    esAlertaSeguridad: true,
  });
});
