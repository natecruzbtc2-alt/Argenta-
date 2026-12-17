BEGIN;

ALTER TABLE payment_requests
    ADD COLUMN reviewed_by UUID REFERENCES users(id),
    ADD COLUMN reviewed_at TIMESTAMPTZ,
    ADD COLUMN review_note TEXT
        CHECK (review_note IS NULL OR char_length(review_note) <= 500);

ALTER TABLE withdrawal_requests
    ADD COLUMN review_note TEXT
        CHECK (review_note IS NULL OR char_length(review_note) <= 500);

-- Requests are workflow records only. They never move money or mutate balances.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'intenegra_staging_app') THEN
        GRANT SELECT ON payment_requests TO intenegra_staging_app;
        GRANT INSERT (owner_user_id, beneficiary_name, amount_minor, currency)
            ON payment_requests TO intenegra_staging_app;
        GRANT UPDATE (status, review_note, reviewed_by, reviewed_at, updated_at)
            ON payment_requests TO intenegra_staging_app;
        GRANT SELECT ON withdrawal_requests TO intenegra_staging_app;
        GRANT INSERT (owner_user_id, amount_minor, currency, destination_label)
            ON withdrawal_requests TO intenegra_staging_app;
        GRANT UPDATE (status, review_note, reviewed_by, reviewed_at, updated_at)
            ON withdrawal_requests TO intenegra_staging_app;
        GRANT INSERT (actor_user_id, action, details)
            ON admin_audit_log TO intenegra_staging_app;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'intenegra_app') THEN
        GRANT SELECT ON payment_requests TO intenegra_app;
        GRANT INSERT (owner_user_id, beneficiary_name, amount_minor, currency)
            ON payment_requests TO intenegra_app;
        GRANT UPDATE (status, review_note, reviewed_by, reviewed_at, updated_at)
            ON payment_requests TO intenegra_app;
        GRANT SELECT ON withdrawal_requests TO intenegra_app;
        GRANT INSERT (owner_user_id, amount_minor, currency, destination_label)
            ON withdrawal_requests TO intenegra_app;
        GRANT UPDATE (status, review_note, reviewed_by, reviewed_at, updated_at)
            ON withdrawal_requests TO intenegra_app;
        GRANT INSERT (actor_user_id, action, details)
            ON admin_audit_log TO intenegra_app;
    END IF;
END $$;

CREATE INDEX payment_requests_status_created_idx
    ON payment_requests(status, created_at ASC);
CREATE INDEX withdrawal_requests_review_queue_idx
    ON withdrawal_requests(status, created_at ASC);

INSERT INTO schema_migrations (version) VALUES ('003_financial_requests');
COMMIT;
