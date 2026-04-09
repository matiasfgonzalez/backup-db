# Imagen base
FROM node:20-alpine

# Instalar pg_dump (postgres client) + gzip
RUN apk add --no-cache postgresql-client bash gzip

# Crear carpeta de trabajo
WORKDIR /app

# Copiar package.json
COPY package*.json ./

# Instalar dependencias
RUN npm install

# Copiar el resto
COPY . .

# Crear carpetas dentro del contenedor
RUN mkdir -p /app/backups/db /app/logs

# Comando por defecto
CMD ["node", "backup.js"]