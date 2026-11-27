const mongoose = require('mongoose');

const clienteSchema = new mongoose.Schema(
  {
    nombre: {
      type: String,
      required: true,
      trim: true,
    },
    tipo: {
      type: String,
      enum: ['Público General', 'Constructor', 'Arquitecto', 'Empresa'],
      default: 'Constructor',
    },
    rfc: {
      type: String,
      uppercase: true,
      trim: true,
      default: 'XAXX010101000',
    },
    telefono: {
      type: String,
      trim: true,
      default: '',
    },
    direccion: {
      type: String,
      trim: true,
      default: '',
    },
    limite_credito: {
      type: Number,
      default: 0,
      min: 0,
    },
    saldo_pendiente: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

module.exports = mongoose.model('Cliente', clienteSchema);

