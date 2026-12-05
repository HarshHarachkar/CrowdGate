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

interface TestUser {
    id: string;
    token: string;
}

interface ApiResponse {
    success: boolean;
    decision?: "APPROVED" | "DENIED";
    code?: string;

    event?: { id: string };
    gate?: { id: string };
    category?: { id: string };
    ticket?: { id: string };
}

async function assertTestDatabase(): Promise<void> {
    const result = await pool.query<{
        database_name: string;
    }>("SELECT current_database() AS database_name");

    assert.equal(
        result.rows[0]?.database_name,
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
        "STOP: API server is not using test database"
    );
}

async function apiRequest(
    path: string,
    method: "GET" | "POST" | "PATCH",
    token?: string,
    body?: object
): Promise<Response> {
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

async function createTestUser(role: Role): Promise<TestUser> {
    await assertTestDatabase();

    const email =
        `concurrency-${role.toLowerCase()}-${randomUUID()}@example.com`;

    const password = "TestPassword123!";

    const registration = await apiRequest(
        "/api/auth/register",
        "POST",
        undefined,
        {
            fullName: `Concurrency ${role} Test`,
            email,
            password
        }
    );

    assert.equal(registration.status, 201);

    await assertTestDatabase();

    const update = await pool.query<{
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

    const userId = update.rows[0]?.id;

    assert.ok(userId);

    const login = await apiRequest(
        "/api/auth/login",
        "POST",
        undefined,
        { email, password }
    );

    assert.equal(login.status, 200);

    const loginData = await login.json() as {
        accessToken: string;
    };

    assert.ok(loginData.accessToken);

    return {
        id: String(userId),
        token: loginData.accessToken
    };
}

function futureEventDates() {
    const start = new Date(
        Date.now() + 30 * 24 * 60 * 60 * 1000
    );

    const end = new Date(
        start.getTime() + 4 * 60 * 60 * 1000
    );

    return {
        startsAt: start.toISOString(),
        endsAt: end.toISOString()
    };
}

test("CrowdGate Concurrency Protection Tests", async (t) => {

    await assertTestDatabase();

    const organizer = await createTestUser("ORGANIZER");
    const attendee1 = await createTestUser("ATTENDEE");
    const attendee2 = await createTestUser("ATTENDEE");
    const staff = await createTestUser("STAFF");

    const dates = futureEventDates();

    // ====================================
    // CREATE TEST EVENT
    // ====================================

    const eventResponse = await apiRequest(
        "/api/events",
        "POST",
        organizer.token,
        {
            title: `Concurrency Event ${randomUUID().slice(0, 8)}`,
            description: "Automated concurrency testing",
            venue: "Mumbai Test Venue",
            startsAt: dates.startsAt,
            endsAt: dates.endsAt,
            capacity: 100
        }
    );

    assert.equal(eventResponse.status, 201);

    const eventData = await eventResponse.json() as ApiResponse;
    assert.ok(eventData.event?.id);

    const eventId = String(eventData.event.id);

    // ====================================
    // CREATE GATE
    // ====================================

    const gateResponse = await apiRequest(
        `/api/events/${eventId}/gates`,
        "POST",
        organizer.token,
        { name: "Main Entrance" }
    );

    assert.equal(gateResponse.status, 201);

    const gateData = await gateResponse.json() as ApiResponse;
    assert.ok(gateData.gate?.id);

    const gateId = String(gateData.gate.id);

    // ====================================
    // CREATE CATEGORY
    // ====================================

    const categoryResponse = await apiRequest(
        `/api/events/${eventId}/ticket-categories`,
        "POST",
        organizer.token,
        {
            name: "General Admission",
            quota: 3
        }
    );

    assert.equal(categoryResponse.status, 201);

    const categoryData =
        await categoryResponse.json() as ApiResponse;

    assert.ok(categoryData.category?.id);

    const categoryId = String(categoryData.category.id);

    // ====================================
    // CREATE GATE PERMISSION
    // ====================================

    const permissionResponse = await apiRequest(
        `/api/events/${eventId}/gate-permissions`,
        "POST",
        organizer.token,
        {
            categoryId,
            gateId
        }
    );

    assert.equal(permissionResponse.status, 201);

    // ====================================
    // ASSIGN STAFF
    // ====================================

    const assignmentResponse = await apiRequest(
        `/api/events/${eventId}/staff-assignments`,
        "POST",
        organizer.token,
        {
            staffId: staff.id,
            gateId
        }
    );

    assert.equal(assignmentResponse.status, 201);

    // ====================================
    // PUBLISH EVENT
    // ====================================

    const publishResponse = await apiRequest(
        `/api/events/${eventId}/publish`,
        "PATCH",
        organizer.token
    );

    assert.equal(publishResponse.status, 200);

    // ====================================
    // TEST 1: CONCURRENT ISSUANCE
    // ====================================

    await t.test(
        "Concurrent issuance never exceeds quota",
        async () => {

            const requests = Array.from(
                { length: 10 },
                (_, index) =>
                    apiRequest(
                        `/api/events/${eventId}/tickets`,
                        "POST",
                        organizer.token,
                        {
                            attendeeId:
                                index % 2 === 0
                                    ? attendee1.id
                                    : attendee2.id,
                            categoryId
                        }
                    )
            );

            const responses = await Promise.all(requests);

            const statuses = responses.map(
                (response) => response.status
            );

            const created = statuses.filter(
                (status) => status === 201
            ).length;

            const quotaRejected = statuses.filter(
                (status) => status === 409
            ).length;

            assert.equal(created, 3);
            assert.equal(quotaRejected, 7);

            // Verify actual DB count.

            const countResult = await pool.query<{
                count: number;
            }>(
                `
                SELECT COUNT(*)::INTEGER AS count
                FROM tickets
                WHERE event_id = $1
                  AND category_id = $2
                `,
                [eventId, categoryId]
            );

            assert.equal(countResult.rows[0]?.count, 3);
        }
    );

    // ====================================
    // LOAD TWO TICKET TOKENS
    // ====================================

    await assertTestDatabase();

    const ticketsResult = await pool.query<{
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

        WHERE event_id = $1
          AND category_id = $2

        ORDER BY id ASC
        LIMIT 2
        `,
        [eventId, categoryId]
    );

    assert.equal(ticketsResult.rows.length, 2);

    const rawToken1 = decryptTicketToken({
        ciphertext: ticketsResult.rows[0].token_ciphertext,
        iv: ticketsResult.rows[0].token_iv,
        authTag: ticketsResult.rows[0].token_auth_tag
    });

    const rawToken2 = decryptTicketToken({
        ciphertext: ticketsResult.rows[1].token_ciphertext,
        iv: ticketsResult.rows[1].token_iv,
        authTag: ticketsResult.rows[1].token_auth_tag
    });

    // ====================================
    // OPEN TEST EVENT
    // ====================================

    await assertTestDatabase();

    const timingResult = await pool.query(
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

    assert.equal(timingResult.rowCount, 1);

    // ====================================
    // SCAN HELPER
    // ====================================

    async function scanTicket(token: string) {
        const response = await apiRequest(
            "/api/tickets/verify",
            "POST",
            staff.token,
            {
                token,
                gateId
            }
        );

        assert.equal(response.status, 200);

        return response.json() as Promise<ApiResponse>;
    }

    // ====================================
    // TEST 2: TWO SIMULTANEOUS SCANS
    // ====================================

    await t.test(
        "Two simultaneous scans approve ticket once",
        async () => {

            const results = await Promise.all([
                scanTicket(rawToken1),
                scanTicket(rawToken1)
            ]);

            const approved = results.filter(
                (result) => result.decision === "APPROVED"
            );

            const denied = results.filter(
                (result) =>
                    result.decision === "DENIED" &&
                    result.code === "ALREADY_USED"
            );

            assert.equal(approved.length, 1);
            assert.equal(denied.length, 1);
        }
    );

    // ====================================
    // TEST 3: TEN SIMULTANEOUS SCANS
    // ====================================

    await t.test(
        "Ten simultaneous scans approve ticket once",
        async () => {

            const requests = Array.from(
                { length: 10 },
                () => scanTicket(rawToken2)
            );

            const results = await Promise.all(requests);

            const approved = results.filter(
                (result) => result.decision === "APPROVED"
            );

            const denied = results.filter(
                (result) =>
                    result.decision === "DENIED" &&
                    result.code === "ALREADY_USED"
            );

            assert.equal(approved.length, 1);
            assert.equal(denied.length, 9);
        }
    );

});