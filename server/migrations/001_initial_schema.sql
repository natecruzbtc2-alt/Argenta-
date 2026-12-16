BEGIN;

CREATE TABLE schema_migrations (
    version TEXT PRIMARY KEY,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Customer and staff identities. Passwords are stored as hashes only.
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT NOT NULL,
    password_hash TEXT,
    preferred_name TEXT NOT NULL DEFAULT '',
    email_verified_at TIMESTAMPTZ,
    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'suspended', 'closed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX users_email_lower_unique ON users (LOWER(email));

-- Administrator access is a separate server-controlled allowlist.
CREATE TABLE admin_users (
    user_id UUID PRIMARY KEY REFERENCES users(id),
    enabled BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Opaque session tokens are hashed before they are stored.
CREATE TABLE user_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen_at TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ
);

CREATE INDEX user_sessions_user_idx ON user_sessions(user_id);
CREATE INDEX user_sessions_expiry_idx ON user_sessions(expires_at);

CREATE TABLE email_verification_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE password_reset_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE customer_profiles (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    legal_name TEXT,
    country_code CHAR(2),
    onboarding_status TEXT NOT NULL DEFAULT 'not_started'
        CHECK (onboarding_status IN (
            'not_started', 'submitted', 'in_review', 'approved', 'rejected'
        )),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE onboarding_applications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id),
    legal_name TEXT NOT NULL,
    country_code CHAR(2) NOT NULL,
    customer_type TEXT NOT NULL
        CHECK (customer_type IN ('individual', 'business')),
    status TEXT NOT NULL DEFAULT 'submitted'
        CHECK (status IN ('submitted', 'in_review', 'approved', 'rejected')),
    reviewed_by UUID REFERENCES users(id),
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX onboarding_user_idx ON onboarding_applications(user_id);
CREATE INDEX onboarding_status_idx ON onboarding_applications(status);

-- These are internal records. They do not represent deposits held by a bank.
CREATE TABLE bank_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_user_id UUID NOT NULL REFERENCES users(id),
    account_reference TEXT NOT NULL UNIQUE,
    account_type TEXT NOT NULL DEFAULT 'demo_balance'
        CHECK (account_type = 'demo_balance'),
    currency CHAR(3) NOT NULL
        CHECK (currency IN ('EUR', 'GBP', 'USD')),
    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'suspended', 'closed')),
    balance_minor BIGINT NOT NULL DEFAULT 0 CHECK (balance_minor >= 0),
    ledger_mode TEXT NOT NULL DEFAULT 'simulated'
        CHECK (ledger_mode = 'simulated'),
    is_real_funds BOOLEAN NOT NULL DEFAULT FALSE
        CHECK (is_real_funds = FALSE),
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX bank_accounts_owner_idx ON bank_accounts(owner_user_id);

-- Every journal must be balanced by the API before it is committed.
-- A null account_id represents the corresponding internal test-ledger side.
CREATE TABLE ledger_journals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    journal_type TEXT NOT NULL
        CHECK (journal_type IN (
            'manual_credit', 'internal_transfer', 'adjustment', 'reversal'
        )),
    currency CHAR(3) NOT NULL
        CHECK (currency IN ('EUR', 'GBP', 'USD')),
    description TEXT NOT NULL DEFAULT '',
    idempotency_key TEXT NOT NULL UNIQUE,
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    is_real_funds BOOLEAN NOT NULL DEFAULT FALSE
        CHECK (is_real_funds = FALSE)
);

CREATE TABLE ledger_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    journal_id UUID NOT NULL REFERENCES ledger_journals(id),
    account_id UUID REFERENCES bank_accounts(id),
    system_account TEXT,
    side TEXT NOT NULL CHECK (side IN ('debit', 'credit')),
    amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (
        (account_id IS NOT NULL AND system_account IS NULL)
        OR
        (account_id IS NULL AND system_account IS NOT NULL)
    )
);

CREATE INDEX ledger_entries_journal_idx ON ledger_entries(journal_id);
CREATE INDEX ledger_entries_account_idx ON ledger_entries(account_id);

-- Compatibility view for the existing admin test-ledger screen.
CREATE VIEW account_ledger AS
SELECT
    e.id,
    e.account_id,
    a.owner_user_id AS owner_uid,
    j.journal_type AS type,
    e.side AS direction,
    e.amount_minor,
    j.currency,
    j.description,
    j.created_by,
    j.created_at,
    j.is_real_funds
FROM ledger_entries e
JOIN ledger_journals j ON j.id = e.journal_id
JOIN bank_accounts a ON a.id = e.account_id;

CREATE TABLE payment_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_user_id UUID NOT NULL REFERENCES users(id),
    beneficiary_name TEXT,
    amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
    currency CHAR(3) NOT NULL CHECK (currency IN ('EUR', 'GBP', 'USD')),
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'review', 'approved', 'rejected', 'cancelled')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX payment_requests_owner_idx ON payment_requests(owner_user_id);
CREATE INDEX payment_requests_created_idx ON payment_requests(created_at DESC);

CREATE TABLE withdrawal_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_user_id UUID NOT NULL REFERENCES users(id),
    amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
    currency CHAR(3) NOT NULL CHECK (currency IN ('EUR', 'GBP', 'USD')),
    destination_label TEXT NOT NULL
        CHECK (char_length(destination_label) BETWEEN 1 AND 100),
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'review', 'approved', 'rejected')),
    email_status TEXT NOT NULL DEFAULT 'not_sent'
        CHECK (email_status IN ('not_sent', 'sent', 'failed')),
    reviewed_by UUID REFERENCES users(id),
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX withdrawal_requests_owner_idx ON withdrawal_requests(owner_user_id);
CREATE INDEX withdrawal_requests_status_idx ON withdrawal_requests(status);
CREATE INDEX withdrawal_requests_created_idx ON withdrawal_requests(created_at DESC);

-- Public receiving-address configuration only; no private keys or signing.
CREATE TABLE crypto_wallet_destinations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    asset TEXT NOT NULL CHECK (asset IN ('BTC', 'ETH', 'USDT')),
    network TEXT NOT NULL,
    network_code TEXT NOT NULL,
    standard TEXT NOT NULL,
    address TEXT NOT NULL,
    label TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending_approval'
        CHECK (status IN ('pending_approval', 'active', 'rejected', 'superseded')),
    created_by UUID NOT NULL REFERENCES users(id),
    approved_by UUID REFERENCES users(id),
    approved_at TIMESTAMPTZ,
    activated_at TIMESTAMPTZ,
    rotation_hours INTEGER NOT NULL DEFAULT 3 CHECK (rotation_hours = 3),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (
        status <> 'active'
        OR (
            approved_by IS NOT NULL
            AND approved_by <> created_by
            AND approved_at IS NOT NULL
            AND activated_at IS NOT NULL
        )
    )
);

CREATE INDEX crypto_destinations_network_idx
    ON crypto_wallet_destinations(network_code);

CREATE UNIQUE INDEX crypto_one_active_destination_per_network
    ON crypto_wallet_destinations(network_code)
    WHERE status = 'active';

CREATE TABLE issued_cards (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_user_id UUID NOT NULL REFERENCES users(id),
    issuer_reference TEXT UNIQUE,
    status TEXT NOT NULL DEFAULT 'not_issued'
        CHECK (status IN ('not_issued', 'pending', 'active', 'suspended', 'closed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE admin_audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_user_id UUID REFERENCES users(id),
    action TEXT NOT NULL,
    details JSONB NOT NULL DEFAULT '{}'::JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX admin_audit_created_idx ON admin_audit_log(created_at DESC);
CREATE INDEX admin_audit_actor_idx ON admin_audit_log(actor_user_id);


-- Keep demo account balances synchronized with immutable ledger entries.
CREATE FUNCTION apply_demo_ledger_entry()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    account_currency CHAR(3);
BEGIN
    IF NEW.account_id IS NOT NULL THEN
        SELECT currency INTO account_currency
        FROM bank_accounts
        WHERE id = NEW.account_id
        FOR UPDATE;

        IF NOT FOUND OR account_currency <> (
            SELECT currency FROM ledger_journals WHERE id = NEW.journal_id
        ) THEN
            RAISE EXCEPTION 'Ledger account and journal currency mismatch';
        END IF;

        IF NEW.side = 'credit' THEN
            UPDATE bank_accounts
            SET balance_minor = balance_minor + NEW.amount_minor,
                updated_at = NOW()
            WHERE id = NEW.account_id;
        ELSE
            UPDATE bank_accounts
            SET balance_minor = balance_minor - NEW.amount_minor,
                updated_at = NOW()
            WHERE id = NEW.account_id
              AND balance_minor >= NEW.amount_minor;

            IF NOT FOUND THEN
                RAISE EXCEPTION 'Insufficient simulated account balance';
            END IF;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER ledger_entry_apply_balance
AFTER INSERT ON ledger_entries
FOR EACH ROW
EXECUTE FUNCTION apply_demo_ledger_entry();

-- At transaction commit, every journal must contain at least two entries
-- and have equal total debits and credits.
CREATE FUNCTION enforce_balanced_ledger_journal()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    target_journal UUID;
    entry_count BIGINT;
    debit_total NUMERIC;
    credit_total NUMERIC;
BEGIN
    IF TG_TABLE_NAME = 'ledger_journals' THEN
        target_journal := NEW.id;
    ELSE
        target_journal := NEW.journal_id;
    END IF;

    SELECT
        COUNT(*),
        COALESCE(SUM(amount_minor) FILTER (WHERE side = 'debit'), 0),
        COALESCE(SUM(amount_minor) FILTER (WHERE side = 'credit'), 0)
    INTO entry_count, debit_total, credit_total
    FROM ledger_entries
    WHERE journal_id = target_journal;

    IF entry_count < 2 OR debit_total <> credit_total THEN
        RAISE EXCEPTION 'Ledger journal % is incomplete or unbalanced',
            target_journal;
    END IF;

    RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER ledger_journal_must_balance
AFTER INSERT ON ledger_journals
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION enforce_balanced_ledger_journal();

CREATE CONSTRAINT TRIGGER ledger_entries_must_balance
AFTER INSERT ON ledger_entries
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION enforce_balanced_ledger_journal();

-- Ledger history and administrative audit records are append-only.
CREATE FUNCTION reject_ledger_history_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'Ledger history is append-only';
END;
$$;

CREATE TRIGGER ledger_entries_immutable
BEFORE UPDATE OR DELETE ON ledger_entries
FOR EACH ROW
EXECUTE FUNCTION reject_ledger_history_changes();

CREATE TRIGGER ledger_journals_immutable
BEFORE UPDATE OR DELETE ON ledger_journals
FOR EACH ROW
EXECUTE FUNCTION reject_ledger_history_changes();

CREATE TRIGGER admin_audit_immutable
BEFORE UPDATE OR DELETE ON admin_audit_log
FOR EACH ROW
EXECUTE FUNCTION reject_ledger_history_changes();

INSERT INTO schema_migrations (version)
VALUES ('001_initial_schema');

COMMIT;
