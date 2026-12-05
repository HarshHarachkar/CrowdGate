import { randomUUID } from "node:crypto";
import { mkdir, open, readFile } from "node:fs/promises";

import type { PoolClient } from "pg";

import { pool } from "./database.js";

import {
    isValidFixtureEmail
} from "./testFixtureIdentity.js";

import type {
    FixtureIdentity
} from "./testFixtureIdentity.js";

// ========================================
// CONFIGURATION
// ========================================

const EXPECTED_DATABASE = "crowdgate_test_db";

const OWNERSHIP_DIRECTORY = new URL(
    "../../database/fixture-ownership/",
    import.meta.url
);

const UUID_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

// ========================================
// TYPES
// ========================================

export interface FixtureOwnershipRecord {
    version: 1;
    fixtureId: string;
    userId: string;
    email: string;
    source: "automated-test";
    database: "crowdgate_test_db";
    registeredAt: string;
}

// ========================================
// VALIDATION
// ========================================

export function validateFixtureOwnership(
    input: unknown
): FixtureOwnershipRecord {

    if (
        typeof input !== "object" ||
        input === null ||
        Array.isArray(input)
    ) {
        throw new Error("Invalid fixture ownership record");
    }

    const record = input as Record<string, unknown>;

    if (record.version !== 1) {
        throw new Error("Invalid ownership version");
    }

    if (
        typeof record.fixtureId !== "string" ||
        !UUID_PATTERN.test(record.fixtureId)
    ) {
        throw new Error("Invalid fixture UUID");
    }

    if (
        typeof record.userId !== "string" ||
        !/^[1-9]\d*$/.test(record.userId)
    ) {
        throw new Error("Invalid database user ID");
    }

    if (
        !isValidFixtureEmail(record.email)
    ) {
        throw new Error("Invalid fixture email");
    }

    if (
        record.email !==
        `cg-fixture-${record.fixtureId}@example.com`
    ) {
        throw new Error("Fixture identity mismatch");
    }

    if (record.source !== "automated-test") {
        throw new Error("Invalid fixture source");
    }

    if (record.database !== EXPECTED_DATABASE) {
        throw new Error("Fixture database mismatch");
    }

    if (
        typeof record.registeredAt !== "string" ||
        !Number.isFinite(
            Date.parse(record.registeredAt)
        )
    ) {
        throw new Error("Invalid registration timestamp");
    }

    return record as unknown as FixtureOwnershipRecord;
}

// ========================================
// DATABASE SAFETY
// ========================================

async function verifyDatabase(
    client: PoolClient
): Promise<void> {

    if (process.env.NODE_ENV !== "test") {
        throw new Error(
            "Fixture registration requires NODE_ENV=test"
        );
    }

    const result = await client.query<{
        database_name: string;
    }>(
        "SELECT current_database() AS database_name"
    );

    if (
        result.rows[0]?.database_name !==
        EXPECTED_DATABASE
    ) {
        throw new Error(
            "DATABASE SAFETY ERROR: Wrong database"
        );
    }
}

// ========================================
// BUILD OWNERSHIP RECORD
// ========================================

export function buildFixtureOwnership(
    identity: FixtureIdentity,
    userId: string
): FixtureOwnershipRecord {

    const record = {
        version: 1,
        fixtureId: identity.fixtureId,
        userId,
        email: identity.email,
        source: identity.source,
        database: EXPECTED_DATABASE,
        registeredAt: new Date().toISOString()
    };

    return validateFixtureOwnership(record);
}

// ========================================
// REGISTER A CREATED TEST USER
// ========================================

export async function registerCreatedFixtureUser(
    identity: FixtureIdentity,
    userId: string
): Promise<FixtureOwnershipRecord> {

    if (process.env.NODE_ENV !== "test") {
        throw new Error(
            "Fixture registration requires test mode"
        );
    }

    const record = buildFixtureOwnership(
        identity,
        userId
    );

    const client = await pool.connect();

    try {
        await verifyDatabase(client);

        // Verify that this exact user exists.
        // Do not trust the supplied email alone.

        const result = await client.query<{
            id: string;
        }>(
            `
            SELECT id::TEXT AS id
            FROM public.users
            WHERE id::TEXT = $1
              AND email = $2
            `,
            [
                record.userId,
                record.email
            ]
        );

        if (result.rows.length !== 1) {
            throw new Error(
                "Fixture user was not found in test database"
            );
        }

        // Independent files prevent separate
        // test workers from overwriting one
        // shared manifest.

        await mkdir(
            OWNERSHIP_DIRECTORY,
            { recursive: true }
        );

        const fileUrl = new URL(
            `${record.fixtureId}.json`,
            OWNERSHIP_DIRECTORY
        );

        // wx = create new file exclusively.
        // An existing registration cannot
        // be silently overwritten.

        const handle = await open(
            fileUrl,
            "wx",
            0o600
        );

        try {
            await handle.writeFile(
                JSON.stringify(record, null, 2),
                "utf8"
            );
        } finally {
            await handle.close();
        }

        return record;

    } finally {
        client.release();
    }
}

// ========================================
// READ AN OWNERSHIP RECORD
// ========================================

export async function readFixtureOwnership(
    fixtureId: string
): Promise<FixtureOwnershipRecord> {

    if (!UUID_PATTERN.test(fixtureId)) {
        throw new Error("Invalid fixture UUID");
    }

    if (process.env.NODE_ENV !== "test") {
        throw new Error(
            "Fixture ownership reading requires test mode"
        );
    }

    // Verify the target database before
    // accessing the ownership registry.

    const client = await pool.connect();

    try {
        await verifyDatabase(client);
    } finally {
        client.release();
    }

    const fileUrl = new URL(
        `${fixtureId}.json`,
        OWNERSHIP_DIRECTORY
    );

    const content = await readFile(
        fileUrl,
        "utf8"
    );

    const parsed: unknown = JSON.parse(
        content.replace(/^\uFEFF/, "")
    );

    const record = validateFixtureOwnership(parsed);

    if (record.fixtureId !== fixtureId) {
        throw new Error(
            "Ownership filename and fixture ID mismatch"
        );
    }

    return record;
}

// ========================================
// HELPER FOR TEST SETUP
// ========================================

export function createOwnershipTestId(): string {
    return randomUUID();
}