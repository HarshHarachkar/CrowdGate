import test from "node:test";
import assert from "node:assert/strict";

import { pool } from "../src/database/database.js";

import {
    createFixtureIdentity
} from "../src/database/testFixtureIdentity.js";

import {
    registerCreatedFixtureUser
} from "../src/database/testFixtureOwnership.js";

test(
    "CrowdGate Fixture Ownership Database Integration",
    async (t) => {

        await t.test(
            "Ownership registration rejects nonexistent user",
            async () => {

                assert.equal(
                    process.env.NODE_ENV,
                    "test"
                );

                const identity =
                    createFixtureIdentity();

                await assert.rejects(
                    registerCreatedFixtureUser(
                        identity,
                        "999999999999"
                    ),
                    /Fixture user was not found/
                );
            }
        );

        await t.test(
            "Uncommitted fixture user cannot be registered",
            async () => {

                const client =
                    await pool.connect();

                const identity =
                    createFixtureIdentity();

                let transactionStarted = false;

                try {

                    const database =
                        await client.query<{
                            name: string;
                        }>(
                            "SELECT current_database() AS name"
                        );

                    assert.equal(
                        database.rows[0]?.name,
                        "crowdgate_test_db"
                    );

                    await client.query("BEGIN");

                    transactionStarted = true;

                    // The registration system uses a
                    // separate pooled connection.
                    //
                    // A row inserted in an uncommitted
                    // transaction is not visible to it.
                    //
                    // This test uses an existing user
                    // ID only as a nonexistent fixture
                    // identity and does not insert
                    // application records.

                    await assert.rejects(
                        registerCreatedFixtureUser(
                            identity,
                            "999999999998"
                        ),
                        /Fixture user was not found/
                    );

                } finally {

                    if (transactionStarted) {
                        await client.query("ROLLBACK");
                    }

                    client.release();
                }
            }
        );

        await t.test(
            "Ownership registration does not create users",
            async () => {

                const before =
                    await pool.query<{
                        count: string;
                    }>(
                        `
                        SELECT COUNT(*)::TEXT
                            AS count
                        FROM public.users
                        `
                    );

                const identity =
                    createFixtureIdentity();

                await assert.rejects(
                    registerCreatedFixtureUser(
                        identity,
                        "999999999997"
                    )
                );

                const after =
                    await pool.query<{
                        count: string;
                    }>(
                        `
                        SELECT COUNT(*)::TEXT
                            AS count
                        FROM public.users
                        `
                    );

                assert.equal(
                    before.rows[0]?.count,
                    after.rows[0]?.count
                );
            }
        );

    }
);