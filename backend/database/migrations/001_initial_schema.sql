BEGIN;

CREATE TABLE users (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    full_name VARCHAR(100) NOT NULL,

    email VARCHAR(255) NOT NULL UNIQUE,

    password_hash TEXT NOT NULL,

    role VARCHAR(20) NOT NULL DEFAULT 'ATTENDEE',

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_user_role
    CHECK (role IN ('ATTENDEE', 'STAFF', 'ORGANIZER'))
);
CREATE TABLE events (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    organizer_id BIGINT NOT NULL
        REFERENCES users(id),

    title VARCHAR(150) NOT NULL,

    description TEXT,

    venue VARCHAR(255) NOT NULL,

    starts_at TIMESTAMPTZ NOT NULL,

    ends_at TIMESTAMPTZ NOT NULL,

    capacity INTEGER NOT NULL,

    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_event_capacity
        CHECK (capacity > 0),

    CONSTRAINT chk_event_dates
        CHECK (ends_at > starts_at),

    CONSTRAINT chk_event_status
        CHECK (status IN ('DRAFT', 'PUBLISHED', 'CANCELLED'))
);
CREATE TABLE ticket_categories (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    event_id BIGINT NOT NULL
        REFERENCES events(id),

    name VARCHAR(50) NOT NULL,

    quota INTEGER NOT NULL,

    CONSTRAINT chk_category_quota
        CHECK (quota > 0),

    CONSTRAINT uq_category_name
        UNIQUE (event_id, name),

    CONSTRAINT uq_category_event_id
        UNIQUE (event_id, id)
);
CREATE TABLE gates (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    event_id BIGINT NOT NULL
        REFERENCES events(id),

    name VARCHAR(50) NOT NULL,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    CONSTRAINT uq_gate_name
        UNIQUE (event_id, name),

    CONSTRAINT uq_gate_event_id
        UNIQUE (event_id, id)
);
CREATE TABLE tickets (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    event_id BIGINT NOT NULL
        REFERENCES events(id),

    attendee_id BIGINT NOT NULL
        REFERENCES users(id),

    category_id BIGINT NOT NULL,

    token_hash VARCHAR(64) NOT NULL UNIQUE,

    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',

    issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    used_at TIMESTAMPTZ,

    used_gate_id BIGINT,

    CONSTRAINT chk_ticket_status
        CHECK (status IN ('ACTIVE', 'USED', 'CANCELLED')),

    CONSTRAINT chk_ticket_usage
        CHECK (
            (status = 'USED' AND used_at IS NOT NULL
             AND used_gate_id IS NOT NULL)
            OR
            (status <> 'USED' AND used_at IS NULL
             AND used_gate_id IS NULL)
        ),

    CONSTRAINT fk_ticket_category
        FOREIGN KEY (event_id, category_id)
        REFERENCES ticket_categories(event_id, id),

    CONSTRAINT fk_ticket_used_gate
        FOREIGN KEY (event_id, used_gate_id)
        REFERENCES gates(event_id, id),

    CONSTRAINT uq_ticket_event_id
        UNIQUE (event_id, id)
);
CREATE TABLE staff_assignments (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    staff_id BIGINT NOT NULL
        REFERENCES users(id),

    event_id BIGINT NOT NULL
        REFERENCES events(id),

    gate_id BIGINT NOT NULL,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    CONSTRAINT fk_assignment_gate
        FOREIGN KEY (event_id, gate_id)
        REFERENCES gates(event_id, id),

    CONSTRAINT uq_staff_gate
        UNIQUE (staff_id, event_id, gate_id)
);
CREATE TABLE ticket_gate_permissions (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    event_id BIGINT NOT NULL
        REFERENCES events(id),

    category_id BIGINT NOT NULL,

    gate_id BIGINT NOT NULL,

    CONSTRAINT fk_permission_category
        FOREIGN KEY (event_id, category_id)
        REFERENCES ticket_categories(event_id, id),

    CONSTRAINT fk_permission_gate
        FOREIGN KEY (event_id, gate_id)
        REFERENCES gates(event_id, id),

    CONSTRAINT uq_category_gate
        UNIQUE (category_id, gate_id)
);
CREATE TABLE scan_logs (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    ticket_id BIGINT,

    event_id BIGINT NOT NULL
        REFERENCES events(id),

    gate_id BIGINT NOT NULL,

    staff_id BIGINT NOT NULL
        REFERENCES users(id),

    result VARCHAR(30) NOT NULL,

    scanned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    failure_reason TEXT,

    CONSTRAINT fk_scan_ticket
        FOREIGN KEY (event_id, ticket_id)
        REFERENCES tickets(event_id, id),

    CONSTRAINT fk_scan_gate
        FOREIGN KEY (event_id, gate_id)
        REFERENCES gates(event_id, id),

    CONSTRAINT chk_scan_result
        CHECK (
            result IN (
                'APPROVED',
                'ALREADY_USED',
                'INVALID',
                'CANCELLED',
                'WRONG_GATE',
                'UNAUTHORIZED',
                'EXPIRED'
            )
        )
);

COMMIT;