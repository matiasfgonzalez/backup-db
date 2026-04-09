import { exec } from "child_process";
import fs from "fs";
import path from "path";
import dotenv from "dotenv";

dotenv.config();

const BACKUP_DIR = process.env.BACKUP_DIR;
const LOG_DIR = process.env.LOG_DIR;
const RETENTION_DAYS = parseInt(process.env.RETENTION_DAYS);

const DATE = new Date().toISOString().replace(/[:.]/g, "-");
const FILE = path.join(BACKUP_DIR, `backup-${DATE}.sql.gz`);
const LOG_FILE = path.join(LOG_DIR, "backup.log");

function log(message) {
    const time = new Date().toISOString();
    fs.appendFileSync(LOG_FILE, `[${time}] ${message}\n`);
}

function ensureDirs() {
    if (!fs.existsSync(BACKUP_DIR))
        fs.mkdirSync(BACKUP_DIR, { recursive: true });
    if (!fs.existsSync(LOG_DIR)) fs.mkdirSync(LOG_DIR, { recursive: true });
}

function cleanupOldBackups() {
    const files = fs.readdirSync(BACKUP_DIR);

    files.forEach((file) => {
        const filePath = path.join(BACKUP_DIR, file);
        const stats = fs.statSync(filePath);

        const ageDays = (Date.now() - stats.mtimeMs) / (1000 * 60 * 60 * 24);

        if (ageDays > RETENTION_DAYS) {
            fs.unlinkSync(filePath);
            log(`🧹 Eliminado backup viejo: ${file}`);
        }
    });
}

function runBackup() {
    log("🚀 Iniciando backup...");

    // set -o pipefail: si pg_dump falla, el pipe entero falla (no se enmascara por gzip)
    // --no-owner --no-acl: portabilidad al restaurar en otro servidor
    // --clean --if-exists: genera DROP antes de CREATE para restauración limpia
    const cmd = `bash -c 'set -o pipefail; pg_dump --no-owner --no-acl --clean --if-exists "${process.env.DATABASE_URL}" | gzip > "${FILE}"'`;

    exec(cmd, (error, stdout, stderr) => {
        if (error) {
            log(`❌ ERROR: ${error.message}`);
            if (stderr) log(`❌ STDERR: ${stderr}`);
            console.error("Error en backup:", error.message);
            // Eliminar archivo corrupto/vacío si se creó
            if (fs.existsSync(FILE)) fs.unlinkSync(FILE);
            process.exit(1);
        }

        // Verificar que el archivo existe y no está vacío
        if (!fs.existsSync(FILE)) {
            log("❌ ERROR: Archivo de backup no fue creado");
            console.error("Error: archivo de backup no creado");
            process.exit(1);
        }

        const fileSize = fs.statSync(FILE).size;
        if (fileSize < 100) {
            log(
                `❌ ERROR: Backup sospechosamente pequeño (${fileSize} bytes), posible fallo`
            );
            console.error(
                `Error: backup demasiado pequeño (${fileSize} bytes)`
            );
            fs.unlinkSync(FILE);
            process.exit(1);
        }

        log(`✅ Backup creado: ${FILE} (${(fileSize / 1024).toFixed(1)} KB)`);
        cleanupOldBackups();
        log("🎉 Backup finalizado");
        console.log("Backup OK:", FILE);
    });
}

ensureDirs();
runBackup();
