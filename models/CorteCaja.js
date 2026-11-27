const mongoose = require('mongoose');

const corteCajaSchema = new mongoose.Schema(
  {
    folio_corte: {
      type: String,
      required: true,
      unique: true,
    },
    fecha_apertura: {
      type: Date,
      default: Date.now,
    },
    fecha_cierre: {
      type: Date,
      default: null,
    },
    cajero: {
      type: String,
      default: 'Administrador',
    },
    fondo_inicial: {
      type: Number,
      default: 2500,
    },
    ventas_efectivo: {
      type: Number,
      default: 0,
    },
    ventas_tarjeta: {
      type: Number,
      default: 0,
    },
    ventas_transferencia: {
      type: Number,
      default: 0,
    },
    ventas_credito: {
      type: Number,
      default: 0,
    },
    abonos_efectivo: {
      type: Number,
      default: 0,
    },
    efectivo_esperado: {
      type: Number,
      default: 2500,
    },
    efectivo_contado: {
      type: Number,
      default: 0,
    },
    diferencia: {
      type: Number,
      default: 0,
    },
    total_operaciones: {
      type: Number,
      default: 0,
    },
    notas: {
      type: String,
      default: '',
    },
    estado: {
      type: String,
      enum: ['ABIERTO', 'CERRADO'],
      default: 'ABIERTO',
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

module.exports = mongoose.model('CorteCaja', corteCajaSchema);

