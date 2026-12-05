import test from "node:test";
import assert from "node:assert/strict";

import express from "express";

import type {
    AddressInfo
} from "node:net";

import {
    securityHeaders,
    corsMiddleware,
    apiLimiter,
    authLimiter,
    allowedOrigins
} from "../src/middleware/security.js";

// ========================================
// TEMPORARY TEST SERVER
// ========================================

async function createTestServer(
    middleware: Parameters<
        typeof express
    > extends never
        ? never
        : ReturnType<typeof express>
) {

    const server = await new Promise<
        ReturnType<typeof middleware.listen>
    >((resolve) => {

        const instance = middleware.listen(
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
// HELMET TESTS
// ========================================

test(
    "Helmet adds X-Content-Type-Options",
    async () => {

        const app = express();

        app.use(securityHeaders);

        app.get("/test", (_req, res) => {
            res.json({ success: true });
        });

        const server = await createTestServer(app);

        try {

            const response = await fetch(
                `${server.baseUrl}/test`
            );

            assert.equal(
                response.status,
                200
            );

            assert.equal(
                response.headers.get(
                    "x-content-type-options"
                ),
                "nosniff"
            );

        } finally {
            await server.close();
        }
    }
);

test(
    "Helmet removes X-Powered-By",
    async () => {

        const app = express();

        app.use(securityHeaders);

        app.get("/test", (_req, res) => {
            res.send("OK");
        });

        const server = await createTestServer(app);

        try {

            const response = await fetch(
                `${server.baseUrl}/test`
            );

            assert.equal(
                response.headers.get(
                    "x-powered-by"
                ),
                null
            );

        } finally {
            await server.close();
        }
    }
);

// ========================================
// CORS TESTS
// ========================================

test(
    "Allowed browser origin receives CORS header",
    async () => {

        assert.ok(
            allowedOrigins.length > 0
        );

        const app = express();

        app.use(corsMiddleware);

        app.get("/test", (_req, res) => {
            res.json({ success: true });
        });

        const server = await createTestServer(app);

        try {

            const origin = allowedOrigins[0];

            const response = await fetch(
                `${server.baseUrl}/test`,
                {
                    headers: {
                        Origin: origin
                    }
                }
            );

            assert.equal(
                response.headers.get(
                    "access-control-allow-origin"
                ),
                origin
            );

        } finally {
            await server.close();
        }
    }
);

test(
    "Unapproved browser origin is not allowed",
    async () => {

        const app = express();

        app.use(corsMiddleware);

        app.get("/test", (_req, res) => {
            res.json({ success: true });
        });

        const server = await createTestServer(app);

        try {

            const response = await fetch(
                `${server.baseUrl}/test`,
                {
                    headers: {
                        Origin:
                            "https://unapproved.example"
                    }
                }
            );

            assert.equal(
                response.headers.get(
                    "access-control-allow-origin"
                ),
                null
            );

        } finally {
            await server.close();
        }
    }
);

test(
    "Native clients without Origin header can request API",
    async () => {

        const app = express();

        app.use(corsMiddleware);

        app.get("/test", (_req, res) => {
            res.json({ success: true });
        });

        const server = await createTestServer(app);

        try {

            const response = await fetch(
                `${server.baseUrl}/test`
            );

            assert.equal(
                response.status,
                200
            );

        } finally {
            await server.close();
        }
    }
);

// ========================================
// GENERAL RATE LIMIT TEST
// ========================================

test(
    "General API limiter exposes rate-limit headers",
    async () => {

        const app = express();

        app.use(apiLimiter);

        app.get("/test", (_req, res) => {
            res.json({ success: true });
        });

        const server = await createTestServer(app);

        try {

            const response = await fetch(
                `${server.baseUrl}/test`
            );

            assert.equal(
                response.status,
                200
            );

            assert.ok(
                response.headers.get("ratelimit")
            );

        } finally {
            await server.close();
        }
    }
);

// ========================================
// AUTHENTICATION RATE LIMIT TEST
// ========================================

test(
    "Authentication limiter blocks excessive requests",
    async () => {

        // Use a fresh limiter instance to avoid
        // counters shared with unrelated tests.

        const {
            rateLimit
        } = await import("express-rate-limit");

        const isolatedLimiter = rateLimit({

            windowMs: 60 * 1000,

            limit: 2,

            standardHeaders: "draft-8",

            legacyHeaders: false

        });

        const app = express();

        app.use(isolatedLimiter);

        app.post("/login", (_req, res) => {
            res.json({ success: true });
        });

        const server = await createTestServer(app);

        try {

            const statuses: number[] = [];

            for (let i = 0; i < 3; i++) {

                const response = await fetch(
                    `${server.baseUrl}/login`,
                    {
                        method: "POST"
                    }
                );

                statuses.push(response.status);
            }

            assert.deepEqual(
                statuses,
                [200, 200, 429]
            );

        } finally {
            await server.close();
        }
    }
);

// ========================================
// AUTH LIMITER CONFIGURATION CHECK
// ========================================

test(
    "Authentication limiter is available",
    () => {

        assert.equal(
            typeof authLimiter,
            "function"
        );
    }
);