# Imagen base ligera y oficial de Node.js sobre Alpine Linux
FROM node:20-alpine

# Directorio de trabajo dentro del contenedor
WORKDIR /usr/src/app

# Variable de entorno para optimizar dependencias de producción
ENV NODE_ENV=production

# Copiar manifiestos primero para aprovechar la caché de capas de Docker
COPY package*.json ./

# Instalar únicamente dependencias de producción y limpiar caché de npm
RUN npm install --omit=dev && npm cache clean --force

# Copiar el código fuente de la aplicación (backend, modelos y frontend estático)
COPY . .

# Exponer el puerto 3000 para HTTP + Socket.IO
EXPOSE 3000

# Ejecutar con el usuario sin privilegios 'node' incluido en Alpine
USER node

# Comando de arranque del servidor
CMD ["node", "server.js"]

