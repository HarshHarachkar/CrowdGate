BEGIN;

-- ========================================
-- 1. ORGANIZER EVENT LISTING
-- ========================================

CREATE INDEX IF NOT EXISTS
    idx_events_organizer_created

ON events (
    organizer_id,
    created_at DESC
);

-- ========================================
-- 2. ATTENDEE TICKET RETRIEVAL
-- ========================================

CREATE INDEX IF NOT EXISTS
    idx_tickets_attendee_issued

ON tickets (
    attendee_id,
    issued_at DESC,
    id DESC
);

-- ========================================
-- 3. TICKET QUOTA COUNTING
-- ========================================

CREATE INDEX IF NOT EXISTS
    idx_tickets_event_category

ON tickets (
    event_id,
    category_id
);

-- ========================================
-- 4. EVENT AUDIT LOGS
-- ========================================

CREATE INDEX IF NOT EXISTS
    idx_scan_logs_event_scanned

ON scan_logs (
    event_id,
    scanned_at DESC
);

-- ========================================
-- 5. ACTIVE STAFF GATE LOOKUP
-- ========================================

CREATE INDEX IF NOT EXISTS
    idx_staff_active_gate

ON staff_assignments (
    staff_id,
    gate_id
)

WHERE is_active = TRUE;

COMMIT;