import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { pool } from "../src/database/database.js";

import {
    decryptTicketToken
} from "../src/services/ticketCrypto.service.js";

const BASE_URL = "http://localhost:3000";
const TEST_DATABASE = "crowdgate_test_db";

type Role = "ATTENDEE" | "STAFF" | "ORGANIZER";

interface User {
    id: string;
    token: string;
}

interface ApiData {
    success: boolean;
    decision?: "APPROVED" | "DENIED";
    code?: string;
    event?: { id: string };
    gate?: { id: string };
    category?: { id: string };
    ticket?: { id: string };
}

interface ScanLog {
    id: string;
    ticket_id: string | null;
    event_id: string;
    gate_id: string;
    staff_id: string;
    result: string;
    failure_reason: string | null;
    scanned_at: Date;
}

// ========================================
// DATABASE SAFETY
// ========================================

async function assertTestDatabase() {

    const direct = await pool.query<{
        database_name: string;
    }>(
        "SELECT current_database() AS database_name"
    );

    assert.equal(
        direct.rows[0]?.database_name,
        TEST_DATABASE,
        "STOP: Direct database is not test database"
    );

    const response = await fetch(
        `${BASE_URL}/api/test/database`
    );

    assert.equal(response.status, 200);

    const data = await response.json() as {
        database: string;
    };

    assert.equal(
        data.database,
        TEST_DATABASE,
        "STOP: API is not using test database"
    );
}

// ========================================
// HTTP REQUEST HELPER
// ========================================

async function apiRequest(
    path: string,
    method: "GET" | "POST" | "PATCH",
    token?: string,
    body?: object
) {

    return fetch(`${BASE_URL}${path}`, {
        method,
        headers: {
            ...(token
                ? { Authorization: `Bearer ${token}` }
                : {}),
            ...(body !== undefined
                ? { "Content-Type": "application/json" }
                : {})
        },
        ...(body !== undefined
            ? { body: JSON.stringify(body) }
            : {})
    });
}

// ========================================
// CREATE TEST USER
// ========================================

async function createUser(role: Role): Promise<User> {

    await assertTestDatabase();

    const email =
        `audit-${role.toLowerCase()}-${randomUUID()}@example.com`;

    const password = "TestPassword123!";

    const registration = await apiRequest(
        "/api/auth/register",
        "POST",
        undefined,
        {
            fullName: `Audit ${role} Test`,
            email,
            password
        }
    );

    assert.equal(registration.status, 201);

    await assertTestDatabase();

    const result = await pool.query<{
        id: string;
    }>(
        `
        UPDATE users
        SET role = $1
        WHERE email = $2
          AND role = 'ATTENDEE'
        RETURNING id
        `,
        [role, email]
    );

    assert.ok(result.rows[0]?.id);

    const login = await apiRequest(
        "/api/auth/login",
        "POST",
        undefined,
        { email, password }
    );

    assert.equal(login.status, 200);

    const data = await login.json() as {
        accessToken: string;
    };

    assert.ok(data.accessToken);

    return {
        id: String(result.rows[0].id),
        token: data.accessToken
    };
}

// ========================================
// EXPECT SUCCESSFUL API RESPONSE
// ========================================

async function createResource(
    path: string,
    token: string,
    body: object,
    key: "event" | "gate" | "category" | "ticket"
): Promise<string> {

    const response = await apiRequest(
        path,
        "POST",
        token,
        body
    );

    const data = await response.json() as ApiData;

    assert.equal(
        response.status,
        201,
        JSON.stringify(data)
    );

    const resource = data[key];

    assert.ok(resource?.id);

    return String(resource.id);
}

// ========================================
// MAIN TEST SUITE
// ========================================

test("CrowdGate Audit Logging Tests", async (t) => {

    await assertTestDatabase();

    const organizer = await createUser("ORGANIZER");
    const attendee = await createUser("ATTENDEE");
    const staff = await createUser("STAFF");

    const startsAt = new Date(
        Date.now() + 30 * 24 * 60 * 60 * 1000
    );

    const endsAt = new Date(
        startsAt.getTime() + 4 * 60 * 60 * 1000
    );

    // ====================================
    // CREATE EVENT
    // ====================================

    const eventId = await createResource(
        "/api/events",
        organizer.token,
        {
            title: `Audit Event ${randomUUID().slice(0, 8)}`,
            description: "Automated audit logging test",
            venue: "Mumbai Test Venue",
            startsAt: startsAt.toISOString(),
            endsAt: endsAt.toISOString(),
            capacity: 100
        },
        "event"
    );

    // ====================================
    // CREATE GATES
    // ====================================

    const mainGateId = await createResource(
        `/api/events/${eventId}/gates`,
        organizer.token,
        { name: "Main Entrance" },
        "gate"
    );

    const vipGateId = await createResource(
        `/api/events/${eventId}/gates`,
        organizer.token,
        { name: "VIP Entrance" },
        "gate"
    );

    // ====================================
    // CREATE CATEGORY
    // ====================================

    const categoryId = await createResource(
        `/api/events/${eventId}/ticket-categories`,
        organizer.token,
        {
            name: "General Admission",
            quota: 10
        },
        "category"
    );

    // ====================================
    // ALLOW CATEGORY THROUGH MAIN GATE
    // ====================================

    const permissionResponse = await apiRequest(
        `/api/events/${eventId}/gate-permissions`,
        "POST",
        organizer.token,
        {
            categoryId,
            gateId: mainGateId
        }
    );

    assert.equal(permissionResponse.status, 201);

    // ====================================
    // ASSIGN STAFF TO BOTH GATES
    // ====================================

    for (const gateId of [mainGateId, vipGateId]) {

        const assignment = await apiRequest(
            `/api/events/${eventId}/staff-assignments`,
            "POST",
            organizer.token,
            {
                staffId: staff.id,
                gateId
            }
        );

        assert.equal(assignment.status, 201);
    }

    // ====================================
    // PUBLISH EVENT
    // ====================================

    const publish = await apiRequest(
        `/api/events/${eventId}/publish`,
        "PATCH",
        organizer.token
    );

    assert.equal(publish.status, 200);

    // ====================================
    // ISSUE FOUR TICKETS
    // ====================================

    const ticketIds: string[] = [];

    for (let i = 0; i < 4; i++) {

        const ticketId = await createResource(
            `/api/events/${eventId}/tickets`,
            organizer.token,
            {
                attendeeId: attendee.id,
                categoryId
            },
            "ticket"
        );

        ticketIds.push(ticketId);
    }

    // ====================================
    // LOAD TEST TICKET TOKENS
    // ====================================

    await assertTestDatabase();

    const tokenRecords = await pool.query<{
        id: string;
        token_ciphertext: string;
        token_iv: string;
        token_auth_tag: string;
    }>(
        `
        SELECT
            id,
            token_ciphertext,
            token_iv,
            token_auth_tag
        FROM tickets
        WHERE id = ANY($1::bigint[])
          AND event_id = $2
        `,
        [ticketIds, eventId]
    );

    assert.equal(tokenRecords.rows.length, 4);

    const tokens = new Map<string, string>();

    for (const row of tokenRecords.rows) {

        const rawToken = decryptTicketToken({
            ciphertext: row.token_ciphertext,
            iv: row.token_iv,
            authTag: row.token_auth_tag
        });

        tokens.set(String(row.id), rawToken);
    }

    // ====================================
    // OPEN EVENT IN TEST DATABASE
    // ====================================

    const openEvent = await pool.query(
        `
        UPDATE events
        SET
            starts_at = NOW() - INTERVAL '1 hour',
            ends_at = NOW() + INTERVAL '3 hours'
        WHERE id = $1
          AND organizer_id = $2
          AND status = 'PUBLISHED'
        RETURNING id
        `,
        [eventId, organizer.id]
    );

    assert.equal(openEvent.rowCount, 1);

    // ====================================
    // SCAN HELPER
    // ====================================

    async function scan(
        token: string,
        gateId: string
    ): Promise<ApiData> {

        const response = await apiRequest(
            "/api/tickets/verify",
            "POST",
            staff.token,
            { token, gateId }
        );

        const body = await response.json() as ApiData;

        assert.equal(
            response.status,
            200,
            JSON.stringify(body)
        );

        return body;
    }

    // ====================================
    // AUDIT HELPER
    // ====================================

    async function findLogs(
        result: string
    ): Promise<ScanLog[]> {

        const query = await pool.query<ScanLog>(
            `
            SELECT
                id,
                ticket_id,
                event_id,
                gate_id,
                staff_id,
                result,
                failure_reason,
                scanned_at
            FROM scan_logs
            WHERE event_id = $1
              AND result = $2
            ORDER BY id
            `,
            [eventId, result]
        );

        return query.rows;
    }

    // ====================================
    // TEST 1: APPROVED SCAN
    // ====================================

    await t.test(
        "Approved scan creates audit log",
        async () => {

            const result = await scan(
                tokens.get(ticketIds[0])!,
                mainGateId
            );

            assert.equal(result.decision, "APPROVED");

            const logs = await findLogs("APPROVED");

            assert.equal(logs.length, 1);
        }
    );

    // ====================================
    // TEST 2: CORRECT REFERENCES
    // ====================================

    await t.test(
        "Approved log stores correct references",
        async () => {

            const logs = await findLogs("APPROVED");

            const log = logs[0];

            assert.equal(
                String(log.ticket_id),
                ticketIds[0]
            );

            assert.equal(
                String(log.event_id),
                eventId
            );

            assert.equal(
                String(log.gate_id),
                mainGateId
            );

            assert.equal(
                String(log.staff_id),
                staff.id
            );
        }
    );

    // ====================================
    // TEST 3: TIMESTAMP AND REASON
    // ====================================

    await t.test(
        "Approved log has timestamp and no failure reason",
        async () => {

            const logs = await findLogs("APPROVED");

            assert.ok(logs[0].scanned_at);

            assert.equal(
                logs[0].failure_reason,
                null
            );
        }
    );

    // ====================================
    // TEST 4: REPEATED SCAN
    // ====================================

    await t.test(
        "Repeated scan creates ALREADY_USED audit",
        async () => {

            const result = await scan(
                tokens.get(ticketIds[0])!,
                mainGateId
            );

            assert.equal(result.decision, "DENIED");
            assert.equal(result.code, "ALREADY_USED");

            const logs = await findLogs("ALREADY_USED");

            assert.equal(logs.length, 1);

            assert.equal(
                logs[0].failure_reason,
                "ALREADY_USED"
            );
        }
    );

    // ====================================
    // TEST 5: INVALID TOKEN
    // ====================================

    await t.test(
        "Unknown QR creates INVALID audit",
        async () => {

            const result = await scan(
                "f".repeat(64),
                mainGateId
            );

            assert.equal(result.decision, "DENIED");
            assert.equal(result.code, "INVALID_TICKET");

            const logs = await findLogs("INVALID");

            assert.equal(logs.length, 1);

            assert.equal(logs[0].ticket_id, null);

            assert.equal(
                logs[0].failure_reason,
                "INVALID_TICKET"
            );
        }
    );

    // ====================================
    // TEST 6: WRONG GATE
    // ====================================

    await t.test(
        "Wrong gate creates WRONG_GATE audit",
        async () => {

            const result = await scan(
                tokens.get(ticketIds[1])!,
                vipGateId
            );

            assert.equal(result.decision, "DENIED");

            assert.equal(
                result.code,
                "GATE_NOT_AUTHORIZED"
            );

            const logs = await findLogs("WRONG_GATE");

            assert.equal(logs.length, 1);

            assert.equal(
                String(logs[0].ticket_id),
                ticketIds[1]
            );
        }
    );

    // ====================================
    // TEST 7: CANCELLED TICKET
    // ====================================

    await t.test(
        "Cancelled ticket creates CANCELLED audit",
        async () => {

            await assertTestDatabase();

            const update = await pool.query(
                `
                UPDATE tickets
                SET status = 'CANCELLED'
                WHERE id = $1
                  AND event_id = $2
                  AND status = 'ACTIVE'
                RETURNING id
                `,
                [ticketIds[2], eventId]
            );

            assert.equal(update.rowCount, 1);

            const result = await scan(
                tokens.get(ticketIds[2])!,
                mainGateId
            );

            assert.equal(result.decision, "DENIED");

            assert.equal(
                result.code,
                "TICKET_CANCELLED"
            );

            const logs = await findLogs("CANCELLED");

            assert.equal(logs.length, 1);

            assert.equal(
                logs[0].failure_reason,
                "TICKET_CANCELLED"
            );
        }
    );

    // ====================================
    // TEST 8: EXPIRED EVENT
    // ====================================

    await t.test(
        "Expired event creates EXPIRED audit",
        async () => {

            await assertTestDatabase();

            const update = await pool.query(
                `
                UPDATE events
                SET
                    starts_at = NOW() - INTERVAL '3 hours',
                    ends_at = NOW() - INTERVAL '1 hour'
                WHERE id = $1
                  AND organizer_id = $2
                  AND status = 'PUBLISHED'
                RETURNING id
                `,
                [eventId, organizer.id]
            );

            assert.equal(update.rowCount, 1);

            const result = await scan(
                tokens.get(ticketIds[3])!,
                mainGateId
            );

            assert.equal(result.decision, "DENIED");

            assert.equal(
                result.code,
                "EVENT_NOT_ACTIVE"
            );

            const logs = await findLogs("EXPIRED");

            assert.equal(logs.length, 1);

            assert.equal(
                logs[0].failure_reason,
                "EVENT_NOT_ACTIVE"
            );
        }
    );

});