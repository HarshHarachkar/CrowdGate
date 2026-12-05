import test from "node:test";
import assert from "node:assert/strict";

import { pool } from "../src/database/database.js";

import {
    registerFixtureUser
} from "./helpers/registerFixtureUser.js";

import {
    readFixtureOwnership
} from "../src/database/testFixtureOwnership.js";

test(
    "CrowdGate Real Fixture Registration Integration",
    async (t) => {

        // ====================================
        // TEST 1: CREATE AND REGISTER USER
        // ====================================

        await t.test(
            "Real API user receives persistent fixture ownership",
            async () => {

                const result = await registerFixtureUser();

                // Verify API registration.

                assert.ok(result.user.id);

                assert.equal(
                    result.user.email,
                    result.identity.email
                );

                assert.equal(
                    result.user.role,
                    "ATTENDEE"
                );

                // Verify ownership metadata.

                assert.equal(
                    result.ownership.userId,
                    result.user.id
                );

                assert.equal(
                    result.ownership.email,
                    result.identity.email
                );

                assert.equal(
                    result.ownership.fixtureId,
                    result.identity.fixtureId
                );

                assert.equal(
                    result.ownership.database,
                    "crowdgate_test_db"
                );

                // Verify actual PostgreSQL user.

                const databaseResult =
                    await pool.query<{
                        id: string;
                        email: string;
                        role: string;
                    }>(
                        `
                        SELECT
                            id::TEXT AS id,
                            email,
                            role
                        FROM public.users
                        WHERE id::TEXT = $1
                          AND email = $2
                        `,
                        [
                            result.user.id,
                            result.identity.email
                        ]
                    );

                assert.equal(
                    databaseResult.rows.length,
                    1
                );

                assert.equal(
                    databaseResult.rows[0]?.id,
                    result.user.id
                );

                assert.equal(
                    databaseResult.rows[0]?.role,
                    "ATTENDEE"
                );

                // Read saved ownership JSON.

                const savedOwnership =
                    await readFixtureOwnership(
                        result.identity.fixtureId
                    );

                assert.deepEqual(
                    savedOwnership,
                    result.ownership
                );
            }
        );

    }
);