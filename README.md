# backup-db

Backup automatizado de bases de datos PostgreSQL con compresión gzip, rotación por antigüedad y logging. Diseñado para correr en Docker.

## Estructura del proyecto

```
backup-db/
├── backup.js            # Script principal de backup
├── docker-compose.yml   # Orquestación del contenedor
├── Dockerfile           # Imagen basada en node:20-alpine + pg_dump
├── package.json         # Dependencias (dotenv)
├── .env                 # Variables de entorno (no se sube a git)
├── .gitignore
├── .dockerignore
├── backups/
│   └── db/              # Archivos .sql.gz generados
└── logs/
    └── backup.log       # Log de ejecución
```

## Requisitos

- Docker y Docker Compose

## Configuración

Crear un archivo `.env` en la raíz del proyecto:

```env
DATABASE_URL=postgresql://usuario:password@host:5432/basededatos?sslmode=require
BACKUP_DIR=/app/backups/db
LOG_DIR=/app/logs
RETENTION_DAYS=7
```

### Notas sobre la URL de conexión

- **Neon**: Usar la conexión **directa**, no la del pooler. El hostname no debe contener `-pooler`.
- **`sslmode=require`**: Necesario para conexiones remotas.
- **`channel_binding=require`**: Solo compatible con `pg_dump` v16+. La imagen Alpine instala v15 por defecto, así que evitar este parámetro salvo que se use una imagen con PostgreSQL 16+.

## Uso

### Con Docker Compose (recomendado)

```bash
# Construir la imagen
docker compose build

# Ejecutar el backup
docker compose run --rm backup
```

### Ejecución local (requiere pg_dump y gzip en el sistema)

```bash
npm install
node backup.js
```

## Qué hace el backup

1. Crea las carpetas de backup y logs si no existen
2. Ejecuta `pg_dump` con las siguientes opciones:
    - `--no-owner --no-acl` — Portabilidad: permite restaurar en cualquier servidor sin conflictos de roles
    - `--clean --if-exists` — Genera `DROP TABLE IF EXISTS` antes de cada `CREATE` para restauración limpia
3. Comprime la salida con `gzip` (pipe con `set -o pipefail` para detectar errores de `pg_dump`)
4. Valida que el archivo generado exista y no esté vacío/corrupto
5. Elimina backups con más de `RETENTION_DAYS` días de antigüedad
6. Registra todo en `logs/backup.log`

### Formato de salida

```
backups/db/backup-2026-04-09T12-00-00-000Z.sql.gz
```

## Restaurar un backup

```bash
gunzip < backups/db/backup-2026-04-09T12-00-00-000Z.sql.gz | psql "DATABASE_URL"
```

Reemplazar `DATABASE_URL` con la URL de conexión de destino.

> Los flags `--clean --if-exists` en el dump generan sentencias `DROP` antes de `CREATE`, por lo que la restauración reemplaza las tablas existentes.

## Automatización con cron

Para ejecutar backups periódicos, agregar un cron en el host:

```bash
# Backup diario a las 3:00 AM
0 3 * * * cd /ruta/al/proyecto && docker compose run --rm backup >> /var/log/backup-cron.log 2>&1
```

## Logs

Los logs se guardan en `logs/backup.log` con formato:

```
[2026-04-09T03:00:00.000Z] 🚀 Iniciando backup...
[2026-04-09T03:00:05.000Z] ✅ Backup creado: /app/backups/db/backup-2026-04-09T03-00-00-000Z.sql.gz (256.3 KB)
[2026-04-09T03:00:05.000Z] 🧹 Eliminado backup viejo: backup-2026-04-01T03-00-00-000Z.sql.gz
[2026-04-09T03:00:05.000Z] 🎉 Backup finalizado
```
