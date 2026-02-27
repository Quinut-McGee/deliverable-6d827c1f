/**
 * transfer.ts — Register storage for a recipient and transfer fungible tokens
 * on NEAR testnet, with balance checks before and after.
 *
 * Usage:
 *   npx ts-node transfer.ts
 *
 * Environment variables:
 *   NEAR_ACCOUNT_ID   — The token contract / sender account (e.g., "yourtoken.testnet")
 *   RECEIVER_ID       — The recipient account (e.g., "alice.testnet")
 *   TRANSFER_AMOUNT   — Amount in whole tokens (before decimals) (default: "1000")
 *   TOKEN_DECIMALS    — Decimal places of the token (default: "18")
 */

import { execSync } from "child_process";

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const ACCOUNT_ID = process.env.NEAR_ACCOUNT_ID;
const RECEIVER_ID = process.env.RECEIVER_ID;

if (!ACCOUNT_ID || !RECEIVER_ID) {
  console.error("Error: Set NEAR_ACCOUNT_ID and RECEIVER_ID environment variables.");
  console.error("  export NEAR_ACCOUNT_ID=yourtoken.testnet");
  console.error("  export RECEIVER_ID=alice.testnet");
  process.exit(1);
}

const TOKEN_DECIMALS = parseInt(process.env.TOKEN_DECIMALS || "18", 10);
const TRANSFER_WHOLE = BigInt(process.env.TRANSFER_AMOUNT || "1000");
const TRANSFER_RAW = TRANSFER_WHOLE * 10n ** BigInt(TOKEN_DECIMALS);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function run(cmd: string): string {
  console.log(`\n> ${cmd}`);
  const output = execSync(cmd, {
    stdio: ["inherit", "pipe", "inherit"],
    encoding: "utf-8",
  });
  if (output) {
    console.log(output.trim());
  }
  return (output || "").trim();
}

function getBalance(accountId: string): string {
  const result = run(
    `near view ${ACCOUNT_ID} ft_balance_of '{"account_id": "${accountId}"}'`
  );
  // The CLI typically returns the value as a quoted string, e.g., '1000000000000000000000'
  const match = result.match(/'(\d+)'/);
  return match ? match[1] : result;
}

// ---------------------------------------------------------------------------
// Step 1: Check balances before transfer
// ---------------------------------------------------------------------------

console.log("=== Step 1: Balances before transfer ===");

const senderBalanceBefore = getBalance(ACCOUNT_ID);
console.log(`Sender   (${ACCOUNT_ID}): ${senderBalanceBefore}`);

let receiverBalanceBefore: string;
try {
  receiverBalanceBefore = getBalance(RECEIVER_ID);
  console.log(`Receiver (${RECEIVER_ID}): ${receiverBalanceBefore}`);
} catch {
  console.log(`Receiver (${RECEIVER_ID}): not registered yet`);
  receiverBalanceBefore = "0";
}

// ---------------------------------------------------------------------------
// Step 2: Register storage for the recipient (if needed)
// ---------------------------------------------------------------------------

console.log("\n=== Step 2: Register storage for recipient ===");

// Check if the receiver already has a storage balance.
const storageCheck = run(
  `near view ${ACCOUNT_ID} storage_balance_of '{"account_id": "${RECEIVER_ID}"}'`
);

if (storageCheck.includes("null")) {
  console.log(`Registering storage for ${RECEIVER_ID}...`);
  run(
    `near call ${ACCOUNT_ID} storage_deposit ` +
      `'{"account_id": "${RECEIVER_ID}", "registration_only": true}' ` +
      `--accountId ${ACCOUNT_ID} --deposit 0.00125`
  );
  console.log("Storage registration complete.");
} else {
  console.log(`${RECEIVER_ID} is already registered.`);
}

// ---------------------------------------------------------------------------
// Step 3: Transfer tokens
// ---------------------------------------------------------------------------

console.log("\n=== Step 3: Transfer tokens ===");

const transferArgs = JSON.stringify({
  receiver_id: RECEIVER_ID,
  amount: TRANSFER_RAW.toString(),
  memo: "Token transfer via script",
});

run(
  `near call ${ACCOUNT_ID} ft_transfer '${transferArgs}' ` +
    `--accountId ${ACCOUNT_ID} --depositYocto 1`
);

console.log(
  `Transferred ${TRANSFER_WHOLE.toLocaleString()} tokens to ${RECEIVER_ID}`
);

// ---------------------------------------------------------------------------
// Step 4: Check balances after transfer
// ---------------------------------------------------------------------------

console.log("\n=== Step 4: Balances after transfer ===");

const senderBalanceAfter = getBalance(ACCOUNT_ID);
const receiverBalanceAfter = getBalance(RECEIVER_ID);

console.log(`Sender   (${ACCOUNT_ID}): ${senderBalanceAfter}`);
console.log(`Receiver (${RECEIVER_ID}): ${receiverBalanceAfter}`);

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------

console.log("\n=== Transfer Summary ===");
console.log(`From:   ${ACCOUNT_ID}`);
console.log(`To:     ${RECEIVER_ID}`);
console.log(`Amount: ${TRANSFER_WHOLE.toLocaleString()} tokens (${TRANSFER_RAW} raw)`);
console.log(`Sender balance:   ${senderBalanceBefore} -> ${senderBalanceAfter}`);
console.log(`Receiver balance: ${receiverBalanceBefore} -> ${receiverBalanceAfter}`);
console.log("\nTransfer complete.");
