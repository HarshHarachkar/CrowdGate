import {
    mkdir,
    rename,
    access
} from "node:fs/promises";

import { pool } from "./database.js";

import {
    readFixtureOwnership
} from "./testFixtureOwnership.js";

const EXPECTED_DATABASE = "crowdgate_test_db";

const ACTIVE_DIRECTORY = new URL(
    "../../database/fixture-ownership/",
    import.meta.url
);

const ARCHIVE_DIRECTORY = new URL(
    "../../database/fixture-ownership-archive/",
    import.meta.url
);

async function recoverFixtureArchive(
    fixtureId: string,
    repair: boolean
): Promise<void> {

    if (process.env.NODE_ENV !== "test") {
        throw new Error(
            "Recovery requires NODE_ENV=test"
        );
    }

    // Validate the fixture ID and load
    // the existing ownership record.

    const ownership =
        await readFixtureOwnership(fixtureId);

    const client = await pool.connect();

    try {

        const identity = await client.query<{
            database_name: string;
        }>(
            "SELECT current_database() AS database_name"
        );

        if (
            identity.rows[0]?.database_name !==
            EXPECTED_DATABASE
        ) {
            throw new Error(
                "DATABASE SAFETY ERROR: Wrong database"
            );
        }

        // Acquire a session-level lock so
        // concurrent recovery attempts cannot
        // modify the same fixture archive.

        await client.query(
            "SELECT pg_advisory_lock(2405, 2)"
        );

        try {

            // A record may be archived only if
            // the corresponding database user
            // has already been deleted.

            const result = await client.query<{
                id: string;
                email: string;
            }>(
                `
                SELECT id::TEXT AS id, email

                FROM public.users

                WHERE id::TEXT = $1
                   OR email = $2
                `,
                [
                    ownership.userId,
                    ownership.email
                ]
            );

            if (result.rows.length > 0) {
                throw new Error(
                    "Recovery blocked: User ID or email still exists in PostgreSQL"
                );
            }

            const source = new URL(
                `${fixtureId}.json`,
                ACTIVE_DIRECTORY
            );

            const destination = new URL(
                `${fixtureId}.json`,
                ARCHIVE_DIRECTORY
            );

            // Never overwrite an existing
            // archived ownership record.

            try {
                await access(destination);

                throw new Error(
                    "Recovery blocked: Archive already exists"
                );

            } catch (error: unknown) {

                if (
                    typeof error === "object" &&
                    error !== null &&
                    "code" in error &&
                    error.code === "ENOENT"
                ) {
                    // Destination does not exist.
                    // This is the expected condition.
                } else {
                    throw error;
                }
            }

            console.log(
                "✅ Database verified: crowdgate_test_db"
            );

            console.log(
                "✅ Ownership record verified"
            );

            console.log(
                "✅ User is absent from PostgreSQL"
            );

            if (!repair) {

                console.log(
                    "✅ Recovery dry run completed"
                );

                console.log(
                    "✅ No files or database records modified"
                );

                return;
            }

            await mkdir(
                ARCHIVE_DIRECTORY,
                { recursive: true }
            );

            await rename(
                source,
                destination
            );

            console.log(
                "✅ Ownership file archived successfully"
            );

            console.log(
                "✅ No database modifications performed"
            );

        } finally {

            await client.query(
                "SELECT pg_advisory_unlock(2405, 2)"
            );
        }

    } finally {

        client.release();
    }
}

// ========================================
// COMMAND EXECUTION
// ========================================

async function main(): Promise<void> {

    const args = process.argv.slice(2);

    const fixtureIndex =
        args.indexOf("--fixture-id");

    if (
        fixtureIndex === -1 ||
        !args[fixtureIndex + 1]
    ) {
        throw new Error(
            "Required: --fixture-id <UUID>"
        );
    }

    const fixtureId = args[fixtureIndex + 1];

    const repair = args.includes("--repair");

    await recoverFixtureArchive(
        fixtureId,
        repair
    );
}

try {

    await main();

} catch (error) {

    console.error(
        "❌ Fixture archive recovery failed:",
        error
    );

    process.exitCode = 1;

} finally {

    await pool.end();
}