const crypto = require('crypto');

const PASSWORD_SALT = 'materiales-el-roble-2026-pos';

function hashPassword(plain) {
  return crypto
    .createHash('sha256')
    .update(`${PASSWORD_SALT}:${plain}`)
    .digest('hex');
}

const CUENTAS_INICIALES = [
  {
    username: 'admin',
    password_hash: hashPassword('admin123'),
    nombre: 'Carlos Mendoza',
    rol: 'ADMIN',
    activo: true,
  },
  {
    username: 'cajero',
    password_hash: hashPassword('cajero123'),
    nombre: 'Sofía Ramírez',
    rol: 'CAJERO',
    activo: true,
  },
  {
    username: 'almacen',
    password_hash: hashPassword('almacen123'),
    nombre: 'Miguel Torres',
    rol: 'ALMACEN',
    activo: true,
  },
];

const MATERIALES_INICIALES = [
  {
    sku: 'MAT-001',
    nombre: 'Cemento Gris Portland CPC 30R (50 kg)',
    categoria: 'Cementos y Morteros',
    unidad: 'Bulto 50kg',
    precio_compra: 198,
    precio_venta: 245,
    stock: 185,
    stock_minimo: 40,
    proveedor: 'CEMEX México',
    icono: 'ri-archive-stack-line',
  },
  {
    sku: 'MAT-002',
    nombre: 'Mortero para Albañilería (50 kg)',
    categoria: 'Cementos y Morteros',
    unidad: 'Bulto 50kg',
    precio_compra: 148,
    precio_venta: 185,
    stock: 120,
    stock_minimo: 30,
    proveedor: 'Cementos Cruz Azul',
    icono: 'ri-archive-2-line',
  },
  {
    sku: 'MAT-003',
    nombre: 'Cal Hidratada de Construcción (25 kg)',
    categoria: 'Cementos y Morteros',
    unidad: 'Bulto 25kg',
    precio_compra: 70,
    precio_venta: 92,
    stock: 94,
    stock_minimo: 25,
    proveedor: 'Calidra',
    icono: 'ri-inbox-2-line',
  },
  {
    sku: 'MAT-004',
    nombre: 'Yeso Supremo para Construcción (40 kg)',
    categoria: 'Cementos y Morteros',
    unidad: 'Bulto 40kg',
    precio_compra: 88,
    precio_venta: 118,
    stock: 62,
    stock_minimo: 20,
    proveedor: 'USG México',
    icono: 'ri-contrast-drop-2-line',
  },
  {
    sku: 'MAT-005',
    nombre: 'Adhesivo Pegazulejo Blanco (20 kg)',
    categoria: 'Cementos y Morteros',
    unidad: 'Bulto 20kg',
    precio_compra: 125,
    precio_venta: 165,
    stock: 14,
    stock_minimo: 20,
    proveedor: 'Crest',
    icono: 'ri-layout-grid-line',
  },
  {
    sku: 'MAT-006',
    nombre: 'Varilla Corrugada 3/8" #3 (12 m)',
    categoria: 'Acero y Varilla',
    unidad: 'Pieza 12m',
    precio_compra: 132,
    precio_venta: 168,
    stock: 210,
    stock_minimo: 50,
    proveedor: 'DeAcero',
    icono: 'ri-bar-chart-horizontal-line',
  },
  {
    sku: 'MAT-007',
    nombre: 'Varilla Corrugada 1/2" #4 (12 m)',
    categoria: 'Acero y Varilla',
    unidad: 'Pieza 12m',
    precio_compra: 228,
    precio_venta: 285,
    stock: 118,
    stock_minimo: 30,
    proveedor: 'DeAcero',
    icono: 'ri-equalizer-line',
  },
  {
    sku: 'MAT-008',
    nombre: 'Castillo Electrosoldado Armex 15x15-4 (6 m)',
    categoria: 'Acero y Varilla',
    unidad: 'Tramo 6m',
    precio_compra: 170,
    precio_venta: 215,
    stock: 76,
    stock_minimo: 20,
    proveedor: 'DeAcero',
    icono: 'ri-building-2-line',
  },
  {
    sku: 'MAT-009',
    nombre: 'Alambre Recocido Calibre 16',
    categoria: 'Acero y Varilla',
    unidad: 'Kilogramo',
    precio_compra: 31,
    precio_venta: 42,
    stock: 145,
    stock_minimo: 30,
    proveedor: 'Aceros Monterrey',
    icono: 'ri-loader-3-line',
  },
  {
    sku: 'MAT-010',
    nombre: 'Alambrón Liso 1/4" para Estribos',
    categoria: 'Acero y Varilla',
    unidad: 'Kilogramo',
    precio_compra: 29,
    precio_venta: 38,
    stock: 18,
    stock_minimo: 35,
    proveedor: 'Aceros Monterrey',
    icono: 'ri-refresh-line',
  },
  {
    sku: 'MAT-011',
    nombre: 'Malla Electrosoldada 6x6-10/10',
    categoria: 'Acero y Varilla',
    unidad: 'm²',
    precio_compra: 48,
    precio_venta: 64,
    stock: 160,
    stock_minimo: 40,
    proveedor: 'DeAcero',
    icono: 'ri-grid-line',
  },
  {
    sku: 'MAT-012',
    nombre: 'Block Hueco Ligero 15x20x40 cm',
    categoria: 'Block y Tabique',
    unidad: 'Pieza',
    precio_compra: 12.2,
    precio_venta: 16.5,
    stock: 1450,
    stock_minimo: 300,
    proveedor: 'Bloquera San Pedro',
    icono: 'ri-building-4-line',
  },
  {
    sku: 'MAT-013',
    nombre: 'Tabique Rojo Recocido Artesanal',
    categoria: 'Block y Tabique',
    unidad: 'Millar',
    precio_compra: 3150,
    precio_venta: 3850,
    stock: 9,
    stock_minimo: 4,
    proveedor: 'Ladrillera del Valle',
    icono: 'ri-collage-line',
  },
  {
    sku: 'MAT-014',
    nombre: 'Tabicón Pesado Gris 10x14x28 cm',
    categoria: 'Block y Tabique',
    unidad: 'Pieza',
    precio_compra: 9.1,
    precio_venta: 12.5,
    stock: 980,
    stock_minimo: 250,
    proveedor: 'Bloquera San Pedro',
    icono: 'ri-stack-line',
  },
  {
    sku: 'MAT-015',
    nombre: 'Arena de Río Cernida a Granel',
    categoria: 'Agregados',
    unidad: 'm³',
    precio_compra: 380,
    precio_venta: 520,
    stock: 38,
    stock_minimo: 10,
    proveedor: 'Banco de Materiales El Río',
    icono: 'ri-landscape-line',
  },
  {
    sku: 'MAT-016',
    nombre: 'Grava Triturada 3/4" a Granel',
    categoria: 'Agregados',
    unidad: 'm³',
    precio_compra: 410,
    precio_venta: 560,
    stock: 32,
    stock_minimo: 10,
    proveedor: 'Triturados del Centro',
    icono: 'ri-bubble-chart-line',
  },
  {
    sku: 'MAT-017',
    nombre: 'Bulto de Arena / Grava Envasada (40 kg)',
    categoria: 'Agregados',
    unidad: 'Bulto 40kg',
    precio_compra: 32,
    precio_venta: 48,
    stock: 110,
    stock_minimo: 25,
    proveedor: 'Triturados del Centro',
    icono: 'ri-shopping-bag-3-line',
  },
  {
    sku: 'MAT-018',
    nombre: 'Tubo PVC Sanitario 4" (Tramo 6 m)',
    categoria: 'Plomería y Tubería',
    unidad: 'Tramo 6m',
    precio_compra: 225,
    precio_venta: 295,
    stock: 46,
    stock_minimo: 12,
    proveedor: 'Amanco Wavin',
    icono: 'ri-route-line',
  },
  {
    sku: 'MAT-019',
    nombre: 'Tubo CPVC Agua Caliente 1/2" (3 m)',
    categoria: 'Plomería y Tubería',
    unidad: 'Tramo 3m',
    precio_compra: 64,
    precio_venta: 88,
    stock: 85,
    stock_minimo: 20,
    proveedor: 'FlowGuard Gold',
    icono: 'ri-temp-hot-line',
  },
  {
    sku: 'MAT-020',
    nombre: 'Tinaco Tricapa Equipado 1,100 Litros',
    categoria: 'Plomería y Tubería',
    unidad: 'Pieza',
    precio_compra: 2320,
    precio_venta: 2890,
    stock: 5,
    stock_minimo: 6,
    proveedor: 'Rotoplas',
    icono: 'ri-drop-line',
  },
  {
    sku: 'MAT-021',
    nombre: 'Cable THW-LS Calibre 12 (Rollo 100 m)',
    categoria: 'Eléctrico',
    unidad: 'Rollo 100m',
    precio_compra: 1180,
    precio_venta: 1480,
    stock: 22,
    stock_minimo: 8,
    proveedor: 'Condumex',
    icono: 'ri-flashlight-line',
  },
  {
    sku: 'MAT-022',
    nombre: 'Poliducto Corrugado Naranja 1/2" (100 m)',
    categoria: 'Eléctrico',
    unidad: 'Rollo 100m',
    precio_compra: 345,
    precio_venta: 460,
    stock: 19,
    stock_minimo: 6,
    proveedor: 'Poliflex',
    icono: 'ri-plug-line',
  },
  {
    sku: 'MAT-023',
    nombre: 'Impermeabilizante Acrílico Fibratado 5 Años (19 L)',
    categoria: 'Pinturas e Impermeabilizantes',
    unidad: 'Cubeta 19L',
    precio_compra: 1290,
    precio_venta: 1690,
    stock: 8,
    stock_minimo: 10,
    proveedor: 'Fester',
    icono: 'ri-shield-star-line',
  },
  {
    sku: 'MAT-024',
    nombre: 'Pintura Vinílica Lavable Blanca Mate (19 L)',
    categoria: 'Pinturas e Impermeabilizantes',
    unidad: 'Cubeta 19L',
    precio_compra: 1010,
    precio_venta: 1350,
    stock: 27,
    stock_minimo: 8,
    proveedor: 'Comex',
    icono: 'ri-paint-brush-line',
  },
];

const CLIENTES_INICIALES = [
  {
    id_seed: 'cli-general',
    nombre: 'Público en General',
    tipo: 'Público General',
    rfc: 'XAXX010101000',
    telefono: 'Mostrador',
    direccion: 'Venta en sucursal',
    limite_credito: 0,
    saldo_pendiente: 0,
  },
  {
    id_seed: 'cli-norte',
    nombre: 'Constructora del Norte S.A. de C.V.',
    tipo: 'Empresa',
    rfc: 'CNO980512AB4',
    telefono: '55-4821-9034',
    direccion: 'Blvd. Industrial #450, Parque Norte',
    limite_credito: 85000,
    saldo_pendiente: 18450,
  },
  {
    id_seed: 'cli-mendez',
    nombre: 'Arq. Roberto Méndez Obras',
    tipo: 'Arquitecto',
    rfc: 'MEGR850210H12',
    telefono: '55-3910-4418',
    direccion: 'Av. Reforma #128, Col. Centro',
    limite_credito: 45000,
    saldo_pendiente: 6200,
  },
  {
    id_seed: 'cli-castillo',
    nombre: 'Ing. Laura Castillo — Edificaciones',
    tipo: 'Empresa',
    rfc: 'CACL901122M88',
    telefono: '55-6120-7745',
    direccion: 'Calle Cedros #89, Fracc. Lomas',
    limite_credito: 60000,
    saldo_pendiente: 0,
  },
  {
    id_seed: 'cli-perez',
    nombre: 'Mtro. Juan Pérez (Albañilería)',
    tipo: 'Constructor',
    rfc: 'PEHJ790814KL1',
    telefono: '55-2349-1182',
    direccion: 'Privada Morelos #14, San Miguel',
    limite_credito: 15000,
    saldo_pendiente: 3400,
  },
  {
    id_seed: 'cli-vallesur',
    nombre: 'Remodelaciones Valle Sur',
    tipo: 'Constructor',
    rfc: 'RVS140305TY9',
    telefono: '55-7704-2950',
    direccion: 'Calzada del Valle #712',
    limite_credito: 30000,
    saldo_pendiente: 4850,
  },
];

/**
 * Genera un conjunto de 18 ventas y cotizaciones imaginarias realistas
 * distribuidas en los últimos 7 días y el día de hoy para dar vida al Dashboard,
 * Historial y Corte de Caja desde el primer instante.
 */
function generarVentasImaginarias(materiales, clientes) {
  const matPorSku = {};
  materiales.forEach((m) => {
    matPorSku[m.sku] = m;
  });

  const cliPorNombre = (parcial) =>
    clientes.find((c) => c.nombre.toLowerCase().includes(parcial.toLowerCase())) ||
    clientes[0];

  const haceDias = (diasAtras, hora, minuto) => {
    const d = new Date();
    d.setDate(d.getDate() - diasAtras);
    d.setHours(hora, minuto, 0, 0);
    return d;
  };

  const construirVenta = ({
    num,
    diasAtras,
    hora,
    minuto,
    tipo_documento = 'VENTA',
    estado = 'COMPLETADA',
    clienteKey,
    cajero = 'Sofía Ramírez',
    lineas,
    descuento_pct = 0,
    iva_aplicado = true,
    flete_monto = 0,
    metodo_pago = 'EFECTIVO',
    efectivo_extra = 0,
    tipo_entrega = 'MOSTRADOR',
    direccion_entrega = '',
    notas = '',
  }) => {
    const cliente = cliPorNombre(clienteKey);
    const items = lineas.map(([sku, cantidad]) => {
      const m = matPorSku[sku] || materiales[0];
      return {
        material_id: String(m.id || m._id || sku),
        sku: m.sku,
        nombre: m.nombre,
        categoria: m.categoria,
        unidad: m.unidad,
        cantidad,
        precio_unitario: m.precio_venta,
        subtotal: Number((m.precio_venta * cantidad).toFixed(2)),
      };
    });

    const subtotal = Number(
      items.reduce((acc, it) => acc + it.subtotal, 0).toFixed(2)
    );
    const descuento_monto = Number(((subtotal * descuento_pct) / 100).toFixed(2));
    const base = Number((subtotal - descuento_monto).toFixed(2));
    const iva_monto = iva_aplicado ? Number((base * 0.16).toFixed(2)) : 0;
    const total = Number((base + iva_monto + flete_monto).toFixed(2));

    let efectivo_recibido = 0;
    let cambio = 0;
    if (metodo_pago === 'EFECTIVO' && tipo_documento === 'VENTA') {
      efectivo_recibido = Number((Math.ceil(total / 100) * 100 + efectivo_extra).toFixed(2));
      if (efectivo_recibido < total) efectivo_recibido = total;
      cambio = Number((efectivo_recibido - total).toFixed(2));
    }

    const prefijo = tipo_documento === 'COTIZACION' ? 'COT' : 'VTA';
    const folio = `${prefijo}-2026-${String(num).padStart(4, '0')}`;

    return {
      folio,
      fecha: haceDias(diasAtras, hora, minuto),
      tipo_documento,
      estado,
      cliente_id: String(cliente.id || cliente._id || 'cli-general'),
      cliente_nombre: cliente.nombre,
      cajero_nombre: cajero,
      items,
      subtotal,
      descuento_pct,
      descuento_monto,
      iva_aplicado,
      iva_monto,
      flete_monto,
      total,
      metodo_pago: tipo_documento === 'COTIZACION' ? 'COTIZACION' : metodo_pago,
      efectivo_recibido,
      cambio,
      tipo_entrega,
      direccion_entrega,
      notas,
    };
  };

  return [
    // Día -6
    construirVenta({
      num: 1001,
      diasAtras: 6,
      hora: 9,
      minuto: 15,
      clienteKey: 'Constructora del Norte',
      cajero: 'Carlos Mendoza',
      lineas: [
        ['MAT-001', 30],
        ['MAT-006', 25],
        ['MAT-009', 15],
      ],
      descuento_pct: 5,
      flete_monto: 450,
      metodo_pago: 'TRANSFERENCIA',
      tipo_entrega: 'ENTREGA_OBRA',
      direccion_entrega: 'Obra Residencial Parque Norte Lote 12',
    }),
    construirVenta({
      num: 1002,
      diasAtras: 6,
      hora: 12,
      minuto: 40,
      clienteKey: 'Público',
      lineas: [
        ['MAT-002', 4],
        ['MAT-003', 3],
        ['MAT-017', 6],
      ],
      iva_aplicado: false,
      metodo_pago: 'EFECTIVO',
    }),
    // Día -5
    construirVenta({
      num: 1003,
      diasAtras: 5,
      hora: 10,
      minuto: 20,
      clienteKey: 'Méndez',
      lineas: [
        ['MAT-012', 250],
        ['MAT-001', 15],
        ['MAT-015', 3],
      ],
      flete_monto: 350,
      metodo_pago: 'TARJETA',
      tipo_entrega: 'ENTREGA_OBRA',
      direccion_entrega: 'Calle Hidalgo #204, Obra Casa Habitación',
    }),
    construirVenta({
      num: 1004,
      diasAtras: 5,
      hora: 15,
      minuto: 10,
      clienteKey: 'Público',
      lineas: [
        ['MAT-023', 2],
        ['MAT-024', 1],
      ],
      metodo_pago: 'TARJETA',
    }),
    // Día -4
    construirVenta({
      num: 1005,
      diasAtras: 4,
      hora: 8,
      minuto: 50,
      clienteKey: 'Castillo',
      cajero: 'Carlos Mendoza',
      lineas: [
        ['MAT-007', 20],
        ['MAT-008', 18],
        ['MAT-011', 40],
        ['MAT-016', 4],
      ],
      descuento_pct: 5,
      flete_monto: 500,
      metodo_pago: 'TRANSFERENCIA',
      tipo_entrega: 'ENTREGA_OBRA',
      direccion_entrega: 'Fracc. Lomas Etapa 3, Manzana 4',
    }),
    construirVenta({
      num: 1006,
      diasAtras: 4,
      hora: 13,
      minuto: 35,
      clienteKey: 'Juan Pérez',
      lineas: [
        ['MAT-001', 10],
        ['MAT-014', 120],
      ],
      iva_aplicado: false,
      metodo_pago: 'CREDITO',
      notas: 'Liquidación acordada a 15 días',
    }),
    // Día -3
    construirVenta({
      num: 1007,
      diasAtras: 3,
      hora: 11,
      minuto: 5,
      clienteKey: 'Valle Sur',
      lineas: [
        ['MAT-018', 8],
        ['MAT-019', 12],
        ['MAT-020', 1],
      ],
      flete_monto: 250,
      metodo_pago: 'TARJETA',
      tipo_entrega: 'ENTREGA_OBRA',
      direccion_entrega: 'Calzada del Valle #712',
    }),
    construirVenta({
      num: 1008,
      diasAtras: 3,
      hora: 16,
      minuto: 25,
      clienteKey: 'Público',
      lineas: [
        ['MAT-004', 5],
        ['MAT-005', 4],
      ],
      iva_aplicado: false,
      metodo_pago: 'EFECTIVO',
    }),
    // Día -2
    construirVenta({
      num: 1009,
      diasAtras: 2,
      hora: 9,
      minuto: 45,
      clienteKey: 'Constructora del Norte',
      lineas: [
        ['MAT-013', 2],
        ['MAT-001', 25],
        ['MAT-015', 5],
      ],
      descuento_pct: 3,
      flete_monto: 600,
      metodo_pago: 'CREDITO',
      tipo_entrega: 'ENTREGA_OBRA',
      direccion_entrega: 'Nave Industrial Sector B',
    }),
    construirVenta({
      num: 1010,
      diasAtras: 2,
      hora: 14,
      minuto: 15,
      clienteKey: 'Público',
      lineas: [
        ['MAT-021', 2],
        ['MAT-022', 2],
      ],
      metodo_pago: 'EFECTIVO',
    }),
    construirVenta({
      num: 1011,
      diasAtras: 2,
      hora: 17,
      minuto: 10,
      estado: 'CANCELADA',
      clienteKey: 'Público',
      lineas: [['MAT-020', 1]],
      metodo_pago: 'EFECTIVO',
      notas: 'Cliente solicitó cancelación antes de cargar en camioneta',
    }),
    // Día -1 (Ayer)
    construirVenta({
      num: 1012,
      diasAtras: 1,
      hora: 9,
      minuto: 30,
      clienteKey: 'Méndez',
      lineas: [
        ['MAT-001', 18],
        ['MAT-006', 15],
        ['MAT-008', 10],
      ],
      flete_monto: 300,
      metodo_pago: 'TRANSFERENCIA',
      tipo_entrega: 'ENTREGA_OBRA',
      direccion_entrega: 'Av. Reforma #128',
    }),
    construirVenta({
      num: 1013,
      diasAtras: 1,
      hora: 13,
      minuto: 20,
      clienteKey: 'Público',
      lineas: [
        ['MAT-001', 6],
        ['MAT-017', 10],
        ['MAT-009', 4],
      ],
      iva_aplicado: false,
      metodo_pago: 'EFECTIVO',
    }),
    construirVenta({
      num: 1014,
      diasAtras: 1,
      hora: 16,
      minuto: 50,
      clienteKey: 'Valle Sur',
      lineas: [
        ['MAT-023', 3],
        ['MAT-024', 2],
      ],
      metodo_pago: 'TARJETA',
    }),
    // Hoy (Día 0) — Alimentan el Corte de Caja actual y las métricas del día
    construirVenta({
      num: 1015,
      diasAtras: 0,
      hora: 8,
      minuto: 35,
      clienteKey: 'Público',
      lineas: [
        ['MAT-001', 8],
        ['MAT-002', 4],
        ['MAT-003', 2],
      ],
      iva_aplicado: false,
      metodo_pago: 'EFECTIVO',
      efectivo_extra: 100,
    }),
    construirVenta({
      num: 1016,
      diasAtras: 0,
      hora: 10,
      minuto: 15,
      clienteKey: 'Castillo',
      cajero: 'Carlos Mendoza',
      lineas: [
        ['MAT-006', 30],
        ['MAT-007', 12],
        ['MAT-009', 20],
        ['MAT-015', 3],
      ],
      descuento_pct: 5,
      flete_monto: 400,
      metodo_pago: 'TRANSFERENCIA',
      tipo_entrega: 'ENTREGA_OBRA',
      direccion_entrega: 'Obra Residencial Cedros #89',
    }),
    construirVenta({
      num: 1017,
      diasAtras: 0,
      hora: 11,
      minuto: 50,
      clienteKey: 'Público',
      lineas: [
        ['MAT-018', 4],
        ['MAT-019', 6],
        ['MAT-024', 1],
      ],
      metodo_pago: 'TARJETA',
    }),
    construirVenta({
      num: 1018,
      diasAtras: 0,
      hora: 13,
      minuto: 10,
      clienteKey: 'Juan Pérez',
      lineas: [
        ['MAT-012', 120],
        ['MAT-001', 6],
      ],
      iva_aplicado: false,
      metodo_pago: 'EFECTIVO',
    }),
    // Cotización activa de hoy para probar "Convertir a Venta"
    construirVenta({
      num: 201,
      diasAtras: 0,
      hora: 14,
      minuto: 25,
      tipo_documento: 'COTIZACION',
      estado: 'PENDIENTE',
      clienteKey: 'Constructora del Norte',
      cajero: 'Sofía Ramírez',
      lineas: [
        ['MAT-001', 50],
        ['MAT-012', 400],
        ['MAT-015', 6],
        ['MAT-016', 6],
      ],
      descuento_pct: 5,
      flete_monto: 750,
      tipo_entrega: 'ENTREGA_OBRA',
      direccion_entrega: 'Ampliación Bodega Industrial Norte',
      notas: 'Vigencia de precios: 7 días naturales',
    }),
  ];
}

module.exports = {
  hashPassword,
  CUENTAS_INICIALES,
  MATERIALES_INICIALES,
  CLIENTES_INICIALES,
  generarVentasImaginarias,
};

