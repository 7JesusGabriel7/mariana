const mongoose = require('mongoose');

const productoSchema = new mongoose.Schema(
  {
    sku: {
      type: String,
      required: [true, 'El código SKU es obligatorio'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    nombre: {
      type: String,
      required: [true, 'El nombre del producto es obligatorio'],
      trim: true,
    },
    categoria: {
      type: String,
      required: [true, 'La categoría es obligatoria'],
      trim: true,
      default: 'Herramienta Manual',
    },
    precio: {
      type: Number,
      required: [true, 'El precio es obligatorio'],
      min: [0.01, 'El precio debe ser mayor a 0'],
    },
    icono: {
      type: String,
      default: 'ri-tools-line',
      trim: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

module.exports = mongoose.model('Producto', productoSchema);

