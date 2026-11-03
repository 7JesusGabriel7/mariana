const mongoose = require('mongoose');

const usuarioSchema = new mongoose.Schema(
  {
    nombre: {
      type: String,
      required: [true, 'El nombre del cliente es obligatorio'],
      trim: true,
    },
    uid_tarjeta: {
      type: String,
      required: [true, 'El UID de la tarjeta RFID es obligatorio'],
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    puntos_actuales: {
      type: Number,
      default: 0,
      min: [0, 'El saldo de puntos no puede ser negativo'],
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

module.exports = mongoose.model('Usuario', usuarioSchema);

