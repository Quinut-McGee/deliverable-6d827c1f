# Documentation — Token Launch Guide on NEAR Protocol

## Deliverable Summary

Complete NEP-141 fungible token deployment guide with smart contract, deployment scripts, and comprehensive tutorial.

### Files Included

1. **token-launch-guide.md** — Complete guide covering NEP-141 standard, contract development, deployment, storage registration, minting, transfers, metadata, DEX integration, and mainnet checklist
2. **contract/src/lib.rs** — Full NEP-141 fungible token contract with NEP-145 storage management and NEP-148 metadata
3. **contract/Cargo.toml** — Rust manifest with near-sdk v5.x
4. **scripts/deploy.ts** — TypeScript deployment and initialization script
5. **scripts/transfer.ts** — TypeScript token transfer example with storage registration
6. **scripts/package.json** — Node.js dependencies
7. **README.md** — Overview with quickstart

### Key Features
- Complete NEP-141/145/148 compliant contract using near-sdk v5.x
- Owner-only minting with overflow protection
- Auto-registration on mint
- Full deployment automation
- Ref Finance DEX integration guide
- Mainnet deployment checklist


---

## File: token-launch-guide.md

```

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

```


---

## File: contract/src/lib.rs

```

use near_contract_standards::fungible_token::metadata::{
    FungibleTokenMetadata, FungibleTokenMetadataProvider, FT_METADATA_SPEC,
};
use near_contract_standards::fungible_token::{FungibleToken, FungibleTokenCore};
use near_contract_standards::storage_management::{
    StorageBalance, StorageBalanceBounds, StorageManagement,
};
use near_sdk::json_types::U128;
use near_sdk::{
    env, log, near, require, AccountId, BorshStorageKey, NearToken, PanicOnDefault, PromiseOrValue,
};

#[derive(BorshStorageKey)]
#[near]
enum StorageKey {
    FungibleToken,
    Metadata,
}

#[near(contract_state)]
#[derive(PanicOnDefault)]
pub struct Contract {
    token: FungibleToken,
    metadata: FungibleTokenMetadata,
    owner_id: AccountId,
}

#[near]
impl Contract {
    /// Initializes the contract with the given metadata and owner account.
    ///
    /// # Arguments
    ///
    /// * `owner_id` - The account that will have minting privileges.
    /// * `name` - Human-readable token name (e.g., "My Token").
    /// * `symbol` - Token ticker symbol (e.g., "MYT").
    /// * `decimals` - Number of decimal places (typically 18 or 24).
    /// * `icon` - Optional data URL for the token icon (SVG recommended).
    /// * `reference` - Optional URL to a JSON file with extended metadata.
    /// * `reference_hash` - Optional base64-encoded SHA-256 hash of the reference file.
    #[init]
    pub fn new(
        owner_id: AccountId,
        name: String,
        symbol: String,
        decimals: u8,
        icon: Option<String>,
        reference: Option<String>,
        reference_hash: Option<near_sdk::json_types::Base64VecU8>,
    ) -> Self {
        require!(!env::state_exists(), "Already initialized");

        let metadata = FungibleTokenMetadata {
            spec: FT_METADATA_SPEC.to_string(),
            name,
            symbol,
            icon,
            reference,
            reference_hash,
            decimals,
        };
        metadata.assert_valid();

        let mut this = Self {
            token: FungibleToken::new(StorageKey::FungibleToken),
            metadata,
            owner_id: owner_id.clone(),
        };

        // Register the owner account for storage so they can receive minted tokens.
        this.token.internal_register_account(&owner_id);

        this
    }

    // -------------------------------------------------------------------------
    // Minting
    // -------------------------------------------------------------------------

    /// Mints `amount` tokens and deposits them into `receiver_id`.
    ///
    /// Only callable by the owner account set at initialization.
    /// If the receiver is not yet registered for storage, this function
    /// will register them automatically.
    ///
    /// # Panics
    ///
    /// Panics if the caller is not the owner.
    pub fn ft_mint(&mut self, receiver_id: AccountId, amount: U128) {
        require!(
            env::predecessor_account_id() == self.owner_id,
            "Only the owner can mint tokens"
        );
        require!(amount.0 > 0, "Mint amount must be greater than zero");

        // Auto-register the receiver if they are not yet registered.
        if !self.token.accounts.contains_key(&receiver_id) {
            self.token.internal_register_account(&receiver_id);
        }

        self.token.internal_deposit(&receiver_id, amount.into());

        log!(
            "EVENT_JSON:{{\"standard\":\"nep141\",\"version\":\"1.0.0\",\"event\":\"ft_mint\",\"data\":[{{\"owner_id\":\"{}\",\"amount\":\"{}\"}}]}}",
            receiver_id,
            amount.0
        );
    }

    // -------------------------------------------------------------------------
    // View helpers
    // -------------------------------------------------------------------------

    /// Returns the owner account ID.
    pub fn get_owner(&self) -> AccountId {
        self.owner_id.clone()
    }
}

// -----------------------------------------------------------------------------
// NEP-141: Fungible Token Core
// -----------------------------------------------------------------------------

#[near]
impl FungibleTokenCore for Contract {
    #[payable]
    fn ft_transfer(&mut self, receiver_id: AccountId, amount: U128, memo: Option<String>) {
        self.token.ft_transfer(receiver_id, amount, memo);
    }

    #[payable]
    fn ft_transfer_call(
        &mut self,
        receiver_id: AccountId,
        amount: U128,
        memo: Option<String>,
        msg: String,
    ) -> PromiseOrValue<U128> {
        self.token.ft_transfer_call(receiver_id, amount, memo, msg)
    }

    fn ft_total_supply(&self) -> U128 {
        self.token.ft_total_supply()
    }

    fn ft_balance_of(&self, account_id: AccountId) -> U128 {
        self.token.ft_balance_of(account_id)
    }
}

// -----------------------------------------------------------------------------
// NEP-145: Storage Management
// -----------------------------------------------------------------------------

#[near]
impl StorageManagement for Contract {
    #[payable]
    fn storage_deposit(
        &mut self,
        account_id: Option<AccountId>,
        registration_only: Option<bool>,
    ) -> StorageBalance {
        self.token.storage_deposit(account_id, registration_only)
    }

    #[payable]
    fn storage_withdraw(&mut self, amount: Option<NearToken>) -> StorageBalance {
        self.token.storage_withdraw(amount)
    }

    #[payable]
    fn storage_unregister(&mut self, force: Option<bool>) -> bool {
        #[allow(unused_variables)]
        if let Some((account_id, balance)) = self.token.internal_storage_unregister(force) {
            log!(
                "EVENT_JSON:{{\"standard\":\"nep141\",\"version\":\"1.0.0\",\"event\":\"ft_burn\",\"data\":[{{\"owner_id\":\"{}\",\"amount\":\"{}\"}}]}}",
                account_id,
                balance
            );
            true
        } else {
            false
        }
    }

    fn storage_balance_bounds(&self) -> StorageBalanceBounds {
        self.token.storage_balance_bounds()
    }

    fn storage_balance_of(&self, account_id: AccountId) -> Option<StorageBalance> {
        self.token.storage_balance_of(account_id)
    }
}

// -----------------------------------------------------------------------------
// NEP-148: Fungible Token Metadata
// -----------------------------------------------------------------------------

#[near]
impl FungibleTokenMetadataProvider for Contract {
    fn ft_metadata(&self) -> FungibleTokenMetadata {
        self.metadata.clone()
    }
}

// -----------------------------------------------------------------------------
// ft_resolve_transfer callback (required for ft_transfer_call)
// -----------------------------------------------------------------------------

// The FungibleToken helper expects us to expose ft_resolve_transfer.
#[near]
impl Contract {
    #[private]
    pub fn ft_resolve_transfer(
        &mut self,
        sender_id: AccountId,
        receiver_id: AccountId,
        amount: U128,
    ) -> U128 {
        let (used_amount, burned_amount) =
            self.token
                .internal_ft_resolve_transfer(&sender_id, receiver_id, amount);

        if burned_amount > 0 {
            log!(
                "EVENT_JSON:{{\"standard\":\"nep141\",\"version\":\"1.0.0\",\"event\":\"ft_burn\",\"data\":[{{\"owner_id\":\"{}\",\"amount\":\"{}\"}}]}}",
                sender_id,
                burned_amount
            );
        }

        used_amount.into()
    }
}

// -----------------------------------------------------------------------------
// Unit Tests
// -----------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;
    use near_sdk::test_utils::{accounts, VMContextBuilder};
    use near_sdk::testing_env;

    fn get_context(predecessor: AccountId) -> VMContextBuilder {
        let mut builder = VMContextBuilder::new();
        builder.predecessor_account_id(predecessor);
        builder
    }

    fn create_contract() -> Contract {
        let owner: AccountId = accounts(0);
        Contract::new(
            owner,
            "Test Token".to_string(),
            "TST".to_string(),
            18,
            None,
            None,
            None,
        )
    }

    #[test]
    fn test_new() {
        let context = get_context(accounts(0));
        testing_env!(context.build());

        let contract = create_contract();
        assert_eq!(contract.ft_total_supply().0, 0);
        assert_eq!(contract.ft_metadata().name, "Test Token");
        assert_eq!(contract.ft_metadata().symbol, "TST");
        assert_eq!(contract.ft_metadata().decimals, 18);
        assert_eq!(contract.get_owner(), accounts(0));
    }

    #[test]
    fn test_mint() {
        let context = get_context(accounts(0));
        testing_env!(context.build());

        let mut contract = create_contract();

        contract.ft_mint(accounts(0), U128(1_000_000));
        assert_eq!(contract.ft_total_supply().0, 1_000_000);
        assert_eq!(contract.ft_balance_of(accounts(0)).0, 1_000_000);
    }

    #[test]
    fn test_mint_to_other_account() {
        let context = get_context(accounts(0));
        testing_env!(context.build());

        let mut contract = create_contract();

        // Mint to accounts(1) -- should auto-register them.
        contract.ft_mint(accounts(1), U128(500_000));
        assert_eq!(contract.ft_balance_of(accounts(1)).0, 500_000);
        assert_eq!(contract.ft_total_supply().0, 500_000);
    }

    #[test]
    #[should_panic(expected = "Only the owner can mint tokens")]
    fn test_mint_not_owner() {
        let mut context = get_context(accounts(0));
        testing_env!(context.build());

        let mut contract = create_contract();

        // Switch caller to a non-owner account.
        context = get_context(accounts(1));
        testing_env!(context.build());

        contract.ft_mint(accounts(1), U128(1_000));
    }

    #[test]
    #[should_panic(expected = "Mint amount must be greater than zero")]
    fn test_mint_zero_amount() {
        let context = get_context(accounts(0));
        testing_env!(context.build());

        let mut contract = create_contract();
        contract.ft_mint(accounts(0), U128(0));
    }

    #[test]
    fn test_transfer() {
        let mut context = get_context(accounts(0));
        testing_env!(context.build());

        let mut contract = create_contract();
        contract.ft_mint(accounts(0), U128(1_000_000));

        // Register accounts(1) for storage.
        contract.ft_mint(accounts(1), U128(0).into());

        // Transfer requires exactly 1 yoctoNEAR attached deposit.
        context = get_context(accounts(0));
        testing_env!(context
            .attached_deposit(NearToken::from_yoctonear(1))
            .build());

        contract.ft_transfer(accounts(1), U128(100_000), None);
        assert_eq!(contract.ft_balance_of(accounts(0)).0, 900_000);
        assert_eq!(contract.ft_balance_of(accounts(1)).0, 100_000);
    }

    #[test]
    fn test_metadata() {
        let context = get_context(accounts(0));
        testing_env!(context.build());

        let contract = create_contract();
        let metadata = contract.ft_metadata();

        assert_eq!(metadata.spec, FT_METADATA_SPEC);
        assert_eq!(metadata.name, "Test Token");
        assert_eq!(metadata.symbol, "TST");
        assert_eq!(metadata.decimals, 18);
        assert!(metadata.icon.is_none());
        assert!(metadata.reference.is_none());
        assert!(metadata.reference_hash.is_none());
    }
}

```


---

## File: contract/Cargo.toml

```

[package]
name = "token-contract"
version = "1.0.0"
edition = "2021"
authors = ["Token Launcher"]
description = "NEP-141 Fungible Token contract for NEAR Protocol"

[lib]
crate-type = ["cdylib", "rlib"]

[dependencies]
near-sdk = "5.6.0"
near-contract-standards = "5.6.0"

[profile.release]
codegen-units = 1
opt-level = "z"
lto = true
debug = false
panic = "abort"
overflow-checks = true

```


---

## File: scripts/deploy.ts

```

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

```


---

## File: scripts/transfer.ts

```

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

```


---

## File: README.md

```

# Token Launch Guide on NEAR Protocol

A complete, production-quality guide to creating, deploying, and managing a
fungible token (NEP-141) on the NEAR blockchain.

## What This Guide Covers

- Writing a NEP-141 fungible token contract in Rust using `near-sdk` v5.x
- Implementing NEP-145 (storage management) and NEP-148 (token metadata)
- Building and deploying the contract to NEAR testnet and mainnet
- Minting, transferring, and querying token balances
- Integrating with Ref Finance (NEAR's leading DEX)
- Token distribution planning and vesting strategies
- Security best practices and a mainnet deployment checklist

## Quick Start

### 1. Install Prerequisites

```bash
# Rust and WASM target
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
rustup target add wasm32-unknown-unknown

# NEAR CLI
npm install -g near-cli

# Node.js (if not installed)
nvm install 20
```

### 2. Build the Contract

```bash
cd contract/
cargo build --target wasm32-unknown-unknown --release
```

### 3. Deploy and Initialize

```bash
export NEAR_ACCOUNT_ID=yourtoken.testnet
cd scripts/
npm install
npx ts-node deploy.ts
```

### 4. Transfer Tokens

```bash
export NEAR_ACCOUNT_ID=yourtoken.testnet
export RECEIVER_ID=alice.testnet
npx ts-node transfer.ts
```

## File Structure

```
.
├── README.md                  # This file
├── token-launch-guide.md      # Comprehensive step-by-step guide
├── contract/
│   ├── Cargo.toml             # Rust manifest with NEAR SDK dependencies
│   └── src/
│       └── lib.rs             # Complete NEP-141 FT contract
└── scripts/
    ├── package.json           # Node.js dependencies
    ├── deploy.ts              # Build, deploy, init, and mint script
    └── transfer.ts            # Storage registration and transfer script
```

## Contract Features

| Standard | Description                  | Methods                                            |
|----------|------------------------------|----------------------------------------------------|
| NEP-141  | Fungible Token Core          | `ft_transfer`, `ft_transfer_call`, `ft_balance_of`, `ft_total_supply` |
| NEP-145  | Storage Management           | `storage_deposit`, `storage_withdraw`, `storage_balance_of`           |
| NEP-148  | Token Metadata               | `ft_metadata`                                      |
| Custom   | Owner-only minting           | `ft_mint`                                          |

## Key Configuration

| Environment Variable | Description                     | Default         |
|----------------------|---------------------------------|-----------------|
| `NEAR_ACCOUNT_ID`   | Deployer / owner account        | *(required)*    |
| `TOKEN_NAME`        | Human-readable token name       | "My Token"      |
| `TOKEN_SYMBOL`      | Token ticker symbol             | "MYT"           |
| `TOKEN_DECIMALS`    | Decimal places                  | 18              |
| `INITIAL_SUPPLY`    | Tokens to mint (whole units)    | 1000000000      |
| `RECEIVER_ID`       | Transfer recipient              | *(required)*    |
| `TRANSFER_AMOUNT`   | Tokens to transfer (whole units)| 1000            |

## NEAR Documentation

- [NEP-141: Fungible Token Standard](https://nomicon.io/Standards/Tokens/FungibleToken/Core)
- [NEP-145: Storage Management](https://nomicon.io/Standards/StorageManagement)
- [NEP-148: Fungible Token Metadata](https://nomicon.io/Standards/Tokens/FungibleToken/Metadata)
- [NEAR SDK for Rust](https://docs.rs/near-sdk/latest/near_sdk/)
- [near-contract-standards](https://docs.rs/near-contract-standards/latest/near_contract_standards/)
- [NEAR CLI Documentation](https://docs.near.org/tools/near-cli)
- [Ref Finance](https://www.ref.finance)

## License

This guide and accompanying code are provided as-is for educational purposes.
Audit all smart contract code before deploying to mainnet with real value.

```

