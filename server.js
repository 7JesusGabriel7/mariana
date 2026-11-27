require('dotenv').config();
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const { Server } = require('socket.io');

const Material = require('./models/Material');
const Cliente = require('./models/Cliente');
const Venta = require('./models/Venta');
const CuentaUsuario = require('./models/CuentaUsuario');
const CorteCaja = require('./models/CorteCaja');
const {
  hashPassword,
  CUENTAS_INICIALES,
  MATERIALES_INICIALES,
  CLIENTES_INICIALES,
  generarVentasImaginarias,
} = require('./seedData');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
  },
});

const PORT = process.env.PORT || 3000;
const MONGO_URI =
  process.env.MONGO_URI || 'mongodb://localhost:27017/casa_materiales_pos';

mongoose.set('bufferCommands', false);

app.set('trust proxy', 1);
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/health', (req, res) => {
  res.status(200).json({
    ok: true,
    status: 'UP',
    sistema: 'Casa de Materiales POS',
    mongoConectado: mongoose.connection.readyState === 1,
  });
});

// ============================================================================
// 1. SESIONES DE AUTENTICACION Y CAPA DE PERSISTENCIA HIBRIDA (MONGO + MEMORIA)
// ============================================================================
const sesionesActivas = new Map(); // token -> { id, username, nombre, rol, loginAt }

let cuentasMemoria = CUENTAS_INICIALES.map((c, idx) => ({
  id: `usr-${idx + 1}`,
  ...c,
}));

let materialesMemoria = MATERIALES_INICIALES.map((m, idx) => ({
  id: `mat-${idx + 1}`,
  ...m,
}));

let clientesMemoria = CLIENTES_INICIALES.map((c, idx) => ({
  id: c.id_seed || `cli-${idx + 1}`,
  nombre: c.nombre,
  tipo: c.tipo,
  rfc: c.rfc,
  telefono: c.telefono,
  direccion: c.direccion,
  limite_credito: c.limite_credito,
  saldo_pendiente: c.saldo_pendiente,
}));

let ventasMemoria = generarVentasImaginarias(
  materialesMemoria,
  clientesMemoria
).map((v, idx) => ({
  id: `vta-${idx + 1}`,
  ...v,
}));

const inicioHoy = new Date();
inicioHoy.setHours(7, 30, 0, 0);

let cortesMemoria = [
  {
    id: 'corte-prev-1',
    folio_corte: 'CORTE-2026-0098',
    fecha_apertura: new Date(inicioHoy.getTime() - 24 * 60 * 60 * 1000),
    fecha_cierre: new Date(inicioHoy.getTime() - 13 * 60 * 60 * 1000),
    cajero: 'Sofía Ramírez',
    fondo_inicial: 2500,
    ventas_efectivo: 8420,
    ventas_tarjeta: 12350,
    ventas_transferencia: 16890,
    ventas_credito: 4500,
    abonos_efectivo: 2000,
    efectivo_esperado: 12920,
    efectivo_contado: 12920,
    diferencia: 0,
    total_operaciones: 14,
    notas: 'Cierre sin novedades. Fondo guardado para turno siguiente.',
    estado: 'CERRADO',
  },
  {
    id: 'corte-actual',
    folio_corte: 'CORTE-2026-0099',
    fecha_apertura: inicioHoy,
    fecha_cierre: null,
    cajero: 'Sofía Ramírez',
    fondo_inicial: 2500,
    ventas_efectivo: 0,
    ventas_tarjeta: 0,
    ventas_transferencia: 0,
    ventas_credito: 0,
    abonos_efectivo: 1500,
    efectivo_esperado: 4000,
    efectivo_contado: 0,
    diferencia: 0,
    total_operaciones: 0,
    notas: '',
    estado: 'ABIERTO',
  },
];

function mongoConectado() {
  return mongoose.connection.readyState === 1;
}

function normalizarDoc(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  obj.id = obj.id || (obj._id ? obj._id.toString() : undefined);
  return obj;
}

// ============================================================================
// 2. HELPERS DE DATOS (SOPORTAN MONGODB Y FALLBACK EN MEMORIA)
// ============================================================================
async function obtenerMateriales() {
  if (!mongoConectado()) {
    return [...materialesMemoria].sort((a, b) => a.sku.localeCompare(b.sku));
  }
  const docs = await Material.find().sort({ sku: 1 });
  return docs.map(normalizarDoc);
}

async function obtenerClientes() {
  if (!mongoConectado()) {
    return [...clientesMemoria];
  }
  const docs = await Cliente.find().sort({ createdAt: 1 });
  return docs.map(normalizarDoc);
}

async function obtenerVentas() {
  if (!mongoConectado()) {
    return [...ventasMemoria].sort(
      (a, b) => new Date(b.fecha) - new Date(a.fecha)
    );
  }
  const docs = await Venta.find().sort({ fecha: -1 });
  return docs.map(normalizarDoc);
}

async function obtenerCortes() {
  if (!mongoConectado()) {
    return [...cortesMemoria].sort(
      (a, b) => new Date(b.fecha_apertura) - new Date(a.fecha_apertura)
    );
  }
  const docs = await CorteCaja.find().sort({ fecha_apertura: -1 });
  return docs.map(normalizarDoc);
}

async function generarSiguienteSku() {
  const materiales = await obtenerMateriales();
  let maxNum = 0;
  materiales.forEach((m) => {
    const match = String(m.sku || '').match(/MAT-(\d+)/i);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  });
  return `MAT-${String(maxNum + 1).padStart(3, '0')}`;
}

async function generarSiguienteFolio(tipoDocumento = 'VENTA') {
  const prefijo = tipoDocumento === 'COTIZACION' ? 'COT' : 'VTA';
  const ventas = await obtenerVentas();
  let maxNum = tipoDocumento === 'COTIZACION' ? 200 : 1000;
  ventas.forEach((v) => {
    const regex = new RegExp(`^${prefijo}-\\d{4}-(\\d+)$`, 'i');
    const match = String(v.folio || '').match(regex);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  });
  const anio = new Date().getFullYear();
  return `${prefijo}-${anio}-${String(maxNum + 1).padStart(4, '0')}`;
}

async function calcularCorteActual() {
  const cortes = await obtenerCortes();
  let abierto = cortes.find((c) => c.estado === 'ABIERTO');

  if (!abierto) {
    abierto = {
      id: `corte-${Date.now()}`,
      folio_corte: `CORTE-${new Date().getFullYear()}-${String(cortes.length + 100).padStart(4, '0')}`,
      fecha_apertura: new Date(),
      fecha_cierre: null,
      cajero: 'Administrador',
      fondo_inicial: 2500,
      abonos_efectivo: 0,
      estado: 'ABIERTO',
    };
    if (mongoConectado()) {
      const creado = await CorteCaja.create(abierto);
      abierto = normalizarDoc(creado);
    } else {
      cortesMemoria.push(abierto);
    }
  }

  const ventas = await obtenerVentas();
  const aperturaTs = new Date(abierto.fecha_apertura).getTime();

  const ventasTurno = ventas.filter(
    (v) =>
      v.tipo_documento === 'VENTA' &&
      v.estado === 'COMPLETADA' &&
      new Date(v.fecha).getTime() >= aperturaTs
  );

  let ventasEfectivo = 0;
  let ventasTarjeta = 0;
  let ventasTransferencia = 0;
  let ventasCredito = 0;

  ventasTurno.forEach((v) => {
    if (v.metodo_pago === 'EFECTIVO') ventasEfectivo += Number(v.total || 0);
    else if (v.metodo_pago === 'TARJETA') ventasTarjeta += Number(v.total || 0);
    else if (v.metodo_pago === 'TRANSFERENCIA')
      ventasTransferencia += Number(v.total || 0);
    else if (v.metodo_pago === 'CREDITO') ventasCredito += Number(v.total || 0);
  });

  const fondoInicial = Number(abierto.fondo_inicial || 0);
  const abonosEfectivo = Number(abierto.abonos_efectivo || 0);
  const efectivoEsperado = Number(
    (fondoInicial + ventasEfectivo + abonosEfectivo).toFixed(2)
  );
  const totalTurno = Number(
    (
      ventasEfectivo +
      ventasTarjeta +
      ventasTransferencia +
      ventasCredito
    ).toFixed(2)
  );

  return {
    ...abierto,
    ventas_efectivo: Number(ventasEfectivo.toFixed(2)),
    ventas_tarjeta: Number(ventasTarjeta.toFixed(2)),
    ventas_transferencia: Number(ventasTransferencia.toFixed(2)),
    ventas_credito: Number(ventasCredito.toFixed(2)),
    abonos_efectivo: Number(abonosEfectivo.toFixed(2)),
    efectivo_esperado: efectivoEsperado,
    total_turno: totalTurno,
    total_operaciones: ventasTurno.length,
  };
}

async function calcularDashboard() {
  const [materiales, clientes, ventas] = await Promise.all([
    obtenerMateriales(),
    obtenerClientes(),
    obtenerVentas(),
  ]);

  const ahora = new Date();
  const inicioDia = new Date(
    ahora.getFullYear(),
    ahora.getMonth(),
    ahora.getDate()
  );
  const hace7Dias = new Date(inicioDia);
  hace7Dias.setDate(hace7Dias.getDate() - 6);

  const ventasCompletadas = ventas.filter(
    (v) => v.tipo_documento === 'VENTA' && v.estado === 'COMPLETADA'
  );
  const cotizacionesPendientes = ventas.filter(
    (v) => v.tipo_documento === 'COTIZACION' && v.estado === 'PENDIENTE'
  );

  const ventasHoy = ventasCompletadas.filter(
    (v) => new Date(v.fecha) >= inicioDia
  );
  const ventas7Dias = ventasCompletadas.filter(
    (v) => new Date(v.fecha) >= hace7Dias
  );

  const ingresosHoy = Number(
    ventasHoy.reduce((acc, v) => acc + Number(v.total || 0), 0).toFixed(2)
  );
  const ingresos7Dias = Number(
    ventas7Dias.reduce((acc, v) => acc + Number(v.total || 0), 0).toFixed(2)
  );
  const ticketPromedio =
    ventasCompletadas.length > 0
      ? Number(
          (
            ventasCompletadas.reduce((a, v) => a + Number(v.total || 0), 0) /
            ventasCompletadas.length
          ).toFixed(2)
        )
      : 0;

  const stockBajo = materiales.filter(
    (m) => Number(m.stock) <= Number(m.stock_minimo)
  );
  const valorInventario = Number(
    materiales
      .reduce((acc, m) => acc + Number(m.stock) * Number(m.precio_venta), 0)
      .toFixed(2)
  );
  const cuentasPorCobrar = Number(
    clientes
      .reduce((acc, c) => acc + Number(c.saldo_pendiente || 0), 0)
      .toFixed(2)
  );

  // Gráfica de ventas últimos 7 días
  const diasSemana = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const serie7Dias = [];
  for (let i = 6; i >= 0; i--) {
    const dia = new Date(inicioDia);
    dia.setDate(dia.getDate() - i);
    const sigDia = new Date(dia);
    sigDia.setDate(sigDia.getDate() + 1);

    const delDia = ventasCompletadas.filter((v) => {
      const fv = new Date(v.fecha);
      return fv >= dia && fv < sigDia;
    });

    const totalDia = Number(
      delDia.reduce((acc, v) => acc + Number(v.total || 0), 0).toFixed(2)
    );
    serie7Dias.push({
      etiqueta: i === 0 ? 'Hoy' : diasSemana[dia.getDay()],
      fecha: dia.toISOString().slice(0, 10),
      total: totalDia,
      operaciones: delDia.length,
    });
  }

  // Desglose por categoría y top materiales
  const mapCategorias = {};
  const mapTopMateriales = {};
  const mapMetodos = {
    EFECTIVO: 0,
    TARJETA: 0,
    TRANSFERENCIA: 0,
    CREDITO: 0,
  };

  ventasCompletadas.forEach((v) => {
    if (mapMetodos[v.metodo_pago] !== undefined) {
      mapMetodos[v.metodo_pago] = Number(
        (mapMetodos[v.metodo_pago] + Number(v.total || 0)).toFixed(2)
      );
    }

    (v.items || []).forEach((it) => {
      const cat = it.categoria || 'General';
      mapCategorias[cat] = Number(
        ((mapCategorias[cat] || 0) + Number(it.subtotal || 0)).toFixed(2)
      );

      if (!mapTopMateriales[it.sku]) {
        mapTopMateriales[it.sku] = {
          sku: it.sku,
          nombre: it.nombre,
          unidad: it.unidad,
          cantidad: 0,
          ingresos: 0,
        };
      }
      mapTopMateriales[it.sku].cantidad += Number(it.cantidad || 0);
      mapTopMateriales[it.sku].ingresos = Number(
        (
          mapTopMateriales[it.sku].ingresos + Number(it.subtotal || 0)
        ).toFixed(2)
      );
    });
  });

  const porCategoria = Object.entries(mapCategorias)
    .map(([categoria, total]) => ({ categoria, total }))
    .sort((a, b) => b.total - a.total);

  const topMateriales = Object.values(mapTopMateriales)
    .sort((a, b) => b.ingresos - a.ingresos)
    .slice(0, 6);

  return {
    kpis: {
      ingresosHoy,
      operacionesHoy: ventasHoy.length,
      ingresos7Dias,
      operaciones7Dias: ventas7Dias.length,
      ticketPromedio,
      stockBajoCount: stockBajo.length,
      valorInventario,
      cuentasPorCobrar,
      cotizacionesPendientes: cotizacionesPendientes.length,
    },
    serie7Dias,
    porCategoria,
    porMetodoPago: mapMetodos,
    topMateriales,
    alertasStock: stockBajo.slice(0, 8),
  };
}

async function emitirActualizacionGlobal() {
  const [materiales, clientes, ventas, dashboard, corteActual, cortes] =
    await Promise.all([
      obtenerMateriales(),
      obtenerClientes(),
      obtenerVentas(),
      calcularDashboard(),
      calcularCorteActual(),
      obtenerCortes(),
    ]);

  io.emit('pos:sync', {
    materiales,
    clientes,
    ventas,
    dashboard,
    corteActual,
    historialCortes: cortes.filter((c) => c.estado === 'CERRADO'),
  });
}

// ============================================================================
// 3. MIDDLEWARE DE AUTENTICACION
// ============================================================================
function requerirAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';

  if (!token || !sesionesActivas.has(token)) {
    return res.status(401).json({
      ok: false,
      error: 'Sesión no válida o expirada. Inicia sesión nuevamente.',
    });
  }

  req.usuarioActual = sesionesActivas.get(token);
  req.tokenActual = token;
  next();
}

// ============================================================================
// 4. CONEXION A MONGODB Y SEMILLA INICIAL
// ============================================================================
async function conectarBaseDeDatos() {
  try {
    await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    console.log(`[OK] Conectado a MongoDB: ${MONGO_URI}`);

    if ((await CuentaUsuario.countDocuments()) === 0) {
      await CuentaUsuario.insertMany(CUENTAS_INICIALES);
      console.log('[SEED] Cuentas de acceso creadas (admin, cajero, almacen)');
    }

    let docsMateriales = await Material.find();
    if (docsMateriales.length === 0) {
      docsMateriales = await Material.insertMany(MATERIALES_INICIALES);
      console.log(
        `[SEED] ${docsMateriales.length} materiales de construcción insertados`
      );
    }

    let docsClientes = await Cliente.find();
    if (docsClientes.length === 0) {
      docsClientes = await Cliente.insertMany(
        CLIENTES_INICIALES.map(({ id_seed, ...rest }) => rest)
      );
      console.log(`[SEED] ${docsClientes.length} clientes registrados`);
    }

    if ((await Venta.countDocuments()) === 0) {
      const matNorm = docsMateriales.map(normalizarDoc);
      const cliNorm = docsClientes.map(normalizarDoc);
      const ventasSeed = generarVentasImaginarias(matNorm, cliNorm);
      await Venta.insertMany(ventasSeed);
      console.log(
        `[SEED] ${ventasSeed.length} ventas y cotizaciones imaginarias generadas`
      );
    }

    if ((await CorteCaja.countDocuments()) === 0) {
      await CorteCaja.insertMany(
        cortesMemoria.map(({ id, ...rest }) => rest)
      );
      console.log('[SEED] Turno de caja inicial creado');
    }
  } catch (error) {
    console.warn(
      '[AVISO] MongoDB no disponible; operando con base de datos en memoria precargada:',
      error.message
    );
    setTimeout(conectarBaseDeDatos, 12000);
  }
}

// ============================================================================
// 5. ENDPOINTS DE AUTENTICACION (LOGIN / LOGOUT / SESION)
// ============================================================================
app.post('/api/auth/login', async (req, res) => {
  try {
    const username = String(req.body.username || '')
      .trim()
      .toLowerCase();
    const password = String(req.body.password || '');

    if (!username || !password) {
      return res.status(400).json({
        ok: false,
        error: 'Ingresa tu usuario y contraseña.',
      });
    }

    const hash = hashPassword(password);
    let cuenta = null;

    if (mongoConectado()) {
      const doc = await CuentaUsuario.findOne({ username, activo: true });
      cuenta = normalizarDoc(doc);
    } else {
      cuenta = cuentasMemoria.find(
        (c) => c.username === username && c.activo
      );
    }

    if (!cuenta || cuenta.password_hash !== hash) {
      return res.status(401).json({
        ok: false,
        error: 'Usuario o contraseña incorrectos.',
      });
    }

    const token = crypto.randomBytes(24).toString('hex');
    const sesion = {
      id: cuenta.id,
      username: cuenta.username,
      nombre: cuenta.nombre,
      rol: cuenta.rol,
      loginAt: new Date().toISOString(),
    };

    sesionesActivas.set(token, sesion);

    res.json({
      ok: true,
      token,
      user: sesion,
    });
  } catch (error) {
    res.status(500).json({
      ok: false,
      error: 'Error al iniciar sesión.',
      detalle: error.message,
    });
  }
});

app.get('/api/auth/me', requerirAuth, (req, res) => {
  res.json({ ok: true, user: req.usuarioActual });
});

app.post('/api/auth/logout', requerirAuth, (req, res) => {
  sesionesActivas.delete(req.tokenActual);
  res.json({ ok: true });
});

// ============================================================================
// 6. ENDPOINT BOOTSTRAP Y DASHBOARD
// ============================================================================
app.get('/api/bootstrap', requerirAuth, async (req, res) => {
  try {
    const [materiales, clientes, ventas, dashboard, corteActual, cortes] =
      await Promise.all([
        obtenerMateriales(),
        obtenerClientes(),
        obtenerVentas(),
        calcularDashboard(),
        calcularCorteActual(),
        obtenerCortes(),
      ]);

    res.json({
      ok: true,
      user: req.usuarioActual,
      materiales,
      clientes,
      ventas,
      dashboard,
      corteActual,
      historialCortes: cortes.filter((c) => c.estado === 'CERRADO'),
    });
  } catch (error) {
    res.status(500).json({
      ok: false,
      error: 'Error al cargar datos del sistema.',
      detalle: error.message,
    });
  }
});

app.get('/api/dashboard', requerirAuth, async (req, res) => {
  try {
    const dashboard = await calcularDashboard();
    res.json({ ok: true, dashboard });
  } catch (error) {
    res.status(500).json({ ok: false, error: 'Error al calcular métricas.' });
  }
});

// ============================================================================
// 7. CRUD DE MATERIALES E INVENTARIO
// ============================================================================
app.get('/api/materiales', requerirAuth, async (req, res) => {
  try {
    const materiales = await obtenerMateriales();
    res.json({ ok: true, materiales });
  } catch (error) {
    res.status(500).json({ ok: false, error: 'Error al consultar materiales.' });
  }
});

app.post('/api/materiales', requerirAuth, async (req, res) => {
  try {
    const {
      nombre,
      categoria,
      unidad,
      precio_compra,
      precio_venta,
      stock,
      stock_minimo,
      proveedor,
      icono,
    } = req.body;

    if (!nombre || !precio_venta || Number(precio_venta) <= 0) {
      return res.status(400).json({
        ok: false,
        error: 'El nombre y un precio de venta mayor a 0 son obligatorios.',
      });
    }

    const sku = await generarSiguienteSku();
    const datos = {
      sku,
      nombre: String(nombre).trim(),
      categoria: String(categoria || 'Cementos y Morteros').trim(),
      unidad: String(unidad || 'Pieza').trim(),
      precio_compra: Math.max(0, Number(precio_compra) || 0),
      precio_venta: Number(Number(precio_venta).toFixed(2)),
      stock: Math.max(0, Number(stock) || 0),
      stock_minimo: Math.max(0, Number(stock_minimo) || 10),
      proveedor: String(proveedor || 'Distribuidora Nacional').trim(),
      icono: String(icono || 'ri-building-4-line').trim(),
    };

    let creado;
    if (mongoConectado()) {
      creado = normalizarDoc(await Material.create(datos));
    } else {
      creado = { id: `mat-${Date.now()}`, ...datos };
      materialesMemoria.push(creado);
    }

    await emitirActualizacionGlobal();
    res.status(201).json({ ok: true, material: creado });
  } catch (error) {
    res.status(500).json({
      ok: false,
      error: 'Error al crear material.',
      detalle: error.message,
    });
  }
});

app.put('/api/materiales/:id', requerirAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const {
      nombre,
      categoria,
      unidad,
      precio_compra,
      precio_venta,
      stock,
      stock_minimo,
      proveedor,
      icono,
    } = req.body;

    if (!nombre || !precio_venta || Number(precio_venta) <= 0) {
      return res.status(400).json({
        ok: false,
        error: 'El nombre y un precio de venta válido son obligatorios.',
      });
    }

    const cambios = {
      nombre: String(nombre).trim(),
      categoria: String(categoria || 'Cementos y Morteros').trim(),
      unidad: String(unidad || 'Pieza').trim(),
      precio_compra: Math.max(0, Number(precio_compra) || 0),
      precio_venta: Number(Number(precio_venta).toFixed(2)),
      stock: Math.max(0, Number(stock) || 0),
      stock_minimo: Math.max(0, Number(stock_minimo) || 10),
      proveedor: String(proveedor || 'Distribuidora Nacional').trim(),
      icono: String(icono || 'ri-building-4-line').trim(),
    };

    let actualizado = null;
    if (mongoConectado()) {
      const doc = await Material.findByIdAndUpdate(id, cambios, {
        new: true,
        runValidators: true,
      });
      actualizado = normalizarDoc(doc);
    } else {
      const idx = materialesMemoria.findIndex((m) => String(m.id) === String(id));
      if (idx !== -1) {
        materialesMemoria[idx] = { ...materialesMemoria[idx], ...cambios };
        actualizado = materialesMemoria[idx];
      }
    }

    if (!actualizado) {
      return res.status(404).json({ ok: false, error: 'Material no encontrado.' });
    }

    await emitirActualizacionGlobal();
    res.json({ ok: true, material: actualizado });
  } catch (error) {
    res.status(500).json({
      ok: false,
      error: 'Error al actualizar material.',
      detalle: error.message,
    });
  }
});

app.post('/api/materiales/:id/stock', requerirAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const cantidad = Number(req.body.cantidad || 0);
    const tipo = req.body.tipo === 'AJUSTE' ? 'AJUSTE' : 'ENTRADA';

    if (isNaN(cantidad) || (tipo === 'ENTRADA' && cantidad <= 0)) {
      return res.status(400).json({
        ok: false,
        error: 'Ingresa una cantidad válida.',
      });
    }

    let actualizado = null;
    if (mongoConectado()) {
      const doc = await Material.findById(id);
      if (doc) {
        doc.stock =
          tipo === 'ENTRADA'
            ? Number((doc.stock + cantidad).toFixed(2))
            : Math.max(0, Number(cantidad.toFixed(2)));
        await doc.save();
        actualizado = normalizarDoc(doc);
      }
    } else {
      const idx = materialesMemoria.findIndex((m) => String(m.id) === String(id));
      if (idx !== -1) {
        materialesMemoria[idx].stock =
          tipo === 'ENTRADA'
            ? Number((materialesMemoria[idx].stock + cantidad).toFixed(2))
            : Math.max(0, Number(cantidad.toFixed(2)));
        actualizado = materialesMemoria[idx];
      }
    }

    if (!actualizado) {
      return res.status(404).json({ ok: false, error: 'Material no encontrado.' });
    }

    await emitirActualizacionGlobal();
    res.json({ ok: true, material: actualizado });
  } catch (error) {
    res.status(500).json({ ok: false, error: 'Error al ajustar stock.' });
  }
});

app.delete('/api/materiales/:id', requerirAuth, async (req, res) => {
  try {
    const { id } = req.params;
    let eliminado = null;

    if (mongoConectado()) {
      eliminado = normalizarDoc(await Material.findByIdAndDelete(id));
    } else {
      const idx = materialesMemoria.findIndex((m) => String(m.id) === String(id));
      if (idx !== -1) eliminado = materialesMemoria.splice(idx, 1)[0];
    }

    if (!eliminado) {
      return res.status(404).json({ ok: false, error: 'Material no encontrado.' });
    }

    await emitirActualizacionGlobal();
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ ok: false, error: 'Error al eliminar material.' });
  }
});

// ============================================================================
// 8. CLIENTES Y CUENTAS POR COBRAR (CREDITO Y ABONOS)
// ============================================================================
app.get('/api/clientes', requerirAuth, async (req, res) => {
  try {
    const clientes = await obtenerClientes();
    res.json({ ok: true, clientes });
  } catch (error) {
    res.status(500).json({ ok: false, error: 'Error al consultar clientes.' });
  }
});

app.post('/api/clientes', requerirAuth, async (req, res) => {
  try {
    const { nombre, tipo, rfc, telefono, direccion, limite_credito } = req.body;
    if (!nombre || !String(nombre).trim()) {
      return res.status(400).json({
        ok: false,
        error: 'El nombre o razón social del cliente es obligatorio.',
      });
    }

    const datos = {
      nombre: String(nombre).trim(),
      tipo: tipo || 'Constructor',
      rfc: String(rfc || 'XAXX010101000')
        .trim()
        .toUpperCase(),
      telefono: String(telefono || '').trim(),
      direccion: String(direccion || '').trim(),
      limite_credito: Math.max(0, Number(limite_credito) || 0),
      saldo_pendiente: 0,
    };

    let creado;
    if (mongoConectado()) {
      creado = normalizarDoc(await Cliente.create(datos));
    } else {
      creado = { id: `cli-${Date.now()}`, ...datos };
      clientesMemoria.push(creado);
    }

    await emitirActualizacionGlobal();
    res.status(201).json({ ok: true, cliente: creado });
  } catch (error) {
    res.status(500).json({ ok: false, error: 'Error al registrar cliente.' });
  }
});

app.post('/api/clientes/:id/abono', requerirAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const monto = Number(Number(req.body.monto || 0).toFixed(2));
    const metodo = req.body.metodo_pago || 'EFECTIVO';

    if (isNaN(monto) || monto <= 0) {
      return res.status(400).json({
        ok: false,
        error: 'El monto del abono debe ser mayor a $0.00.',
      });
    }

    let clienteActualizado = null;
    if (mongoConectado()) {
      const doc = await Cliente.findById(id);
      if (!doc) {
        return res.status(404).json({ ok: false, error: 'Cliente no encontrado.' });
      }
      if (monto > doc.saldo_pendiente) {
        return res.status(400).json({
          ok: false,
          error: `El abono ($${monto.toFixed(2)}) excede el saldo pendiente ($${doc.saldo_pendiente.toFixed(2)}).`,
        });
      }
      doc.saldo_pendiente = Number((doc.saldo_pendiente - monto).toFixed(2));
      await doc.save();
      clienteActualizado = normalizarDoc(doc);

      if (metodo === 'EFECTIVO') {
        const corteAbierto = await CorteCaja.findOne({ estado: 'ABIERTO' });
        if (corteAbierto) {
          corteAbierto.abonos_efectivo = Number(
            ((corteAbierto.abonos_efectivo || 0) + monto).toFixed(2)
          );
          await corteAbierto.save();
        }
      }
    } else {
      const idx = clientesMemoria.findIndex((c) => String(c.id) === String(id));
      if (idx === -1) {
        return res.status(404).json({ ok: false, error: 'Cliente no encontrado.' });
      }
      if (monto > clientesMemoria[idx].saldo_pendiente) {
        return res.status(400).json({
          ok: false,
          error: `El abono ($${monto.toFixed(2)}) excede el saldo pendiente ($${clientesMemoria[idx].saldo_pendiente.toFixed(2)}).`,
        });
      }
      clientesMemoria[idx].saldo_pendiente = Number(
        (clientesMemoria[idx].saldo_pendiente - monto).toFixed(2)
      );
      clienteActualizado = clientesMemoria[idx];

      if (metodo === 'EFECTIVO') {
        const corteAbierto = cortesMemoria.find((c) => c.estado === 'ABIERTO');
        if (corteAbierto) {
          corteAbierto.abonos_efectivo = Number(
            ((corteAbierto.abonos_efectivo || 0) + monto).toFixed(2)
          );
        }
      }
    }

    await emitirActualizacionGlobal();
    res.json({ ok: true, cliente: clienteActualizado });
  } catch (error) {
    res.status(500).json({ ok: false, error: 'Error al registrar abono.' });
  }
});

// ============================================================================
// 9. VENTAS, COTIZACIONES, CANCELACIONES Y CONVERSIONES
// ============================================================================
app.get('/api/ventas', requerirAuth, async (req, res) => {
  try {
    const ventas = await obtenerVentas();
    res.json({ ok: true, ventas });
  } catch (error) {
    res.status(500).json({ ok: false, error: 'Error al consultar ventas.' });
  }
});

app.post('/api/ventas', requerirAuth, async (req, res) => {
  try {
    const {
      tipo_documento = 'VENTA',
      cliente_id,
      items = [],
      descuento_pct = 0,
      iva_aplicado = true,
      flete_monto = 0,
      metodo_pago = 'EFECTIVO',
      efectivo_recibido = 0,
      tipo_entrega = 'MOSTRADOR',
      direccion_entrega = '',
      notas = '',
    } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        ok: false,
        error: 'Agrega al menos un material a la orden.',
      });
    }

    const materiales = await obtenerMateriales();
    const clientes = await obtenerClientes();
    const cliente =
      clientes.find((c) => String(c.id) === String(cliente_id)) || clientes[0];

    const itemsProcesados = [];
    for (const rawItem of items) {
      const mat = materiales.find(
        (m) =>
          String(m.id) === String(rawItem.material_id) ||
          m.sku === rawItem.sku
      );
      if (!mat) {
        return res.status(400).json({
          ok: false,
          error: `Material no encontrado en inventario (${rawItem.sku || rawItem.material_id}).`,
        });
      }

      const cantidad = Number(rawItem.cantidad || 0);
      if (cantidad <= 0) {
        return res.status(400).json({
          ok: false,
          error: `Cantidad inválida para ${mat.nombre}.`,
        });
      }

      if (tipo_documento === 'VENTA' && cantidad > Number(mat.stock)) {
        return res.status(400).json({
          ok: false,
          error: `Stock insuficiente para "${mat.nombre}" (Disponible: ${mat.stock} ${mat.unidad}).`,
        });
      }

      itemsProcesados.push({
        material_id: String(mat.id),
        sku: mat.sku,
        nombre: mat.nombre,
        categoria: mat.categoria,
        unidad: mat.unidad,
        cantidad,
        precio_unitario: Number(mat.precio_venta),
        subtotal: Number((Number(mat.precio_venta) * cantidad).toFixed(2)),
      });
    }

    const subtotal = Number(
      itemsProcesados.reduce((acc, it) => acc + it.subtotal, 0).toFixed(2)
    );
    const descPct = Math.min(50, Math.max(0, Number(descuento_pct) || 0));
    const descuento_monto = Number(((subtotal * descPct) / 100).toFixed(2));
    const base = Number((subtotal - descuento_monto).toFixed(2));
    const iva_monto = iva_aplicado ? Number((base * 0.16).toFixed(2)) : 0;
    const flete =
      tipo_entrega === 'ENTREGA_OBRA'
        ? Math.max(0, Number(flete_monto) || 0)
        : 0;
    const total = Number((base + iva_monto + flete).toFixed(2));

    let efecRecibido = 0;
    let cambio = 0;

    if (tipo_documento === 'VENTA') {
      if (metodo_pago === 'EFECTIVO') {
        efecRecibido = Number(Number(efectivo_recibido || 0).toFixed(2));
        if (efecRecibido < total) {
          return res.status(400).json({
            ok: false,
            error: `El efectivo recibido ($${efecRecibido.toFixed(2)}) es menor al total ($${total.toFixed(2)}).`,
          });
        }
        cambio = Number((efecRecibido - total).toFixed(2));
      } else if (metodo_pago === 'CREDITO') {
        const disponible = Number(
          (
            Number(cliente.limite_credito || 0) -
            Number(cliente.saldo_pendiente || 0)
          ).toFixed(2)
        );
        if (Number(cliente.limite_credito || 0) <= 0) {
          return res.status(400).json({
            ok: false,
            error: `El cliente "${cliente.nombre}" no cuenta con línea de crédito autorizada.`,
          });
        }
        if (total > disponible) {
          return res.status(400).json({
            ok: false,
            error: `Crédito disponible insuficiente ($${disponible.toFixed(2)}) para cubrir $${total.toFixed(2)}.`,
          });
        }
      }
    }

    const folio = await generarSiguienteFolio(tipo_documento);
    const nuevaVentaDatos = {
      folio,
      fecha: new Date(),
      tipo_documento,
      estado: tipo_documento === 'COTIZACION' ? 'PENDIENTE' : 'COMPLETADA',
      cliente_id: String(cliente.id),
      cliente_nombre: cliente.nombre,
      cajero_nombre: req.usuarioActual.nombre,
      items: itemsProcesados,
      subtotal,
      descuento_pct: descPct,
      descuento_monto,
      iva_aplicado: Boolean(iva_aplicado),
      iva_monto,
      flete_monto: flete,
      total,
      metodo_pago:
        tipo_documento === 'COTIZACION' ? 'COTIZACION' : metodo_pago,
      efectivo_recibido: efecRecibido,
      cambio,
      tipo_entrega,
      direccion_entrega:
        tipo_entrega === 'ENTREGA_OBRA'
          ? String(direccion_entrega || cliente.direccion || '').trim()
          : '',
      notas: String(notas || '').trim(),
    };

    // Descontar inventario y actualizar crédito si es VENTA
    if (tipo_documento === 'VENTA') {
      if (mongoConectado()) {
        for (const it of itemsProcesados) {
          await Material.findByIdAndUpdate(it.material_id, {
            $inc: { stock: -it.cantidad },
          });
        }
        if (metodo_pago === 'CREDITO') {
          await Cliente.findByIdAndUpdate(cliente.id, {
            $inc: { saldo_pendiente: total },
          });
        }
      } else {
        itemsProcesados.forEach((it) => {
          const mat = materialesMemoria.find(
            (m) => String(m.id) === String(it.material_id)
          );
          if (mat) {
            mat.stock = Number(Math.max(0, mat.stock - it.cantidad).toFixed(2));
          }
        });
        if (metodo_pago === 'CREDITO') {
          const cli = clientesMemoria.find(
            (c) => String(c.id) === String(cliente.id)
          );
          if (cli) {
            cli.saldo_pendiente = Number(
              (cli.saldo_pendiente + total).toFixed(2)
            );
          }
        }
      }
    }

    let ventaGuardada;
    if (mongoConectado()) {
      ventaGuardada = normalizarDoc(await Venta.create(nuevaVentaDatos));
    } else {
      ventaGuardada = { id: `vta-${Date.now()}`, ...nuevaVentaDatos };
      ventasMemoria.unshift(ventaGuardada);
    }

    await emitirActualizacionGlobal();
    res.status(201).json({ ok: true, venta: ventaGuardada });
  } catch (error) {
    res.status(500).json({
      ok: false,
      error: 'Error al registrar la operación.',
      detalle: error.message,
    });
  }
});

app.post('/api/ventas/:id/cancelar', requerirAuth, async (req, res) => {
  try {
    const { id } = req.params;
    let venta = null;

    if (mongoConectado()) {
      const doc = await Venta.findById(id);
      if (!doc) {
        return res.status(404).json({ ok: false, error: 'Venta no encontrada.' });
      }
      if (doc.estado === 'CANCELADA') {
        return res
          .status(400)
          .json({ ok: false, error: 'Esta operación ya fue cancelada.' });
      }
      const eraVentaCompletada =
        doc.tipo_documento === 'VENTA' && doc.estado === 'COMPLETADA';

      doc.estado = 'CANCELADA';
      doc.notas =
        (doc.notas ? `${doc.notas} | ` : '') +
        `Cancelada por ${req.usuarioActual.nombre}`;
      await doc.save();

      if (eraVentaCompletada) {
        for (const it of doc.items) {
          await Material.findByIdAndUpdate(it.material_id, {
            $inc: { stock: it.cantidad },
          });
        }
        if (doc.metodo_pago === 'CREDITO') {
          const cli = await Cliente.findById(doc.cliente_id);
          if (cli) {
            cli.saldo_pendiente = Math.max(
              0,
              Number((cli.saldo_pendiente - doc.total).toFixed(2))
            );
            await cli.save();
          }
        }
      }
      venta = normalizarDoc(doc);
    } else {
      const idx = ventasMemoria.findIndex((v) => String(v.id) === String(id));
      if (idx === -1) {
        return res.status(404).json({ ok: false, error: 'Venta no encontrada.' });
      }
      if (ventasMemoria[idx].estado === 'CANCELADA') {
        return res
          .status(400)
          .json({ ok: false, error: 'Esta operación ya fue cancelada.' });
      }
      const eraVentaCompletada =
        ventasMemoria[idx].tipo_documento === 'VENTA' &&
        ventasMemoria[idx].estado === 'COMPLETADA';

      ventasMemoria[idx].estado = 'CANCELADA';
      ventasMemoria[idx].notas =
        (ventasMemoria[idx].notas ? `${ventasMemoria[idx].notas} | ` : '') +
        `Cancelada por ${req.usuarioActual.nombre}`;

      if (eraVentaCompletada) {
        ventasMemoria[idx].items.forEach((it) => {
          const mat = materialesMemoria.find(
            (m) => String(m.id) === String(it.material_id) || m.sku === it.sku
          );
          if (mat) mat.stock = Number((mat.stock + it.cantidad).toFixed(2));
        });
        if (ventasMemoria[idx].metodo_pago === 'CREDITO') {
          const cli = clientesMemoria.find(
            (c) => String(c.id) === String(ventasMemoria[idx].cliente_id)
          );
          if (cli) {
            cli.saldo_pendiente = Math.max(
              0,
              Number((cli.saldo_pendiente - ventasMemoria[idx].total).toFixed(2))
            );
          }
        }
      }
      venta = ventasMemoria[idx];
    }

    await emitirActualizacionGlobal();
    res.json({ ok: true, venta });
  } catch (error) {
    res.status(500).json({ ok: false, error: 'Error al cancelar operación.' });
  }
});

app.post('/api/ventas/:id/convertir', requerirAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const { metodo_pago = 'EFECTIVO', efectivo_recibido = 0 } = req.body;

    const ventas = await obtenerVentas();
    const cot = ventas.find((v) => String(v.id) === String(id));

    if (!cot || cot.tipo_documento !== 'COTIZACION' || cot.estado !== 'PENDIENTE') {
      return res.status(400).json({
        ok: false,
        error: 'Cotización no válida o ya procesada.',
      });
    }

    const total = Number(cot.total);
    let efecRecibido = 0;
    let cambio = 0;
    if (metodo_pago === 'EFECTIVO') {
      efecRecibido = Number(Number(efectivo_recibido || total).toFixed(2));
      if (efecRecibido < total) {
        return res.status(400).json({
          ok: false,
          error: 'El efectivo recibido es menor al total de la cotización.',
        });
      }
      cambio = Number((efecRecibido - total).toFixed(2));
    }

    const nuevoFolio = await generarSiguienteFolio('VENTA');

    if (mongoConectado()) {
      for (const it of cot.items) {
        const mat = await Material.findById(it.material_id);
        if (mat && mat.stock < it.cantidad) {
          return res.status(400).json({
            ok: false,
            error: `Stock insuficiente para ${mat.nombre}.`,
          });
        }
      }
      for (const it of cot.items) {
        await Material.findByIdAndUpdate(it.material_id, {
          $inc: { stock: -it.cantidad },
        });
      }
      if (metodo_pago === 'CREDITO') {
        await Cliente.findByIdAndUpdate(cot.cliente_id, {
          $inc: { saldo_pendiente: total },
        });
      }
      const actualizada = await Venta.findByIdAndUpdate(
        id,
        {
          folio: nuevoFolio,
          fecha: new Date(),
          tipo_documento: 'VENTA',
          estado: 'COMPLETADA',
          metodo_pago,
          efectivo_recibido: efecRecibido,
          cambio,
          cajero_nombre: req.usuarioActual.nombre,
        },
        { new: true }
      );
      await emitirActualizacionGlobal();
      return res.json({ ok: true, venta: normalizarDoc(actualizada) });
    } else {
      for (const it of cot.items) {
        const mat = materialesMemoria.find(
          (m) => String(m.id) === String(it.material_id) || m.sku === it.sku
        );
        if (mat && mat.stock < it.cantidad) {
          return res.status(400).json({
            ok: false,
            error: `Stock insuficiente para ${mat.nombre}.`,
          });
        }
      }
      cot.items.forEach((it) => {
        const mat = materialesMemoria.find(
          (m) => String(m.id) === String(it.material_id) || m.sku === it.sku
        );
        if (mat) mat.stock = Number((mat.stock - it.cantidad).toFixed(2));
      });
      if (metodo_pago === 'CREDITO') {
        const cli = clientesMemoria.find(
          (c) => String(c.id) === String(cot.cliente_id)
        );
        if (cli) cli.saldo_pendiente = Number((cli.saldo_pendiente + total).toFixed(2));
      }
      const idx = ventasMemoria.findIndex((v) => String(v.id) === String(id));
      ventasMemoria[idx] = {
        ...ventasMemoria[idx],
        folio: nuevoFolio,
        fecha: new Date(),
        tipo_documento: 'VENTA',
        estado: 'COMPLETADA',
        metodo_pago,
        efectivo_recibido: efecRecibido,
        cambio,
        cajero_nombre: req.usuarioActual.nombre,
      };
      await emitirActualizacionGlobal();
      return res.json({ ok: true, venta: ventasMemoria[idx] });
    }
  } catch (error) {
    res.status(500).json({ ok: false, error: 'Error al convertir cotización.' });
  }
});

// ============================================================================
// 10. CORTE DE CAJA (TURNO ACTIVO Y CIERRE)
// ============================================================================
app.get('/api/corte/actual', requerirAuth, async (req, res) => {
  try {
    const [corteActual, cortes] = await Promise.all([
      calcularCorteActual(),
      obtenerCortes(),
    ]);
    res.json({
      ok: true,
      corteActual,
      historialCortes: cortes.filter((c) => c.estado === 'CERRADO'),
    });
  } catch (error) {
    res.status(500).json({ ok: false, error: 'Error al consultar corte de caja.' });
  }
});

app.post('/api/corte/cerrar', requerirAuth, async (req, res) => {
  try {
    const efectivoContado = Number(Number(req.body.efectivo_contado || 0).toFixed(2));
    const nuevoFondo = Math.max(0, Number(req.body.nuevo_fondo_inicial || 2500));
    const notas = String(req.body.notas || '').trim();

    const actual = await calcularCorteActual();
    const diferencia = Number(
      (efectivoContado - actual.efectivo_esperado).toFixed(2)
    );

    const cierreDatos = {
      fecha_cierre: new Date(),
      cajero: req.usuarioActual.nombre,
      ventas_efectivo: actual.ventas_efectivo,
      ventas_tarjeta: actual.ventas_tarjeta,
      ventas_transferencia: actual.ventas_transferencia,
      ventas_credito: actual.ventas_credito,
      abonos_efectivo: actual.abonos_efectivo,
      efectivo_esperado: actual.efectivo_esperado,
      efectivo_contado: efectivoContado,
      diferencia,
      total_operaciones: actual.total_operaciones,
      notas,
      estado: 'CERRADO',
    };

    const cortes = await obtenerCortes();
    const nuevoFolioCorte = `CORTE-${new Date().getFullYear()}-${String(
      cortes.length + 100
    ).padStart(4, '0')}`;

    const nuevoTurno = {
      folio_corte: nuevoFolioCorte,
      fecha_apertura: new Date(),
      fecha_cierre: null,
      cajero: req.usuarioActual.nombre,
      fondo_inicial: nuevoFondo,
      abonos_efectivo: 0,
      estado: 'ABIERTO',
    };

    if (mongoConectado()) {
      await CorteCaja.findByIdAndUpdate(actual.id, cierreDatos);
      await CorteCaja.create(nuevoTurno);
    } else {
      const idx = cortesMemoria.findIndex((c) => String(c.id) === String(actual.id));
      if (idx !== -1) {
        cortesMemoria[idx] = { ...cortesMemoria[idx], ...cierreDatos };
      }
      cortesMemoria.push({ id: `corte-${Date.now()}`, ...nuevoTurno });
    }

    await emitirActualizacionGlobal();
    res.json({
      ok: true,
      corteCerrado: { ...actual, ...cierreDatos },
    });
  } catch (error) {
    res.status(500).json({ ok: false, error: 'Error al realizar el corte de caja.' });
  }
});

// ============================================================================
// 11. SOCKET.IO PARA SINCRONIZACION EN TIEMPO REAL ENTRE CAJAS
// ============================================================================
io.on('connection', (socket) => {
  console.log(`[SOCKET] Terminal conectada [${socket.id}]`);
  socket.on('disconnect', () => {
    console.log(`[SOCKET] Terminal desconectada [${socket.id}]`);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[SERVER] Casa de Materiales POS corriendo en http://localhost:${PORT}`);
  conectarBaseDeDatos();
});
