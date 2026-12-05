import { mkdir, rename } from "node:fs/promises";

import type { PoolClient } from "pg";

import { pool } from "./database.js";

import {
    readFixtureOwnership
} from "./testFixtureOwnership.js";

import type {
    FixtureOwnershipRecord
} from "./testFixtureOwnership.js";

// ========================================
// CROWDGATE CONTROLLED FIXTURE CLEANUP
// ========================================

const EXPECTED_DATABASE = "crowdgate_test_db";

const OWNERSHIP_DIRECTORY = new URL(
    "../../database/fixture-ownership/",
    import.meta.url
);

const ARCHIVE_DIRECTORY = new URL(
    "../../database/fixture-ownership-archive/",
    import.meta.url
);

const UUID_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

// ========================================
// TYPES
// ========================================

interface ForeignKeyReference {
    table_name: string;
    column_name: string;
    reference_count: string;
}

export interface FixtureCleanupResult {
    fixtureId: string;
    userId: string;
    email: string;
    deleted: boolean;
    references: ForeignKeyReference[];
}

// ========================================
// DATABASE SAFETY
// ========================================

async function verifyDatabase(
    client: PoolClient
): Promise<void> {

    if (process.env.NODE_ENV !== "test") {
        throw new Error(
            "Cleanup requires NODE_ENV=test"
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
// CHECK DIRECT FOREIGN-KEY REFERENCES
// ========================================

async function inspectReferences(
    client: PoolClient,
    userId: string
): Promise<ForeignKeyReference[]> {

    // Discover all foreign keys referencing
    // public.users rather than assuming
    // a fixed list of application tables.

    const constraints = await client.query<{
        table_name: string;
        column_name: string;
        key_columns: number;
        referenced_columns: number;
    }>(
        `
        SELECT
            format(
                '%I.%I',
                ns.nspname,
                rel.relname
            ) AS table_name,

            att.attname AS column_name,

            array_length(
                con.conkey,
                1
            ) AS key_columns,

            array_length(
                con.confkey,
                1
            ) AS referenced_columns

        FROM pg_constraint con

        JOIN pg_class rel
            ON rel.oid = con.conrelid

        JOIN pg_namespace ns
            ON ns.oid = rel.relnamespace

        LEFT JOIN pg_attribute att
            ON att.attrelid = con.conrelid
            AND att.attnum = con.conkey[1]

        WHERE con.contype = 'f'
          AND con.confrelid =
              'public.users'::regclass
        `
    );

    const references: ForeignKeyReference[] = [];

    for (const constraint of constraints.rows) {

        // This cleanup supports only
        // single-column foreign keys.
        //
        // Reject unfamiliar composite
        // relationships rather than guessing.

        if (
            constraint.key_columns !== 1 ||
            constraint.referenced_columns !== 1 ||
            !constraint.column_name
        ) {
            throw new Error(
                "Unsupported composite user foreign key"
            );
        }

        // These identifiers originate from
        // PostgreSQL system catalogs.

        const escapedColumn =
            `"${constraint.column_name.replace(/"/g, '""')}"`;

        const result = await client.query<{
            count: string;
        }>(
            `
            SELECT COUNT(*)::TEXT AS count
            FROM ${constraint.table_name}
            WHERE ${escapedColumn} = $1
            `,
            [userId]
        );

        references.push({
            table_name: constraint.table_name,
            column_name: constraint.column_name,
            reference_count:
                result.rows[0]?.count ?? "0"
        });
    }

    return references;
}

// ========================================
// CLEAN UP ONE REGISTERED FIXTURE
// ========================================

export async function cleanupFixture(
    fixtureId: string,
    apply: boolean
): Promise<FixtureCleanupResult> {

    if (process.env.NODE_ENV !== "test") {
        throw new Error(
            "Cleanup is restricted to test mode"
        );
    }

    if (!UUID_PATTERN.test(fixtureId)) {
        throw new Error(
            "Invalid fixture UUID"
        );
    }

    // The ownership file must exist
    // and pass validation.

    const ownership: FixtureOwnershipRecord =
        await readFixtureOwnership(fixtureId);

    const client = await pool.connect();

    let transactionStarted = false;

    try {

        await verifyDatabase(client);

        await client.query("BEGIN");

        transactionStarted = true;

        // Use a dedicated cleanup lock.

        await client.query(
            "SELECT pg_advisory_xact_lock(2405, 2)"
        );

        // Lock the exact owned user.

        const userResult = await client.query<{
            id: string;
            email: string;
        }>(
            `
            SELECT
                id::TEXT AS id,
                email

            FROM public.users

            WHERE id = $1
              AND email = $2

            FOR UPDATE
            `,
            [
                ownership.userId,
                ownership.email
            ]
        );

        if (userResult.rows.length !== 1) {
            throw new Error(
                "Fixture ownership does not match PostgreSQL user"
            );
        }

        // Check direct foreign-key references.

        const references =
            await inspectReferences(
                client,
                ownership.userId
            );

        const blocked = references.filter(
            reference =>
                BigInt(reference.reference_count) > 0n
        );

        if (blocked.length > 0) {

            const details = blocked
                .map(
                    reference =>
                        `${reference.table_name}.${reference.column_name}: ${reference.reference_count}`
                )
                .join(", ");

            throw new Error(
                `Cleanup blocked by related records: ${details}`
            );
        }

        const result: FixtureCleanupResult = {
            fixtureId,
            userId: ownership.userId,
            email: ownership.email,
            deleted: false,
            references
        };

        // ------------------------------------
        // DRY-RUN MODE
        // ------------------------------------

        if (!apply) {

            await client.query("ROLLBACK");

            transactionStarted = false;

            console.log(
                "✅ Cleanup preview completed"
            );

            console.log(
                "✅ No database records deleted"
            );

            return result;
        }

        // ------------------------------------
        // EXPLICIT DELETION MODE
        // ------------------------------------

        const deletion = await client.query(
            `
            DELETE FROM public.users

            WHERE id = $1
              AND email = $2

            RETURNING id
            `,
            [
                ownership.userId,
                ownership.email
            ]
        );

        if (deletion.rowCount !== 1) {
            throw new Error(
                "Fixture deletion did not affect exactly one user"
            );
        }

        await client.query("COMMIT");

        transactionStarted = false;

        result.deleted = true;

        // Archive the ownership record so
        // active cleanup previews no longer
        // consider this user.

        await mkdir(
            ARCHIVE_DIRECTORY,
            { recursive: true }
        );

        await rename(
            new URL(
                `${fixtureId}.json`,
                OWNERSHIP_DIRECTORY
            ),
            new URL(
                `${fixtureId}.json`,
                ARCHIVE_DIRECTORY
            )
        );

        console.log(
            "✅ Registered fixture user deleted"
        );

        console.log(
            "✅ Ownership record archived"
        );

        console.log(
            "✅ Migration history preserved"
        );

        return result;

    } catch (error) {

        if (transactionStarted) {
            await client.query("ROLLBACK");
        }

        throw error;

    } finally {

        client.release();
    }
}