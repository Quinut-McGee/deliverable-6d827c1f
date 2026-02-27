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
