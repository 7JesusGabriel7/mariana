require('dotenv').config();
const path = require('path');
const http = require('http');
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const { Server } = require('socket.io');
const Usuario = require('./models/Usuario');
const Producto = require('./models/Producto');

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
  process.env.MONGO_URI || 'mongodb://localhost:27017/ferreteria_iot';

// Desactivar el buffering de Mongoose para que nunca bloquee peticiones si MongoDB no está conectado en Render
mongoose.set('bufferCommands', false);

// Middlewares y soporte para proxy inverso (Render / Cloud)
app.set('trust proxy', 1);
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/health', (req, res) => {
  res.status(200).json({
    ok: true,
    status: 'UP',
    mongoConectado: mongoose.connection.readyState === 1,
  });
});

// ============================================================================
// 1. CATALOGO BASE Y CAPA DE PERSISTENCIA HIBRIDA (MONGODB + MEMORIA EN NUBE)
// ============================================================================
const PRODUCTOS_INICIALES = [
  { sku: 'FER-001', nombre: 'Martillo de Uña 16 oz', categoria: 'Herramienta Manual', precio: 180, icono: 'ri-hammer-line' },
  { sku: 'FER-002', nombre: 'Clavos de Acero 2" (1 Kg)', categoria: 'Fijación', precio: 20, icono: 'ri-hammer-line' },
  { sku: 'FER-003', nombre: 'Pinzas de Electricista 8"', categoria: 'Electricidad', precio: 220, icono: 'ri-scissors-cut-line' },
  { sku: 'FER-004', nombre: 'Juego Destornilladores (6 pzas)', categoria: 'Herramienta Manual', precio: 260, icono: 'ri-tools-line' },
  { sku: 'FER-005', nombre: 'Cinta Métrica Uso Rudo 5m', categoria: 'Medición', precio: 115, icono: 'ri-ruler-2-line' },
  { sku: 'FER-006', nombre: 'Taladro Percutor 1/2" 650W', categoria: 'Herramienta Eléctrica', precio: 980, icono: 'ri-flashlight-line' },
  { sku: 'FER-007', nombre: 'Llave Ajustable Perico 10"', categoria: 'Plomería / Mecánica', precio: 245, icono: 'ri-settings-5-line' },
  { sku: 'FER-008', nombre: 'Arco con Segueta Profesional', categoria: 'Corte', precio: 175, icono: 'ri-slice-line' },
  { sku: 'FER-009', nombre: 'Nivel de Burbuja Aluminio 24"', categoria: 'Medición', precio: 310, icono: 'ri-compasses-2-line' },
  { sku: 'FER-010', nombre: 'Juego de Brocas Mixtas (12 pzas)', categoria: 'Accesorios', precio: 290, icono: 'ri-focus-3-line' },
  { sku: 'FER-011', nombre: 'Cinta de Aislar Alta Tensión', categoria: 'Electricidad', precio: 35, icono: 'ri-disc-line' },
  { sku: 'FER-012', nombre: 'Candado de Acero Laminado 50mm', categoria: 'Seguridad', precio: 195, icono: 'ri-lock-2-line' },
  { sku: 'FER-013', nombre: 'Guantes de Carnaza Reforzados', categoria: 'Seguridad Industrial', precio: 130, icono: 'ri-shield-check-line' },
  { sku: 'FER-014', nombre: 'Paquete Lija para Madera (10 hjs)', categoria: 'Abrasivos', precio: 85, icono: 'ri-stack-line' },
  { sku: 'FER-015', nombre: 'Pintura Esmalte Anticorrosivo 1L', categoria: 'Pinturas', precio: 340, icono: 'ri-paint-brush-line' },
];

// Tarjetas RFID registradas localmente exportadas como semilla inicial para Render
const USUARIOS_INICIALES = [
  {
    _id: '6aea68427decb5c79a7bfdd7',
    nombre: 'salomon',
    uid_tarjeta: 'B3546A06',
    puntos_actuales: 32.75,
    updatedAt: '2026-11-03T23:03:38.518Z',
  },
  {
    _id: '6aea64caf955056e01f989f4',
    nombre: 'ignacio cruz',
    uid_tarjeta: 'D89C909E',
    puntos_actuales: 51.75,
    updatedAt: '2026-11-03T23:02:53.758Z',
  },
];

// Almacenamiento de respaldo en memoria por si Render aún no tiene MONGO_URI conectado
let productosMemoria = PRODUCTOS_INICIALES.map((p, idx) => ({
  id: String(idx + 1),
  ...p,
}));
let usuariosMemoria = USUARIOS_INICIALES.map((u) => ({ ...u }));

function mongoEstaConectado() {
  return mongoose.connection.readyState === 1;
}

async function obtenerCatalogo() {
  if (!mongoEstaConectado()) {
    return [...productosMemoria].sort((a, b) => a.sku.localeCompare(b.sku));
  }
  const docs = await Producto.find().sort({ sku: 1 });
  return docs.map((d) => ({
    id: d._id.toString(),
    sku: d.sku,
    nombre: d.nombre,
    categoria: d.categoria,
    precio: d.precio,
    icono: d.icono,
  }));
}

async function obtenerUsuarios() {
  if (!mongoEstaConectado()) {
    return [...usuariosMemoria];
  }
  return await Usuario.find().sort({ updatedAt: -1 });
}

async function buscarUsuarioPorUid(uid) {
  if (!mongoEstaConectado()) {
    return usuariosMemoria.find((u) => u.uid_tarjeta === uid) || null;
  }
  return await Usuario.findOne({ uid_tarjeta: uid });
}

async function crearNuevoUsuario({ nombre, uid_tarjeta, puntos_actuales }) {
  if (!mongoEstaConectado()) {
    const nuevo = {
      _id: `mem-${Date.now()}`,
      nombre,
      uid_tarjeta,
      puntos_actuales,
      updatedAt: new Date().toISOString(),
    };
    usuariosMemoria.unshift(nuevo);
    return nuevo;
  }
  return await Usuario.create({ nombre, uid_tarjeta, puntos_actuales });
}

async function actualizarPuntosUsuario(usuario, nuevosPuntos) {
  usuario.puntos_actuales = nuevosPuntos;
  if (mongoEstaConectado() && typeof usuario.save === 'function') {
    await usuario.save();
  } else {
    const idx = usuariosMemoria.findIndex(
      (u) => u.uid_tarjeta === usuario.uid_tarjeta
    );
    if (idx !== -1) {
      usuariosMemoria[idx].puntos_actuales = nuevosPuntos;
      usuariosMemoria[idx].updatedAt = new Date().toISOString();
    }
  }
}

// ============================================================================
// 2. ESTADO DEL PUNTO DE VENTA Y TELEMETRIA DE CONEXION DEL ESP32
// ============================================================================
let estadoPOS = {
  modo: 'IDLE', // 'IDLE' | 'ACUMULAR' | 'PAGAR'
  total: 0,
  esperandoTarjeta: false,
  ultimaActualizacion: null,
};

let estadoESP32 = {
  conectado: false,
  ip: null,
  rssi: null,
  rc522: null,
  ultimoLatido: 0,
};

const TIMEOUT_ESP32_MS = 35000;
const historialBitacora = [];
const MAX_HISTORIAL = 50;

function emitirBitacora(tipo, mensaje, extra = {}) {
  const evento = {
    id: `${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    timestamp: new Date().toISOString(),
    hora: new Date().toLocaleTimeString('es-MX', { hour12: false }),
    tipo, // 'exito' | 'error' | 'info'
    mensaje,
    ...extra,
  };

  historialBitacora.unshift(evento);
  if (historialBitacora.length > MAX_HISTORIAL) {
    historialBitacora.pop();
  }

  io.emit('bitacora:evento', evento);
  console.log(`[${evento.hora}] [${tipo.toUpperCase()}] ${mensaje}`);
  return evento;
}

function registrarLatidoESP32(req) {
  const ipDetectada =
    req.query.ip ||
    req.headers['x-forwarded-for'] ||
    req.socket.remoteAddress ||
    'Desconocida';
  const ipLimpia = ipDetectada
    .toString()
    .split(',')[0]
    .trim()
    .replace('::ffff:', '');
  const rssi = req.query.rssi ? Number(req.query.rssi) : estadoESP32.rssi;
  const rc522Ver = req.query.rc522
    ? req.query.rc522.toString()
    : estadoESP32.rc522;

  const estabaDesconectado = !estadoESP32.conectado;
  const cambioEstadoRC522 = rc522Ver && rc522Ver !== estadoESP32.rc522;

  estadoESP32 = {
    conectado: true,
    ip: ipLimpia,
    rssi,
    rc522: rc522Ver || null,
    ultimoLatido: Date.now(),
  };

  if (estabaDesconectado) {
    emitirBitacora(
      'exito',
      `Módulo ESP32 conectado en línea (IP: ${ipLimpia})`
    );
  }

  if (cambioEstadoRC522) {
    if (rc522Ver === '0x00' || rc522Ver === '0xFF') {
      emitirBitacora(
        'error',
        `Fallo SPI con RC522 (Lectura: ${rc522Ver}). Verifica los cables en pines 21, 18, 19, 22, 23 y 3.3V.`
      );
    } else {
      emitirBitacora(
        'info',
        `Lector RFID RC522 detectado por SPI (Versión chip: ${rc522Ver}) — Antena activa`
      );
    }
  }

  io.emit('esp32:estado', estadoESP32);
}

setInterval(() => {
  if (
    estadoESP32.conectado &&
    Date.now() - estadoESP32.ultimoLatido > TIMEOUT_ESP32_MS
  ) {
    estadoESP32.conectado = false;
    io.emit('esp32:estado', estadoESP32);
    emitirBitacora(
      'error',
      `Conexión perdida con el módulo ESP32 (Última IP: ${estadoESP32.ip || 'N/A'})`
    );
  }
}, 5000);

// ============================================================================
// 3. CONEXION A MONGODB Y SEMILLA DE CATALOGO
// ============================================================================
async function conectarBaseDeDatos() {
  try {
    await mongoose.connect(MONGO_URI, {
      serverSelectionTimeoutMS: 5000,
    });
    console.log(`[OK] Conectado exitosamente a MongoDB en: ${MONGO_URI}`);

    const totalProductos = await Producto.countDocuments();
    if (totalProductos === 0) {
      await Producto.insertMany(PRODUCTOS_INICIALES);
      console.log('[SEED] 15 productos iniciales insertados en MongoDB');
    }

    const totalUsuarios = await Usuario.countDocuments();
    if (totalUsuarios === 0) {
      await Usuario.insertMany(
        USUARIOS_INICIALES.map(({ nombre, uid_tarjeta, puntos_actuales }) => ({
          nombre,
          uid_tarjeta,
          puntos_actuales,
        }))
      );
      console.log('[SEED] Tarjetas RFID iniciales insertadas en MongoDB');
    }

    const [usuarios, catalogo] = await Promise.all([
      obtenerUsuarios(),
      obtenerCatalogo(),
    ]);

    io.emit('usuarios:actualizados', usuarios);
    io.emit('catalogo:actualizado', catalogo);
  } catch (error) {
    console.warn(
      '[AVISO] MongoDB no disponible aún (operando con base de datos en memoria activa):',
      error.message
    );
    setTimeout(conectarBaseDeDatos, 10000);
  }
}

// ============================================================================
// 4. ENDPOINTS REST: PRODUCTOS (CRUD), USUARIOS, ESTADO Y RFID
// ============================================================================

app.get('/api/esp32/ping', (req, res) => {
  registrarLatidoESP32(req);
  res.json({
    ok: true,
    modo: estadoPOS.modo,
    esperandoTarjeta: estadoPOS.esperandoTarjeta,
    total: estadoPOS.total,
  });
});

app.get('/api/catalogo', async (req, res) => {
  try {
    const productos = await obtenerCatalogo();
    res.json({
      ok: true,
      total: productos.length,
      productos,
    });
  } catch (error) {
    res.status(500).json({ ok: false, error: 'Error al obtener el catálogo' });
  }
});

/**
 * Genera automáticamente el siguiente código SKU secuencial fijo (ej. FER-016)
 */
async function generarSiguienteSkuFijo() {
  const productos = await obtenerCatalogo();
  let maxNum = 0;
  productos.forEach((p) => {
    const match = (p.sku || '').match(/FER-(\d+)/i);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  });
  return `FER-${String(maxNum + 1).padStart(3, '0')}`;
}

/**
 * POST /api/productos
 * Crea un nuevo producto en el catálogo con código SKU fijo autogenerado
 */
app.post('/api/productos', async (req, res) => {
  try {
    const { nombre, categoria, precio, icono } = req.body;

    if (!nombre || precio === undefined) {
      return res.status(400).json({
        ok: false,
        error: 'El nombre y el precio son obligatorios.',
      });
    }

    const precioNum = Number(precio);

    if (isNaN(precioNum) || precioNum <= 0) {
      return res.status(400).json({
        ok: false,
        error: 'El precio debe ser un número mayor a 0.',
      });
    }

    const skuFijo = await generarSiguienteSkuFijo();
    const datosProducto = {
      sku: skuFijo,
      nombre: nombre.toString().trim(),
      categoria: (categoria || 'Herramienta Manual').toString().trim(),
      precio: precioNum,
      icono: (icono || 'ri-tools-line').toString().trim(),
    };

    let nuevo;
    if (mongoEstaConectado()) {
      nuevo = await Producto.create(datosProducto);
    } else {
      nuevo = { id: `mem-${Date.now()}`, ...datosProducto };
      productosMemoria.push(nuevo);
    }

    const catalogo = await obtenerCatalogo();
    io.emit('catalogo:actualizado', catalogo);

    emitirBitacora(
      'exito',
      `Producto agregado al catálogo: [${nuevo.sku}] ${nuevo.nombre} ($${nuevo.precio.toFixed(2)})`
    );

    res.status(201).json({ ok: true, producto: nuevo, catalogo });
  } catch (error) {
    res.status(500).json({
      ok: false,
      error: 'Error al guardar el producto.',
      detalle: error.message,
    });
  }
});

/**
 * PUT /api/productos/:id
 * Edita un producto existente (El código SKU es fijo y no se modifica)
 */
app.put('/api/productos/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { nombre, categoria, precio, icono } = req.body;

    if (!nombre || precio === undefined) {
      return res.status(400).json({
        ok: false,
        error: 'El nombre y el precio son obligatorios.',
      });
    }

    const precioNum = Number(precio);

    if (isNaN(precioNum) || precioNum <= 0) {
      return res.status(400).json({
        ok: false,
        error: 'El precio debe ser un número mayor a 0.',
      });
    }

    let actualizado = null;
    if (mongoEstaConectado()) {
      actualizado = await Producto.findByIdAndUpdate(
        id,
        {
          nombre: nombre.toString().trim(),
          categoria: (categoria || 'Herramienta Manual').toString().trim(),
          precio: precioNum,
          icono: (icono || 'ri-tools-line').toString().trim(),
        },
        { new: true, runValidators: true }
      );
    } else {
      const idx = productosMemoria.findIndex((p) => String(p.id) === String(id));
      if (idx !== -1) {
        productosMemoria[idx] = {
          ...productosMemoria[idx],
          nombre: nombre.toString().trim(),
          categoria: (categoria || 'Herramienta Manual').toString().trim(),
          precio: precioNum,
          icono: (icono || 'ri-tools-line').toString().trim(),
        };
        actualizado = productosMemoria[idx];
      }
    }

    if (!actualizado) {
      return res.status(404).json({ ok: false, error: 'Producto no encontrado.' });
    }

    const catalogo = await obtenerCatalogo();
    io.emit('catalogo:actualizado', catalogo);

    emitirBitacora(
      'info',
      `Producto actualizado: [${actualizado.sku}] ${actualizado.nombre} — Nuevo precio: $${actualizado.precio.toFixed(2)}`
    );

    res.json({ ok: true, producto: actualizado, catalogo });
  } catch (error) {
    res.status(500).json({
      ok: false,
      error: 'Error al actualizar el producto.',
      detalle: error.message,
    });
  }
});

/**
 * DELETE /api/productos/:id
 * Elimina un producto del catálogo
 */
app.delete('/api/productos/:id', async (req, res) => {
  try {
    let eliminado = null;
    if (mongoEstaConectado()) {
      eliminado = await Producto.findByIdAndDelete(req.params.id);
    } else {
      const idx = productosMemoria.findIndex(
        (p) => String(p.id) === String(req.params.id)
      );
      if (idx !== -1) {
        eliminado = productosMemoria.splice(idx, 1)[0];
      }
    }

    if (!eliminado) {
      return res.status(404).json({ ok: false, error: 'Producto no encontrado.' });
    }

    const catalogo = await obtenerCatalogo();
    io.emit('catalogo:actualizado', catalogo);

    emitirBitacora(
      'info',
      `Producto eliminado del catálogo: [${eliminado.sku}] ${eliminado.nombre}`
    );

    res.json({ ok: true, catalogo });
  } catch (error) {
    res.status(500).json({ ok: false, error: 'Error al eliminar producto.' });
  }
});

app.get('/api/usuarios', async (req, res) => {
  try {
    const usuarios = await obtenerUsuarios();
    res.json({ ok: true, usuarios });
  } catch (error) {
    res.status(500).json({ ok: false, error: 'Error al consultar usuarios' });
  }
});

app.post('/api/usuarios', async (req, res) => {
  try {
    const { nombre, uid_tarjeta, puntos_actuales = 0 } = req.body;

    if (!nombre || !uid_tarjeta) {
      return res.status(400).json({
        ok: false,
        error: 'El nombre y el UID de la tarjeta son obligatorios.',
      });
    }

    const uidNormalizado = uid_tarjeta.toString().trim().toUpperCase();
    const existente = await buscarUsuarioPorUid(uidNormalizado);

    if (existente) {
      return res.status(409).json({
        ok: false,
        error: `El UID ${uidNormalizado} ya pertenece a ${existente.nombre}.`,
      });
    }

    const nuevoUsuario = await crearNuevoUsuario({
      nombre: nombre.trim(),
      uid_tarjeta: uidNormalizado,
      puntos_actuales: Math.max(0, Number(puntos_actuales) || 0),
    });

    const usuarios = await obtenerUsuarios();
    io.emit('usuarios:actualizados', usuarios);

    emitirBitacora(
      'exito',
      `Nueva tarjeta registrada: ${nuevoUsuario.nombre} (UID: ${nuevoUsuario.uid_tarjeta}) con ${nuevoUsuario.puntos_actuales} pts`
    );

    res.status(201).json({ ok: true, usuario: nuevoUsuario });
  } catch (error) {
    res.status(500).json({
      ok: false,
      error: 'Error interno al registrar el usuario.',
      detalle: error.message,
    });
  }
});

app.post('/api/estado', (req, res) => {
  const { modo, total, cancelada } = req.body;
  const modosValidos = ['IDLE', 'ACUMULAR', 'PAGAR'];

  if (!modosValidos.includes(modo)) {
    return res.status(400).json({ ok: false, error: 'Modo de operación inválido' });
  }

  const montoTotal = Math.max(0, Number(total) || 0);

  if (modo !== 'IDLE' && montoTotal <= 0) {
    return res.status(400).json({
      ok: false,
      error: 'Selecciona al menos un producto antes de iniciar la operación.',
    });
  }

  estadoPOS = {
    modo,
    total: montoTotal,
    esperandoTarjeta: modo !== 'IDLE',
    ultimaActualizacion: new Date().toISOString(),
  };

  io.emit('pos:estado', estadoPOS);

  if (modo === 'ACUMULAR') {
    const puntosCalculados = Number((montoTotal * 0.15).toFixed(2));
    emitirBitacora(
      'info',
      `Esperando tarjeta RFID para ACUMULAR +${puntosCalculados} pts (15% de compra por $${montoTotal.toFixed(2)})`
    );
  } else if (modo === 'PAGAR') {
    emitirBitacora(
      'info',
      `Esperando tarjeta RFID para PAGAR CON PUNTOS (${montoTotal.toFixed(2)} pts requeridos)`
    );
  } else if (cancelada) {
    emitirBitacora('error', 'Compra cancelada en caja — Orden anulada y lector RFID en reposo.');
  } else {
    emitirBitacora('info', 'Operación cancelada. Lector RFID en modo reposo.');
  }

  res.json({ ok: true, estado: estadoPOS });
});

/**
 * POST /api/cobro-general
 * Registra una venta directa a Cliente en General (sin tarjeta RFID).
 * Los puntos del 15% se pierden / no se acumulan a ninguna cuenta.
 * Calcula automáticamente el cambio a devolver según el efectivo recibido.
 */
app.post('/api/cobro-general', (req, res) => {
  const montoTotal = Number(Math.max(0, Number(req.body.total) || 0).toFixed(2));
  const efectivoRecibido =
    req.body.efectivo_recibido !== undefined
      ? Number(Number(req.body.efectivo_recibido).toFixed(2))
      : montoTotal;

  if (montoTotal <= 0) {
    return res.status(400).json({
      ok: false,
      error: 'Selecciona al menos un producto antes de realizar el cobro.',
    });
  }

  if (efectivoRecibido < montoTotal) {
    return res.status(400).json({
      ok: false,
      error: `El efectivo recibido ($${efectivoRecibido.toFixed(2)}) es menor al total ($${montoTotal.toFixed(2)}).`,
    });
  }

  const cambioEntregado = Number((efectivoRecibido - montoTotal).toFixed(2));
  const puntosPerdidos = Number((montoTotal * 0.15).toFixed(2));

  estadoPOS = {
    modo: 'IDLE',
    total: 0,
    esperandoTarjeta: false,
    ultimaActualizacion: new Date().toISOString(),
  };

  const respuestaCobroGeneral = {
    ok: true,
    status: 'COBRO_CLIENTE_GENERAL',
    accion: 'GENERAL',
    hora: new Date().toLocaleTimeString('es-MX', { hour12: false }),
    usuario: {
      nombre: 'Cliente en General',
      uid_tarjeta: 'SIN TARJETA',
      saldo_anterior: 0,
      puntos_perdidos: puntosPerdidos,
      puntos_actuales: 0,
    },
    compra: {
      total: montoTotal,
      faltante_efectivo: montoTotal,
      efectivo_recibido: efectivoRecibido,
      cambio_entregado: cambioEntregado,
    },
  };

  io.emit('pos:estado', estadoPOS);
  io.emit('pos:transaccion_exitosa', respuestaCobroGeneral);

  emitirBitacora(
    'exito',
    `Venta a Cliente en General por $${montoTotal.toFixed(2)} (Pagó con $${efectivoRecibido.toFixed(2)} | Cambio: $${cambioEntregado.toFixed(2)} | ${puntosPerdidos} pts perdidos)`
  );

  res.json(respuestaCobroGeneral);
});

/**
 * POST /api/finalizar-compra
 * Confirma y ejecuta cualquier operación con tarjeta RFID (ACUMULAR, PAGO_MIXTO o PAGAR_PUNTOS_TOTAL)
 * después de verificar el efectivo recibido y calcular el cambio en la ventana de caja.
 */
app.post('/api/finalizar-compra', async (req, res) => {
  try {
    const { tipo_checkout, uid_tarjeta, total_compra, efectivo_recibido } = req.body;

    if (!uid_tarjeta) {
      return res.status(400).json({ ok: false, error: 'UID de tarjeta requerido.' });
    }

    const uid = uid_tarjeta.toString().trim().toUpperCase();
    const usuario = await buscarUsuarioPorUid(uid);

    if (!usuario) {
      return res.status(404).json({ ok: false, error: 'Tarjeta no encontrada.' });
    }

    const totalCompra = Number(Number(total_compra || 0).toFixed(2));
    const saldoAnterior = Number(Number(usuario.puntos_actuales || 0).toFixed(2));
    const efectivoRecibido = Number(Number(efectivo_recibido || 0).toFixed(2));

    // CASO A: ACUMULAR PUNTOS (El cliente paga el total en efectivo y gana 15% en puntos)
    if (tipo_checkout === 'ACUMULAR') {
      if (efectivoRecibido < totalCompra) {
        return res.status(400).json({
          ok: false,
          error: `El efectivo recibido ($${efectivoRecibido.toFixed(2)}) es menor al total ($${totalCompra.toFixed(2)}).`,
        });
      }

      const cambioEntregado = Number((efectivoRecibido - totalCompra).toFixed(2));
      const puntosGanados = Number((totalCompra * 0.15).toFixed(2));
      const nuevoSaldo = Number((saldoAnterior + puntosGanados).toFixed(2));

      await actualizarPuntosUsuario(usuario, nuevoSaldo);

      estadoPOS = {
        modo: 'IDLE',
        total: 0,
        esperandoTarjeta: false,
        ultimaActualizacion: new Date().toISOString(),
      };

      const respuestaAcumular = {
        ok: true,
        status: 'PUNTOS_ACUMULADOS',
        accion: 'ACUMULAR',
        hora: new Date().toLocaleTimeString('es-MX', { hour12: false }),
        usuario: {
          nombre: usuario.nombre,
          uid_tarjeta: usuario.uid_tarjeta,
          saldo_anterior: saldoAnterior,
          puntos_ganados: puntosGanados,
          puntos_actuales: nuevoSaldo,
        },
        compra: {
          total: totalCompra,
          faltante_efectivo: totalCompra,
          efectivo_recibido: efectivoRecibido,
          cambio_entregado: cambioEntregado,
          porcentaje_lealtad: '15%',
        },
      };

      const usuariosActualizados = await obtenerUsuarios();
      io.emit('usuarios:actualizados', usuariosActualizados);
      io.emit('pos:estado', estadoPOS);
      io.emit('pos:transaccion_exitosa', respuestaAcumular);

      emitirBitacora(
        'exito',
        `${usuario.nombre} acumuló +${puntosGanados.toFixed(2)} pts | Compra: $${totalCompra.toFixed(2)} (Pagó con $${efectivoRecibido.toFixed(2)} | Cambio: $${cambioEntregado.toFixed(2)} | Saldo: ${nuevoSaldo.toFixed(2)} pts)`
      );

      return res.json(respuestaAcumular);
    }

    // CASO B: PAGAR CON PUNTOS (Cubierto 100% con puntos o Pago Mixto Puntos + Efectivo)
    const puntosUsados = Number(Math.min(saldoAnterior, totalCompra).toFixed(2));
    const faltanteEfectivo = Number(Math.max(0, totalCompra - puntosUsados).toFixed(2));

    if (efectivoRecibido < faltanteEfectivo) {
      return res.status(400).json({
        ok: false,
        error: `El efectivo recibido ($${efectivoRecibido.toFixed(2)}) es menor al faltante ($${faltanteEfectivo.toFixed(2)}).`,
      });
    }

    const cambioEntregado = Number((efectivoRecibido - faltanteEfectivo).toFixed(2));
    const nuevoSaldo = Number(Math.max(0, saldoAnterior - puntosUsados).toFixed(2));

    await actualizarPuntosUsuario(usuario, nuevoSaldo);

    estadoPOS = {
      modo: 'IDLE',
      total: 0,
      esperandoTarjeta: false,
      ultimaActualizacion: new Date().toISOString(),
    };

    const esMixto = faltanteEfectivo > 0;
    const respuestaPago = {
      ok: true,
      status: esMixto ? 'PAGO_MIXTO_APROBADO' : 'PAGO_APROBADO',
      accion: esMixto ? 'PAGO_MIXTO' : 'PAGAR',
      hora: new Date().toLocaleTimeString('es-MX', { hour12: false }),
      usuario: {
        nombre: usuario.nombre,
        uid_tarjeta: usuario.uid_tarjeta,
        saldo_anterior: saldoAnterior,
        puntos_descontados: puntosUsados,
        puntos_actuales: nuevoSaldo,
      },
      compra: {
        total: totalCompra,
        faltante_efectivo: faltanteEfectivo,
        efectivo_recibido: efectivoRecibido,
        cambio_entregado: cambioEntregado,
      },
    };

    const usuariosActualizados = await obtenerUsuarios();
    io.emit('usuarios:actualizados', usuariosActualizados);
    io.emit('pos:estado', estadoPOS);
    io.emit('pos:transaccion_exitosa', respuestaPago);

    if (esMixto) {
      emitirBitacora(
        'exito',
        `Pago mixto de ${usuario.nombre}: -${puntosUsados.toFixed(2)} pts + $${faltanteEfectivo.toFixed(2)} en efectivo (Pagó con $${efectivoRecibido.toFixed(2)} | Cambio: $${cambioEntregado.toFixed(2)})`
      );
    } else {
      emitirBitacora(
        'exito',
        `${usuario.nombre} pagó -${puntosUsados.toFixed(2)} pts con tarjeta RFID (Saldo restante: ${nuevoSaldo.toFixed(2)} pts)`
      );
    }

    return res.json(respuestaPago);
  } catch (error) {
    res.status(500).json({
      ok: false,
      error: 'Error al finalizar la compra.',
      detalle: error.message,
    });
  }
});

/**
 * POST /api/pago-mixto
 * Completa una compra cuando el saldo de puntos RFID no alcanza para el total,
 * descontando los puntos disponibles y cubriendo el faltante en efectivo (con cálculo de cambio).
 */
app.post('/api/pago-mixto', async (req, res) => {
  try {
    const { uid_tarjeta, total_compra, efectivo_recibido } = req.body;

    if (!uid_tarjeta) {
      return res.status(400).json({ ok: false, error: 'UID de tarjeta requerido.' });
    }

    const uid = uid_tarjeta.toString().trim().toUpperCase();
    const usuario = await buscarUsuarioPorUid(uid);

    if (!usuario) {
      return res.status(404).json({ ok: false, error: 'Tarjeta no encontrada.' });
    }

    const totalCompra = Number(Number(total_compra || 0).toFixed(2));
    const puntosUsados = Number(Number(usuario.puntos_actuales || 0).toFixed(2));
    const faltanteEfectivo = Number(Math.max(0, totalCompra - puntosUsados).toFixed(2));
    const efectivoRecibido = Number(Number(efectivo_recibido || 0).toFixed(2));

    if (efectivoRecibido < faltanteEfectivo) {
      return res.status(400).json({
        ok: false,
        error: `El efectivo recibido ($${efectivoRecibido.toFixed(2)}) es menor al faltante ($${faltanteEfectivo.toFixed(2)}).`,
      });
    }

    const cambioEntregado = Number((efectivoRecibido - faltanteEfectivo).toFixed(2));

    // Descontar todos los puntos disponibles de la tarjeta (queda en 0.00 PTS)
    await actualizarPuntosUsuario(usuario, 0);

    estadoPOS = {
      modo: 'IDLE',
      total: 0,
      esperandoTarjeta: false,
      ultimaActualizacion: new Date().toISOString(),
    };

    const respuestaPagoMixto = {
      ok: true,
      status: 'PAGO_MIXTO_APROBADO',
      accion: 'PAGO_MIXTO',
      hora: new Date().toLocaleTimeString('es-MX', { hour12: false }),
      usuario: {
        nombre: usuario.nombre,
        uid_tarjeta: usuario.uid_tarjeta,
        saldo_anterior: puntosUsados,
        puntos_descontados: puntosUsados,
        puntos_actuales: 0,
      },
      compra: {
        total: totalCompra,
        faltante_efectivo: faltanteEfectivo,
        efectivo_recibido: efectivoRecibido,
        cambio_entregado: cambioEntregado,
      },
    };

    const usuariosActualizados = await obtenerUsuarios();
    io.emit('usuarios:actualizados', usuariosActualizados);
    io.emit('pos:estado', estadoPOS);
    io.emit('pos:transaccion_exitosa', respuestaPagoMixto);

    emitirBitacora(
      'exito',
      `Pago mixto de ${usuario.nombre}: -${puntosUsados.toFixed(2)} pts + $${faltanteEfectivo.toFixed(2)} en efectivo (Pagó con $${efectivoRecibido.toFixed(2)} | Cambio: $${cambioEntregado.toFixed(2)})`
    );

    res.json(respuestaPagoMixto);
  } catch (error) {
    res.status(500).json({
      ok: false,
      error: 'Error al procesar el pago mixto.',
      detalle: error.message,
    });
  }
});

/**
 * GET /api/rfid?uid=XXXX
 * Endpoint principal consumido por el ESP32 + RC522 al detectar una tarjeta.
 */
app.get('/api/rfid', async (req, res) => {
  try {
    registrarLatidoESP32(req);

    const rawUid = req.query.uid;

    if (!rawUid || rawUid.toString().trim() === '') {
      return res.status(400).json({
        ok: false,
        status: 'MISSING_UID',
      });
    }

    const uid = rawUid.toString().trim().toUpperCase();
    const usuario = await buscarUsuarioPorUid(uid);

    // REGLA DE SEGURIDAD RFID: Si el UID no existe, rechazar y abrir modal de registro en la web
    if (!usuario) {
      const respuestaNoAutorizada = {
        ok: false,
        status: 'UID_NO_REGISTRADO',
        uid,
        mensaje: 'Tarjeta RFID desconocida. No existe en la base de datos.',
      };

      emitirBitacora(
        'error',
        `Tarjeta desconocida detectada (UID: ${uid}) — Transacción rechazada`
      );

      io.emit('rfid:desconocido', {
        uid,
        timestamp: new Date().toISOString(),
        respuestaESP32: respuestaNoAutorizada,
      });

      return res.status(404).json(respuestaNoAutorizada);
    }

    // CASO 1: Sistema en reposo (IDLE) -> Consulta rápida de saldo
    if (estadoPOS.modo === 'IDLE' || !estadoPOS.esperandoTarjeta) {
      const respuestaConsulta = {
        ok: true,
        status: 'CONSULTA_SALDO',
        accion: 'IDLE',
        usuario: {
          nombre: usuario.nombre,
          uid_tarjeta: usuario.uid_tarjeta,
          puntos_actuales: usuario.puntos_actuales,
        },
      };

      emitirBitacora(
        'info',
        `Tarjeta leída en espera: ${usuario.nombre} (${usuario.uid_tarjeta}) — Saldo: ${usuario.puntos_actuales} pts`
      );

      io.emit('rfid:lectura', respuestaConsulta);
      return res.json(respuestaConsulta);
    }

    const totalCompra = estadoPOS.total;

    // CASO 2: MODO [ACUMULAR PUNTOS] -> Abre ventana de cobro en efectivo + abono del 15% (con opción de cancelar y cálculo de cambio)
    if (estadoPOS.modo === 'ACUMULAR') {
      const puntosGanados = Number((totalCompra * 0.15).toFixed(2));
      const saldoActual = Number(usuario.puntos_actuales || 0);

      estadoPOS = {
        modo: 'IDLE',
        total: totalCompra,
        esperandoTarjeta: false,
        ultimaActualizacion: new Date().toISOString(),
      };

      const preCheckoutAcumular = {
        ok: true,
        status: 'PRE_CHECKOUT_ACUMULAR',
        tipoCheckout: 'ACUMULAR',
        usuario: {
          nombre: usuario.nombre,
          uid_tarjeta: usuario.uid_tarjeta,
          puntos_actuales: saldoActual,
          puntos_ganados: puntosGanados,
          puntos_requeridos: totalCompra,
          puntos_faltantes: totalCompra,
        },
      };

      io.emit('pos:estado', estadoPOS);
      io.emit('pos:pre_checkout', preCheckoutAcumular);

      emitirBitacora(
        'info',
        `Tarjeta leída para ACUMULAR: ${usuario.nombre} (${usuario.uid_tarjeta}) — Esperando confirmación de cobro ($${totalCompra.toFixed(2)}) en caja`
      );

      return res.json(preCheckoutAcumular);
    }

    // CASO 3: MODO [PAGAR CON PUNTOS] -> Abre ventana de confirmación / cálculo de faltante y cambio (con opción de cancelar)
    if (estadoPOS.modo === 'PAGAR') {
      const saldoDisponible = Number(usuario.puntos_actuales || 0);
      const puntosAUsar = Number(Math.min(saldoDisponible, totalCompra).toFixed(2));
      const faltante = Number(Math.max(0, totalCompra - puntosAUsar).toFixed(2));

      estadoPOS = {
        modo: 'IDLE',
        total: totalCompra,
        esperandoTarjeta: false,
        ultimaActualizacion: new Date().toISOString(),
      };

      const preCheckoutPagar = {
        ok: true,
        status: faltante > 0 ? 'SALDO_PARCIAL' : 'SALDO_SUFICIENTE',
        tipoCheckout: faltante > 0 ? 'PAGO_MIXTO' : 'PAGAR_PUNTOS_TOTAL',
        usuario: {
          nombre: usuario.nombre,
          uid_tarjeta: usuario.uid_tarjeta,
          puntos_actuales: saldoDisponible,
          puntos_a_usar: puntosAUsar,
          puntos_requeridos: totalCompra,
          puntos_faltantes: faltante,
        },
      };

      io.emit('pos:estado', estadoPOS);
      io.emit('pos:pre_checkout', preCheckoutPagar);

      emitirBitacora(
        'info',
        faltante > 0
          ? `Tarjeta leída para PAGO MIXTO: ${usuario.nombre} usa ${puntosAUsar.toFixed(2)} pts + faltan $${faltante.toFixed(2)} en efectivo`
          : `Tarjeta leída para PAGO CON PUNTOS: ${usuario.nombre} cubre $${totalCompra.toFixed(2)} con sus puntos (${saldoDisponible.toFixed(2)} pts disponibles)`
      );

      return res.json(preCheckoutPagar);
    }
  } catch (error) {
    console.error('Error en /api/rfid:', error);
    emitirBitacora('error', `Error al procesar lectura RFID: ${error.message}`);
    res.status(500).json({
      ok: false,
      status: 'SERVER_ERROR',
      detalle: error.message,
    });
  }
});

// ============================================================================
// 5. COMUNICACION EN TIEMPO REAL CON SOCKET.IO
// ============================================================================
io.on('connection', async (socket) => {
  console.log(`[SOCKET] Panel web conectado [ID: ${socket.id}]`);

  let usuarios = [];
  let catalogo = [];
  try {
    catalogo = await obtenerCatalogo();
    usuarios = await obtenerUsuarios();
  } catch (err) {
    console.error('Error al consultar estado inicial:', err.message);
  }

  socket.emit('init:datos', {
    catalogo,
    usuarios,
    estadoPOS,
    estadoESP32,
    bitacora: historialBitacora,
  });

  socket.on('disconnect', () => {
    console.log(`[SOCKET] Panel web desconectado [ID: ${socket.id}]`);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[SERVER] Servidor IoT Ferreteria corriendo en http://localhost:${PORT}`);
  console.log(`[RFID] Endpoint listo en: http://localhost:${PORT}/api/rfid?uid=XXXX`);
  conectarBaseDeDatos();
});
