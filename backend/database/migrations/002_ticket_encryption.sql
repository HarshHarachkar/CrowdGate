BEGIN;

ALTER TABLE tickets
ADD COLUMN token_ciphertext TEXT,
ADD COLUMN token_iv VARCHAR(24),
ADD COLUMN token_auth_tag VARCHAR(32);

ALTER TABLE tickets
ADD CONSTRAINT chk_ticket_encryption
CHECK (
    (
        token_ciphertext IS NULL
        AND token_iv IS NULL
        AND token_auth_tag IS NULL
    )
    OR
    (
        token_ciphertext IS NOT NULL
        AND token_iv IS NOT NULL
        AND token_auth_tag IS NOT NULL
    )
);

COMMIT;