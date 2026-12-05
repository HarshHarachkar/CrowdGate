import test from "node:test";

import assert from "node:assert/strict";

import { pool } from "../src/database/database.js";

import {
    verifyFixtureDatabase,
    getFixtureTableCounts,
    getKnownFixturePatterns,
    getFixtureRelationships
} from "../src/database/testFixtureInspector.js";

test(
    "CrowdGate Test Fixture Inspector",
    async (t) => {

        // ====================================
        // TEST 1
        // ====================================

        await t.test(
            "Fixture inspector verifies test database",
            async () => {

                await assert.doesNotReject(
                    verifyFixtureDatabase()
                );
            }
        );

        // ====================================
        // TEST 2
        // ====================================

        await t.test(
            "All eight application tables are inspected",
            async () => {

                const tables =
                    await getFixtureTableCounts();

                assert.equal(
                    tables.length,
                    8
                );
            }
        );

        // ====================================
        // TEST 3
        // ====================================

        await t.test(
            "Table counts are valid numbers",
            async () => {

                const tables =
                    await getFixtureTableCounts();

                for (const table of tables) {

                    assert.match(
                        table.records,
                        /^\d+$/
                    );
                }
            }
        );

        // ====================================
        // TEST 4
        // ====================================

        await t.test(
            "Fixture pattern inspection works",
            async () => {

                const patterns =
                    await getKnownFixturePatterns();

                assert.ok(
                    patterns.length >= 1
                );
            }
        );

        // ====================================
        // TEST 5
        // ====================================

        await t.test(
            "Fixture pattern counts are numeric",
            async () => {

                const patterns =
                    await getKnownFixturePatterns();

                for (const pattern of patterns) {

                    assert.match(
                        pattern.records,
                        /^\d+$/
                    );
                }
            }
        );

        // ====================================
        // TEST 6
        // ====================================

        await t.test(
            "Related fixture records can be inspected",
            async () => {

                const relationships =
                    await getFixtureRelationships();

                assert.ok(relationships);

                assert.match(
                    relationships.users,
                    /^\d+$/
                );

                assert.match(
                    relationships.organized_events,
                    /^\d+$/
                );
            }
        );

        // ====================================
        // TEST 7
        // ====================================

        await t.test(
            "Inspector preserves migration history",
            async () => {

                const before =
                    await pool.query<{
                        count: string;
                    }>(
                        `
                        SELECT COUNT(*)::TEXT AS count
                        FROM public.schema_migrations
                        `
                    );

                await getFixtureTableCounts();

                await getKnownFixturePatterns();

                await getFixtureRelationships();

                const after =
                    await pool.query<{
                        count: string;
                    }>(
                        `
                        SELECT COUNT(*)::TEXT AS count
                        FROM public.schema_migrations
                        `
                    );

                assert.equal(
                    before.rows[0]?.count,
                    after.rows[0]?.count
                );
            }
        );

        // ====================================
        // TEST 8
        // ====================================

        await t.test(
            "Inspector reports nonnegative counts",
            async () => {

                const tables =
                    await getFixtureTableCounts();

                for (const table of tables) {

                    assert.ok(
                        Number(table.records) >= 0
                    );
                }
            }
        );

    }
);