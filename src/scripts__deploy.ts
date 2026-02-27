/**
 * deploy.ts — Build, deploy, and initialize a NEP-141 fungible token contract
 * on NEAR testnet.
 *
 * Usage:
 *   npx ts-node deploy.ts
 *
 * Environment variables:
 *   NEAR_ACCOUNT_ID  — The testnet account to deploy to (e.g., "yourtoken.testnet")
 *   TOKEN_NAME       — Human-readable token name   (default: "My Token")
 *   TOKEN_SYMBOL     — Token ticker symbol          (default: "MYT")
 *   TOKEN_DECIMALS   — Decimal places               (default: "18")
 *   INITIAL_SUPPLY   — Tokens to mint (in whole units, before decimals) (default: "1000000000")
 */

import { execSync } from "child_process";
import * as path from "path";
import * as fs from "fs";

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const ACCOUNT_ID = process.env.NEAR_ACCOUNT_ID;
if (!ACCOUNT_ID) {
  console.error("Error: Set NEAR_ACCOUNT_ID environment variable.");
  console.error("  export NEAR_ACCOUNT_ID=yourtoken.testnet");
  process.exit(1);
}

const TOKEN_NAME = process.env.TOKEN_NAME || "My Token";
const TOKEN_SYMBOL = process.env.TOKEN_SYMBOL || "MYT";
const TOKEN_DECIMALS = parseInt(process.env.TOKEN_DECIMALS || "18", 10);
const INITIAL_SUPPLY_WHOLE = BigInt(process.env.INITIAL_SUPPLY || "1000000000");

// Compute the raw amount including decimals.
const INITIAL_SUPPLY_RAW = INITIAL_SUPPLY_WHOLE * 10n ** BigInt(TOKEN_DECIMALS);

const CONTRACT_DIR = path.resolve(__dirname, "..", "contract");
const WASM_PATH = path.join(
  CONTRACT_DIR,
  "target",
  "wasm32-unknown-unknown",
  "release",
  "token_contract.wasm"
);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function run(cmd: string, cwd?: string): string {
  console.log(`\n> ${cmd}`);
  const output = execSync(cmd, {
    cwd: cwd || process.cwd(),
    stdio: ["inherit", "pipe", "inherit"],
    encoding: "utf-8",
  });
  if (output) {
    console.log(output.trim());
  }
  return (output || "").trim();
}

// ---------------------------------------------------------------------------
// Step 1: Build the contract
// ---------------------------------------------------------------------------

console.log("=== Step 1: Building the contract ===");
run("cargo build --target wasm32-unknown-unknown --release", CONTRACT_DIR);

if (!fs.existsSync(WASM_PATH)) {
  // The binary name uses underscores instead of hyphens.
  const altPath = WASM_PATH.replace("token_contract", "token-contract");
  if (fs.existsSync(altPath)) {
    fs.copyFileSync(altPath, WASM_PATH);
  } else {
    console.error(`Error: WASM binary not found at ${WASM_PATH}`);
    process.exit(1);
  }
}

console.log(`WASM binary: ${WASM_PATH}`);

// Optional: optimize with wasm-opt if available.
try {
  const optimizedPath = WASM_PATH.replace(".wasm", "_optimized.wasm");
  run(`wasm-opt -Oz ${WASM_PATH} -o ${optimizedPath}`);
  console.log(`Optimized binary: ${optimizedPath}`);
} catch {
  console.log("wasm-opt not found; skipping optimization (install binaryen to enable).");
}

// ---------------------------------------------------------------------------
// Step 2: Deploy the contract
// ---------------------------------------------------------------------------

console.log("\n=== Step 2: Deploying the contract ===");
run(`near deploy ${ACCOUNT_ID} --wasmFile ${WASM_PATH}`);

// ---------------------------------------------------------------------------
// Step 3: Initialize the contract
// ---------------------------------------------------------------------------

console.log("\n=== Step 3: Initializing the contract ===");

const initArgs = JSON.stringify({
  owner_id: ACCOUNT_ID,
  name: TOKEN_NAME,
  symbol: TOKEN_SYMBOL,
  decimals: TOKEN_DECIMALS,
  icon: null,
  reference: null,
  reference_hash: null,
});

run(
  `near call ${ACCOUNT_ID} new '${initArgs}' --accountId ${ACCOUNT_ID}`
);

// ---------------------------------------------------------------------------
// Step 4: Mint initial supply
// ---------------------------------------------------------------------------

console.log("\n=== Step 4: Minting initial supply ===");

const mintArgs = JSON.stringify({
  receiver_id: ACCOUNT_ID,
  amount: INITIAL_SUPPLY_RAW.toString(),
});

run(
  `near call ${ACCOUNT_ID} ft_mint '${mintArgs}' --accountId ${ACCOUNT_ID}`
);

// ---------------------------------------------------------------------------
// Step 5: Verify
// ---------------------------------------------------------------------------

console.log("\n=== Step 5: Verification ===");

run(`near view ${ACCOUNT_ID} ft_metadata`);
run(`near view ${ACCOUNT_ID} ft_total_supply`);
run(
  `near view ${ACCOUNT_ID} ft_balance_of '{"account_id": "${ACCOUNT_ID}"}'`
);

console.log("\n=== Deployment complete ===");
console.log(`Token:   ${TOKEN_NAME} (${TOKEN_SYMBOL})`);
console.log(`Account: ${ACCOUNT_ID}`);
console.log(`Supply:  ${INITIAL_SUPPLY_WHOLE.toLocaleString()} ${TOKEN_SYMBOL}`);
