const mongoose = require('mongoose');

const ventaItemSchema = new mongoose.Schema(
  {
    material_id: String,
    sku: String,
    nombre: String,
    categoria: String,
    unidad: String,
    cantidad: Number,
    precio_unitario: Number,
    subtotal: Number,
  },
  { _id: false }
);

const ventaSchema = new mongoose.Schema(
  {
    folio: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    fecha: {
      type: Date,
      default: Date.now,
    },
    tipo_documento: {
      type: String,
      enum: ['VENTA', 'COTIZACION'],
      default: 'VENTA',
    },
    estado: {
      type: String,
      enum: ['COMPLETADA', 'CANCELADA', 'PENDIENTE'],
      default: 'COMPLETADA',
    },
    cliente_id: {
      type: String,
      default: 'cli-general',
    },
    cliente_nombre: {
      type: String,
      default: 'Público en General',
    },
    cajero_nombre: {
      type: String,
      default: 'Administrador',
    },
    items: [ventaItemSchema],
    subtotal: {
      type: Number,
      required: true,
    },
    descuento_pct: {
      type: Number,
      default: 0,
    },
    descuento_monto: {
      type: Number,
      default: 0,
    },
    iva_aplicado: {
      type: Boolean,
      default: true,
    },
    iva_monto: {
      type: Number,
      default: 0,
    },
    flete_monto: {
      type: Number,
      default: 0,
    },
    total: {
      type: Number,
      required: true,
    },
    metodo_pago: {
      type: String,
      enum: ['EFECTIVO', 'TARJETA', 'TRANSFERENCIA', 'CREDITO', 'COTIZACION'],
      default: 'EFECTIVO',
    },
    efectivo_recibido: {
      type: Number,
      default: 0,
    },
    cambio: {
      type: Number,
      default: 0,
    },
    tipo_entrega: {
      type: String,
      enum: ['MOSTRADOR', 'ENTREGA_OBRA'],
      default: 'MOSTRADOR',
    },
    direccion_entrega: {
      type: String,
      default: '',
    },
    notas: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

module.exports = mongoose.model('Venta', ventaSchema);

