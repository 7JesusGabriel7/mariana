const mongoose = require('mongoose');

const materialSchema = new mongoose.Schema(
  {
    sku: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    nombre: {
      type: String,
      required: true,
      trim: true,
    },
    categoria: {
      type: String,
      required: true,
      trim: true,
      default: 'Cementos y Morteros',
    },
    unidad: {
      type: String,
      required: true,
      trim: true,
      default: 'Pieza',
    },
    precio_compra: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    precio_venta: {
      type: Number,
      required: true,
      min: 0.01,
    },
    stock: {
      type: Number,
      required: true,
      default: 0,
    },
    stock_minimo: {
      type: Number,
      default: 10,
    },
    proveedor: {
      type: String,
      trim: true,
      default: 'Distribuidora Nacional',
    },
    icono: {
      type: String,
      default: 'ri-building-4-line',
      trim: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

module.exports = mongoose.model('Material', materialSchema);

