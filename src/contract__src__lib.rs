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
