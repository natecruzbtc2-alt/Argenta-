BEGIN;

CREATE TABLE support_tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id),
    subject TEXT NOT NULL CHECK (char_length(subject) BETWEEN 3 AND 120),
    category TEXT NOT NULL CHECK (category IN ('account', 'payments', 'cards', 'crypto', 'security', 'other')),
    status TEXT NOT NULL DEFAULT 'open'
        CHECK (status IN ('open', 'in_progress', 'waiting_customer', 'resolved', 'closed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_message_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    closed_at TIMESTAMPTZ
);

-- Enforce customer message ownership in PostgreSQL as well as in the API.
ALTER TABLE support_tickets
    ADD CONSTRAINT support_tickets_id_user_unique UNIQUE (id, user_id);

CREATE INDEX support_tickets_user_updated_idx
    ON support_tickets(user_id, updated_at DESC);
CREATE INDEX support_tickets_status_updated_idx
    ON support_tickets(status, updated_at ASC);

CREATE TABLE support_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
    sender_type TEXT NOT NULL CHECK (sender_type IN ('customer', 'admin')),
    sender_user_id UUID REFERENCES users(id),
    sender_admin_id UUID REFERENCES admin_users(user_id),
    body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 5000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT support_message_customer_owns_ticket_fk
      FOREIGN KEY (ticket_id, sender_user_id)
      REFERENCES support_tickets(id, user_id),
    CHECK (
      (sender_type = 'customer' AND sender_user_id IS NOT NULL AND sender_admin_id IS NULL)
      OR
      (sender_type = 'admin' AND sender_admin_id IS NOT NULL AND sender_user_id IS NULL)
    )
);

CREATE INDEX support_messages_ticket_created_idx
    ON support_messages(ticket_id, created_at ASC);

-- The API role can manage ticket workflow data but cannot delete tickets/messages.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'intenegra_staging_app') THEN
        GRANT SELECT, INSERT, UPDATE ON support_tickets TO intenegra_staging_app;
        GRANT SELECT, INSERT ON support_messages TO intenegra_staging_app;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'intenegra_app') THEN
        GRANT SELECT, INSERT, UPDATE ON support_tickets TO intenegra_app;
        GRANT SELECT, INSERT ON support_messages TO intenegra_app;
    END IF;
END $$;

INSERT INTO schema_migrations (version) VALUES ('002_support_tickets');
COMMIT;
