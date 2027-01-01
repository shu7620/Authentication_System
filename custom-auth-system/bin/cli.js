#!/usr/bin/env node
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { execSync } from "child_process";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

//* Source `src/` inside your published package
const templateDir = path.resolve(__dirname, "../src");

//* Target folder passed by the user (e.g., `npx @shu7620/create-auth my-auth`)
const targetArg = process.argv[2] || "auth-service";
const targetDir = path.resolve(process.cwd(), targetArg);

const REQUIRED_DEPS = [
  "express",
  "mongoose",
  "ioredis",
  "argon2",
  "jsonwebtoken",
  "cookie-parser",
  "cors",
  "helmet",
  "dotenv",
  "zod",
  "express-rate-limit",
  "rate-limit-redis",
  "otplib",
  "qrcode",
  "@simplewebauthn/server",
];

if (fs.existsSync(targetDir)) {
  console.error(`Error: Directory "${targetArg}" already exists.`);
  process.exit(1);
}

console.log(`\nScaffolding custom auth system into ./${targetArg} ...`);

//* 1. Copy src/ files directly (Node 16.7+ built-in, zero extra deps)
fs.cpSync(templateDir, path.join(targetDir, "src"), {
  recursive: true,
  filter: (src) => !src.includes("lambda.js"), //* omit Lambda entry point if unwanted
});

//* 2. Write a starter package.json for the scaffolded project
const starterPkg = {
  name: path.basename(targetDir),
  version: "1.0.0",
  type: "module",
  scripts: {
    start: "node src/server.js",
    dev: "node --watch src/server.js",
  },
};

fs.writeFileSync(
  path.join(targetDir, "package.json"),
  JSON.stringify(starterPkg, null, 2)
);

//* 3. Copy .env.example if present
const envExampleSrc = path.resolve(__dirname, "../.env.example");
if (fs.existsSync(envExampleSrc)) {
  fs.copyFileSync(envExampleSrc, path.join(targetDir, ".env.example"));
}

//* 4. Install dependencies automatically
console.log("Installing dependencies...");
execSync(`npm install ${REQUIRED_DEPS.join(" ")}`, {
  cwd: targetDir,
  stdio: "inherit",
});

console.log(`\nDone! Next steps:\n`);
console.log(`  cd ${targetArg}`);
console.log(`  cp .env.example .env   # Fill in MONGO_URI, REDIS_URL, JWT_ACCESS_SECRET, etc.`);
console.log(`  npm run dev\n`);