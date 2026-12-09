import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

dotenv.config();

const SCHEMAS = ["03_entrega", "02_procesado"];

function resolvePgBinary(toolName) {
  const exe = process.platform === "win32" ? `${toolName}.exe` : toolName;
  const probe = spawnSync(exe, ["--version"], { stdio: "ignore" });
  if (probe.status === 0) return exe;

  if (process.platform === "win32") {
    const pgRoot = "C:\\Program Files\\PostgreSQL";
    if (fs.existsSync(pgRoot)) {
      const versions = fs
        .readdirSync(pgRoot)
        .filter((d) => /^\d+$/.test(d))
        .sort((a, b) => Number(b) - Number(a));
      for (const ver of versions) {
        const candidate = path.join(pgRoot, ver, "bin", exe);
        if (fs.existsSync(candidate)) return candidate;
      }
    }
  }

  throw new Error(`PostgreSQL binary '${toolName}' not found in PATH or standard install locations.`);
}

function timestampTag() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}`;
}

function runExport(outputArg) {
  const sourceUrl = process.env.DATABASE_URL;
  if (!sourceUrl) {
    throw new Error("DATABASE_URL is required in environment or .env");
  }

  const outFile = outputArg
    ? path.resolve(outputArg)
    : path.resolve("backups", `vega_db_${timestampTag()}.dump`);

  fs.mkdirSync(path.dirname(outFile), { recursive: true });

  const pgDump = resolvePgBinary("pg_dump");
  const args = [
    "--format=custom",
    "--no-owner",
    "--no-acl",
    "--verbose",
    ...SCHEMAS.flatMap((s) => ["--schema", s]),
    "--file",
    outFile,
    sourceUrl,
  ];

  console.log(`Exporting schemas [${SCHEMAS.join(", ")}] to ${outFile}`);
  const result = spawnSync(pgDump, args, { stdio: "inherit" });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }

  const sizeMb = (fs.statSync(outFile).size / (1024 * 1024)).toFixed(2);
  console.log(`Export complete: ${outFile} (${sizeMb} MB)`);
}

function runRestore(dumpArg, flags) {
  if (!dumpArg) {
    throw new Error("Dump file path is required: node scripts/db-sync.mjs restore <file.dump> --confirm-target");
  }
  if (!flags.includes("--confirm-target")) {
    throw new Error("Safety check: pass --confirm-target to restore into TARGET_DATABASE_URL.");
  }

  const targetUrl = process.env.TARGET_DATABASE_URL;
  if (!targetUrl) {
    throw new Error("TARGET_DATABASE_URL environment variable is required for restore.");
  }

  const dumpFile = path.resolve(dumpArg);
  if (!fs.existsSync(dumpFile)) {
    throw new Error(`Dump file not found: ${dumpFile}`);
  }

  const pgRestore = resolvePgBinary("pg_restore");
  const args = [
    "--no-owner",
    "--no-acl",
    "--clean",
    "--if-exists",
    "--verbose",
    "--dbname",
    targetUrl,
    dumpFile,
  ];

  console.log(`Restoring ${dumpFile} into TARGET_DATABASE_URL`);
  const result = spawnSync(pgRestore, args, { stdio: "inherit" });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
  console.log("Restore complete.");
}

function main() {
  const [, , command, arg1, ...rest] = process.argv;

  if (command === "export") {
    runExport(arg1);
    return;
  }

  if (command === "restore") {
    runRestore(arg1, rest);
    return;
  }

  console.log("Usage:");
  console.log("  node scripts/db-sync.mjs export [output.dump]");
  console.log("  TARGET_DATABASE_URL=... node scripts/db-sync.mjs restore <file.dump> --confirm-target");
  process.exit(1);
}

main();
