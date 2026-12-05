import test from "node:test";
import assert from "node:assert/strict";

import express from "express";

import type {
    AddressInfo
} from "node:net";

import {
    AppError
} from "../src/errors/AppError.js";

import {
    errorHandler
} from "../src/middleware/errorHandler.js";

import {
    notFound
} from "../src/middleware/notFound.js";

// ========================================
// CREATE ISOLATED EXPRESS SERVER
// ========================================

async function createTestServer() {

    const app = express();

    app.use(
        express.json({
            limit: "1kb"
        })
    );

    // Normal successful endpoint

    app.get("/success", (_req, res) => {
        res.json({
            success: true
        });
    });

    // Known application error

    app.get("/known-error", () => {

        throw new AppError(
            409,
            "Resource already exists",
            "RESOURCE_CONFLICT"
        );

    });

    // Unexpected application error

    app.get("/unexpected-error", () => {

        throw new Error(
            "Sensitive internal implementation detail"
        );

    });

    // Database-like unexpected error

    app.get("/database-error", () => {

        throw new Error(
            "Database connection password=secret-value"
        );

    });

    // JSON request endpoint

    app.post("/json", (req, res) => {
        res.json({
            success: true,
            received: req.body
        });
    });

    // Unknown endpoint handling

    app.use(notFound);

    // Global error handling

    app.use(errorHandler);

    const server = await new Promise<
        ReturnType<typeof app.listen>
    >((resolve) => {

        const instance = app.listen(
            0,
            "127.0.0.1",
            () => resolve(instance)
        );

    });

    const address =
        server.address() as AddressInfo;

    return {
        baseUrl:
            `http://127.0.0.1:${address.port}`,

        close: () =>
            new Promise<void>((resolve, reject) => {

                server.close((error) => {

                    if (error) {
                        reject(error);
                        return;
                    }

                    resolve();
                });

            })
    };
}

// ========================================
// TEST SUITE
// ========================================

test("CrowdGate Error Handling Tests", async (t) => {

    const server = await createTestServer();

    try {

        // TEST 1

        await t.test(
            "Normal request succeeds",
            async () => {

                const response = await fetch(
                    `${server.baseUrl}/success`
                );

                assert.equal(
                    response.status,
                    200
                );

            }
        );

        // TEST 2

        await t.test(
            "Unknown endpoint returns HTTP 404",
            async () => {

                const response = await fetch(
                    `${server.baseUrl}/unknown`
                );

                const data = await response.json();

                assert.equal(response.status, 404);

                assert.equal(
                    data.code,
                    "ENDPOINT_NOT_FOUND"
                );

            }
        );

        // TEST 3

        await t.test(
            "Known application error returns correct status",
            async () => {

                const response = await fetch(
                    `${server.baseUrl}/known-error`
                );

                const data = await response.json();

                assert.equal(response.status, 409);

                assert.equal(
                    data.code,
                    "RESOURCE_CONFLICT"
                );

            }
        );

        // TEST 4

        await t.test(
            "Unexpected errors return HTTP 500",
            async () => {

                const response = await fetch(
                    `${server.baseUrl}/unexpected-error`
                );

                const data = await response.json();

                assert.equal(response.status, 500);

                assert.equal(
                    data.code,
                    "INTERNAL_SERVER_ERROR"
                );

            }
        );

        // TEST 5

        await t.test(
            "Unexpected errors do not leak internal details",
            async () => {

                const response = await fetch(
                    `${server.baseUrl}/unexpected-error`
                );

                const body = await response.text();

                assert.equal(
                    body.includes(
                        "Sensitive internal implementation detail"
                    ),
                    false
                );

            }
        );

        // TEST 6

        await t.test(
            "Database errors do not expose credentials",
            async () => {

                const response = await fetch(
                    `${server.baseUrl}/database-error`
                );

                const body = await response.text();

                assert.equal(response.status, 500);

                assert.equal(
                    body.includes("secret-value"),
                    false
                );

            }
        );

        // TEST 7

        await t.test(
            "Malformed JSON returns HTTP 400",
            async () => {

                const response = await fetch(
                    `${server.baseUrl}/json`,
                    {
                        method: "POST",

                        headers: {
                            "Content-Type":
                                "application/json"
                        },

                        body: '{"invalid":'
                    }
                );

                const data = await response.json();

                assert.equal(response.status, 400);

                assert.equal(
                    data.code,
                    "INVALID_JSON"
                );

            }
        );

        // TEST 8

        await t.test(
            "Oversized JSON returns HTTP 413",
            async () => {

                const response = await fetch(
                    `${server.baseUrl}/json`,
                    {
                        method: "POST",

                        headers: {
                            "Content-Type":
                                "application/json"
                        },

                        body: JSON.stringify({
                            text: "A".repeat(3000)
                        })
                    }
                );

                const data = await response.json();

                assert.equal(response.status, 413);

                assert.equal(
                    data.code,
                    "PAYLOAD_TOO_LARGE"
                );

            }
        );

        // TEST 9

        await t.test(
            "Known error response uses consistent JSON",
            async () => {

                const response = await fetch(
                    `${server.baseUrl}/known-error`
                );

                const data = await response.json();

                assert.deepEqual(
                    data,
                    {
                        success: false,
                        message: "Resource already exists",
                        code: "RESOURCE_CONFLICT"
                    }
                );

            }
        );

        // TEST 10

        await t.test(
            "Unknown endpoint response uses consistent JSON",
            async () => {

                const response = await fetch(
                    `${server.baseUrl}/another-unknown`
                );

                const data = await response.json();

                assert.deepEqual(
                    data,
                    {
                        success: false,
                        message: "API endpoint not found",
                        code: "ENDPOINT_NOT_FOUND"
                    }
                );

            }
        );

    } finally {

        await server.close();

    }

});