# Token Launch Guide on NEAR Protocol

A comprehensive, step-by-step guide to creating, deploying, and managing a
fungible token on the NEAR blockchain using the NEP-141 standard.

---

## Table of Contents

1. [Introduction](#1-introduction)
2. [Prerequisites](#2-prerequisites)
3. [Creating a NEAR Testnet Account](#3-creating-a-near-testnet-account)
4. [Understanding the NEP-141 Standard](#4-understanding-the-nep-141-standard)
5. [Writing the Fungible Token Contract](#5-writing-the-fungible-token-contract)
6. [Building the Contract](#6-building-the-contract)
7. [Deploying to Testnet](#7-deploying-to-testnet)
8. [Storage Registration (NEP-145)](#8-storage-registration-nep-145)
9. [Minting the Initial Supply](#9-minting-the-initial-supply)
10. [Transferring Tokens](#10-transferring-tokens)
11. [Token Metadata (NEP-148)](#11-token-metadata-nep-148)
12. [Integrating with DEXes (Ref Finance)](#12-integrating-with-dexes-ref-finance)
13. [Token Distribution Plan](#13-token-distribution-plan)
14. [Security Considerations](#14-security-considerations)
15. [Mainnet Deployment Checklist](#15-mainnet-deployment-checklist)

---

## 1. Introduction

Fungible tokens on NEAR Protocol follow the **NEP-141** standard, which is
analogous to ERC-20 on Ethereum but designed to leverage NEAR's unique
architecture. Key differences include:

- **Storage staking**: Every account that holds your token must pay for its own
  on-chain storage (NEP-145). This prevents spam and ensures economic
  sustainability.
- **Transfer-and-call**: `ft_transfer_call` allows a transfer and a contract
  invocation in a single transaction, removing the need for the approve/
  transferFrom two-step pattern.
- **Metadata standard**: NEP-148 provides a uniform way to expose token name,
  symbol, decimals, and icon on-chain.

This guide walks through creating a production-quality fungible token contract
in Rust, deploying it to NEAR testnet, performing transfers, and preparing for
a mainnet launch.

---

## 2. Prerequisites

### Software

| Tool             | Version   | Purpose                           |
|------------------|-----------|-----------------------------------|
| Rust toolchain   | 1.78+     | Compile the smart contract        |
| `wasm32-unknown-unknown` target | -  | WASM compilation target     |
| NEAR CLI         | 0.17+     | Interact with the NEAR blockchain |
| Node.js          | 20 LTS+   | Run deployment/transfer scripts   |
| npm or yarn      | latest    | Manage JS dependencies            |

### Install Rust and the WASM Target

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source "$HOME/.cargo/env"
rustup target add wasm32-unknown-unknown
```

### Install NEAR CLI

```bash
npm install -g near-cli
```

Verify the installation:

```bash
near --version
```

### Install Node.js (if not already present)

Use [nvm](https://github.com/nvm-sh/nvm):

```bash
nvm install 20
nvm use 20
```

---

## 3. Creating a NEAR Testnet Account

A testnet account is free and essential for testing before mainnet.

### Option A: NEAR Wallet (web)

1. Navigate to <https://testnet.mynearwallet.com>.
2. Click **Create Account**.
3. Choose a readable account ID, e.g., `yourname.testnet`.
4. Store the seed phrase securely.

### Option B: NEAR CLI

```bash
near create-account yourtoken.testnet \
  --useFaucet
```

The faucet automatically funds the account with testnet NEAR for gas and
storage.

### Verify the Account

```bash
near state yourtoken.testnet
```

You should see a balance of at least 10 NEAR (testnet).

---

## 4. Understanding the NEP-141 Standard

NEP-141 defines the **core fungible token interface**. Every compliant contract
must expose these methods:

### Core Transfer Methods

```
ft_transfer(receiver_id, amount, memo)
```

Transfers `amount` tokens from the caller to `receiver_id`. The optional `memo`
field can carry arbitrary context (e.g., an invoice reference).

```
ft_transfer_call(receiver_id, amount, memo, msg)
```

Transfers tokens and then calls `ft_on_transfer` on the receiver contract,
passing `msg`. The receiver returns how many tokens to refund.

### View Methods

```
ft_total_supply() -> U128
ft_balance_of(account_id) -> U128
```

### Related Standards

- **NEP-145** (Storage Management): `storage_deposit`, `storage_withdraw`,
  `storage_unregister`, `storage_balance_of`, `storage_balance_bounds`.
- **NEP-148** (Metadata): `ft_metadata() -> FungibleTokenMetadata`.

All three standards are implemented in the
`near-contract-standards` crate, which provides a battle-tested
`FungibleToken` struct.

---

## 5. Writing the Fungible Token Contract

The full contract source lives in `contract/src/lib.rs`. Here is a condensed
walkthrough of the key parts.

### Project Structure

```
contract/
  Cargo.toml          # Rust manifest with NEAR SDK dependencies
  src/
    lib.rs            # Contract implementation
```

### Key Design Decisions

1. **Owner-only minting** -- only the account that deployed the contract can
   mint new tokens via `ft_mint`.
2. **Immutable metadata** -- metadata is set at initialization and cannot be
   changed afterward.
3. **Storage management via near-contract-standards** -- rather than
   reimplementing NEP-145, we delegate to the `FungibleToken` helper.

### Initialization

The `new` function accepts metadata fields and registers the owner account
for storage:

```rust
#[init]
pub fn new(
    owner_id: AccountId,
    name: String,
    symbol: String,
    decimals: u8,
    icon: Option<String>,
    reference: Option<String>,
    reference_hash: Option<Base64VecU8>,
) -> Self { ... }
```

### Minting

```rust
pub fn ft_mint(&mut self, receiver_id: AccountId, amount: U128) {
    assert_eq!(
        env::predecessor_account_id(),
        self.owner_id,
        "Only the owner can mint tokens"
    );
    // register storage if needed, then deposit
}
```

### Transfer Hooks

`ft_transfer` and `ft_transfer_call` are derived automatically by
implementing the `FungibleTokenCore` trait via the macro provided in
`near-contract-standards`.

---

## 6. Building the Contract

From the `contract/` directory:

```bash
cargo build --target wasm32-unknown-unknown --release
```

The compiled WASM binary will be at:

```
target/wasm32-unknown-unknown/release/token_contract.wasm
```

### Optimizing the Binary (recommended)

Install `wasm-opt` (part of Binaryen):

```bash
# Ubuntu / Debian
sudo apt install binaryen

# macOS
brew install binaryen
```

Then optimize:

```bash
wasm-opt -Oz \
  target/wasm32-unknown-unknown/release/token_contract.wasm \
  -o target/wasm32-unknown-unknown/release/token_contract_optimized.wasm
```

A smaller binary means lower deployment costs.

---

## 7. Deploying to Testnet

### Using NEAR CLI

```bash
near deploy yourtoken.testnet \
  --wasmFile target/wasm32-unknown-unknown/release/token_contract_optimized.wasm
```

### Initializing the Contract

```bash
near call yourtoken.testnet new \
  '{
    "owner_id": "yourtoken.testnet",
    "name": "My Token",
    "symbol": "MYT",
    "decimals": 18,
    "icon": null,
    "reference": null,
    "reference_hash": null
  }' \
  --accountId yourtoken.testnet
```

### Using the TypeScript Deployment Script

```bash
cd scripts/
npm install
npx ts-node deploy.ts
```

The `deploy.ts` script automates building, deploying, and initializing.

---

## 8. Storage Registration (NEP-145)

On NEAR, each account that will hold your token must first register by
depositing a small amount of NEAR to cover on-chain storage. This is a
fundamental difference from ERC-20.

### Why Storage Registration Exists

Smart contract state on NEAR costs approximately 1 NEAR per 100 KB. Without
storage deposits, a malicious actor could spam millions of zero-balance entries
and force the contract deployer to pay for all of it.

### Register an Account

```bash
near call yourtoken.testnet storage_deposit \
  '{"account_id": "alice.testnet"}' \
  --accountId alice.testnet \
  --deposit 0.00125
```

The minimum required deposit can be queried:

```bash
near view yourtoken.testnet storage_balance_bounds
```

### Check Storage Balance

```bash
near view yourtoken.testnet storage_balance_of \
  '{"account_id": "alice.testnet"}'
```

Returns:

```json
{ "total": "1250000000000000000000", "available": "0" }
```

### Withdraw Excess Storage Deposit

If an account deposited more than the minimum:

```bash
near call yourtoken.testnet storage_withdraw \
  '{"amount": "100000000000000000000"}' \
  --accountId alice.testnet \
  --depositYocto 1
```

---

## 9. Minting the Initial Supply

Only the owner account (set during initialization) can mint:

```bash
near call yourtoken.testnet ft_mint \
  '{
    "receiver_id": "yourtoken.testnet",
    "amount": "1000000000000000000000000000"
  }' \
  --accountId yourtoken.testnet
```

This mints 1,000,000,000 tokens (assuming 18 decimals).

### Verify the Supply

```bash
near view yourtoken.testnet ft_total_supply
```

```bash
near view yourtoken.testnet ft_balance_of \
  '{"account_id": "yourtoken.testnet"}'
```

Both should return `"1000000000000000000000000000"`.

---

## 10. Transferring Tokens

### Simple Transfer

Ensure the recipient has registered storage first (see Section 8), then:

```bash
near call yourtoken.testnet ft_transfer \
  '{
    "receiver_id": "alice.testnet",
    "amount": "5000000000000000000000",
    "memo": "Payment for services"
  }' \
  --accountId yourtoken.testnet \
  --depositYocto 1
```

The `--depositYocto 1` is required by NEP-141 as a security measure to confirm
the caller intends to transfer tokens.

### Transfer-and-Call

To transfer tokens to a contract that will process them:

```bash
near call yourtoken.testnet ft_transfer_call \
  '{
    "receiver_id": "dex-contract.testnet",
    "amount": "1000000000000000000000",
    "memo": null,
    "msg": "{\"action\":\"swap\",\"pool_id\":0}"
  }' \
  --accountId yourtoken.testnet \
  --depositYocto 1 \
  --gas 100000000000000
```

The `msg` field is passed to the receiver's `ft_on_transfer` callback.

### Automated Transfers via Script

Use the provided `scripts/transfer.ts` for programmatic transfers:

```bash
cd scripts/
npx ts-node transfer.ts
```

---

## 11. Token Metadata (NEP-148)

Metadata lets wallets and explorers display your token correctly. The struct
includes:

| Field            | Type             | Description                            |
|------------------|------------------|----------------------------------------|
| `spec`           | `String`         | Always `"ft-1.0.0"`                    |
| `name`           | `String`         | Human-readable name, e.g., "My Token"  |
| `symbol`        | `String`         | Ticker symbol, e.g., "MYT"             |
| `icon`           | `Option<String>` | Data URL (SVG or small PNG in base64)  |
| `reference`      | `Option<String>` | URL to a JSON file with extended info  |
| `reference_hash` | `Option<Base64VecU8>` | SHA-256 hash of the reference file |
| `decimals`       | `u8`             | Number of decimal places (usually 18 or 24) |

### Query Metadata

```bash
near view yourtoken.testnet ft_metadata
```

### Icon Best Practices

- Use an SVG data URL for crisp rendering at all sizes.
- Keep the data URL under 10 KB to minimize storage costs.
- Format: `data:image/svg+xml,%3Csvg ...%3E...%3C/svg%3E`

### Setting Metadata at Initialization

Metadata is set once during `new()`. To change it, you would need to
redeploy the contract (or add a migration function, which is not recommended
for production tokens because it undermines trust).

---

## 12. Integrating with DEXes (Ref Finance)

[Ref Finance](https://www.ref.finance) is the leading DEX on NEAR. To list
your token:

### Step 1: Register Your Token on Ref Finance

Call `register_tokens` on the Ref Finance contract:

```bash
near call v2.ref-finance.near register_tokens \
  '{"token_ids": ["yourtoken.near"]}' \
  --accountId yourtoken.near \
  --depositYocto 1
```

### Step 2: Create a Liquidity Pool

```bash
near call v2.ref-finance.near add_simple_pool \
  '{"tokens": ["yourtoken.near", "wrap.near"], "fee": 30}' \
  --accountId yourtoken.near \
  --deposit 0.1
```

The `fee` is in basis points (30 = 0.30%).

### Step 3: Add Liquidity

First, deposit tokens into Ref Finance via `ft_transfer_call`:

```bash
# Deposit your token
near call yourtoken.near ft_transfer_call \
  '{
    "receiver_id": "v2.ref-finance.near",
    "amount": "100000000000000000000000",
    "msg": ""
  }' \
  --accountId yourtoken.near \
  --depositYocto 1 \
  --gas 100000000000000

# Deposit wNEAR
near call wrap.near ft_transfer_call \
  '{
    "receiver_id": "v2.ref-finance.near",
    "amount": "50000000000000000000000000",
    "msg": ""
  }' \
  --accountId yourtoken.near \
  --depositYocto 1 \
  --gas 100000000000000
```

Then add liquidity to the pool:

```bash
near call v2.ref-finance.near add_liquidity \
  '{
    "pool_id": <POOL_ID>,
    "amounts": ["100000000000000000000000", "50000000000000000000000000"]
  }' \
  --accountId yourtoken.near \
  --depositYocto 1 \
  --gas 100000000000000
```

### Step 4: Verify the Pool

```bash
near view v2.ref-finance.near get_pool '{"pool_id": <POOL_ID>}'
```

### Additional DEX Considerations

- **Initial price**: The ratio of tokens you deposit sets the initial price.
  If you deposit 100,000 MYT and 50 wNEAR, the initial price is 0.0005 NEAR
  per MYT.
- **Impermanent loss**: Providing liquidity means you are exposed to
  impermanent loss if the price moves significantly.
- **Multi-hop routes**: Ref Finance supports multi-hop swaps. Your token only
  needs a single pool (typically paired with wNEAR or USDC/USDT) for it to be
  tradeable against all other tokens on the DEX.

---

## 13. Token Distribution Plan

A well-designed token distribution plan builds trust and aligns incentives.

### Common Allocation Categories

| Category           | Typical Range | Vesting               |
|--------------------|---------------|-----------------------|
| Public sale        | 10-30%        | Immediate or short    |
| Team               | 10-20%        | 12-48 month cliff+vest|
| Advisors           | 2-5%          | 6-24 month cliff+vest |
| Ecosystem/grants   | 20-40%        | Milestone-based       |
| Treasury           | 10-20%        | DAO-governed          |
| Liquidity mining   | 5-15%         | Emission schedule     |

### Implementing Vesting on NEAR

NEAR has a built-in lockup contract. For custom vesting schedules you can:

1. **Use a lockup contract**: Deploy NEAR's standard lockup contract with a
   custom vesting schedule.
2. **Build a custom vesting contract**: Hold tokens in a contract that releases
   them according to a schedule, callable by the beneficiary.
3. **Use Sputnik DAO**: Configure a DAO that governs treasury releases.

### Example Vesting Timeline

```
Month 0-12:   Team tokens locked (cliff)
Month 12:     25% of team tokens released
Month 13-48:  Remaining 75% released linearly
```

### Airdrop Considerations

- Use Merkle trees for gas-efficient airdrops to large recipient sets.
- Require recipients to register storage before claiming.
- Set a claim deadline to reclaim unclaimed tokens.

---

## 14. Security Considerations

### Smart Contract Security

1. **Audit your contract** before mainnet deployment. Reputable auditors in the
   NEAR ecosystem include Ottersec, Halborn, and BlockSec.

2. **Use near-contract-standards** rather than reimplementing the token
   standard. The library is audited and battle-tested.

3. **Overflow protection**: Rust's default integer arithmetic panics on
   overflow in debug mode but wraps in release mode. The NEAR SDK's `U128`
   type and the `near-contract-standards` library handle this correctly, but
   be careful with any custom arithmetic.

4. **Reentrancy**: NEAR's asynchronous execution model makes traditional
   reentrancy attacks impossible within a single receipt. However,
   cross-contract callbacks can be exploited if you update state after a
   promise. Always follow the checks-effects-interactions pattern.

5. **Access control**: The `ft_mint` function must be owner-only. Verify with
   `env::predecessor_account_id()`.

6. **Storage exhaustion**: If storage deposits are not properly enforced, an
   attacker could register many accounts and exhaust the contract's storage.
   The `near-contract-standards` `FungibleToken` handles this correctly.

### Key Management

- Use a hardware wallet or a multisig for the owner account on mainnet.
- Consider using a DAO (Sputnik DAO or AstroDAO) as the owner for
  decentralized governance over minting.
- Rotate access keys periodically if using a single-signer account.

### Operational Security

- Monitor your contract with NEAR Explorer or Pikespeak for unexpected
  transactions.
- Set up alerts for large transfers or minting events.
- Have an incident response plan ready before launch.

---

## 15. Mainnet Deployment Checklist

Use this checklist before deploying to mainnet.

### Code Quality

- [ ] All tests pass (`cargo test`)
- [ ] Contract builds without warnings
- [ ] WASM binary is optimized with `wasm-opt`
- [ ] Code has been reviewed by at least two developers
- [ ] An independent security audit has been completed

### Configuration

- [ ] `owner_id` is set to the correct mainnet account
- [ ] Token `name`, `symbol`, and `decimals` are final and correct
- [ ] Token `icon` is properly encoded and renders correctly
- [ ] `reference` URL (if used) is live and the hash matches
- [ ] Initial supply amount is correct (including decimal places)

### Accounts and Keys

- [ ] Deployer account has sufficient NEAR for deployment and storage
- [ ] Owner account uses a multisig or DAO for minting authority
- [ ] Full-access keys are removed from the contract account after deployment
  (optional but recommended for immutability)

### Testing

- [ ] End-to-end flow tested on testnet: deploy, init, mint, transfer,
  transfer_call
- [ ] Storage registration tested with multiple accounts
- [ ] Integration with Ref Finance tested on testnet
- [ ] Edge cases tested: zero transfer, self-transfer, transfer to
  unregistered account

### Post-Deployment

- [ ] Verify contract state on NEAR Explorer
- [ ] Confirm metadata displays correctly in wallets (MyNEARWallet, Meteor)
- [ ] Register the token on Ref Finance
- [ ] Create initial liquidity pool
- [ ] Announce the token contract address through official channels
- [ ] Submit token info to NEAR token list repositories

### Monitoring

- [ ] Set up transaction monitoring on Pikespeak or custom indexer
- [ ] Configure alerts for minting events
- [ ] Monitor liquidity pool health on Ref Finance
- [ ] Track holder count and transfer volume

---

## Appendix: Useful Links

- [NEP-141 Standard](https://nomicon.io/Standards/Tokens/FungibleToken/Core)
- [NEP-145 Storage Management](https://nomicon.io/Standards/StorageManagement)
- [NEP-148 Metadata](https://nomicon.io/Standards/Tokens/FungibleToken/Metadata)
- [NEAR SDK for Rust](https://docs.rs/near-sdk/latest/near_sdk/)
- [near-contract-standards](https://docs.rs/near-contract-standards/latest/near_contract_standards/)
- [Ref Finance Docs](https://guide.ref.finance/)
- [NEAR CLI Documentation](https://docs.near.org/tools/near-cli)
- [NEAR Explorer (Testnet)](https://testnet.nearblocks.io/)
- [NEAR Explorer (Mainnet)](https://nearblocks.io/)
