import test from "node:test";
import assert from "node:assert/strict";

import {
    apiRoutes,
    openApiDocument
} from "../src/docs/openapi.js";

import {
    registrationResponseSchema,
    loginResponseSchema,
    eventListResponseSchema,
    verificationResponseSchema
} from "../src/docs/responseSchemas.js";

// ========================================
// OPENAPI FOUNDATION TESTS
// ========================================

test(
    "CrowdGate OpenAPI Documentation Tests",
    async (t) => {

        await t.test(
            "OpenAPI version is 3.1",
            () => {

                assert.equal(
                    openApiDocument.openapi,
                    "3.1.0"
                );
            }
        );

        await t.test(
            "API title is CrowdGate",
            () => {

                assert.equal(
                    openApiDocument.info.title,
                    "CrowdGate API"
                );
            }
        );

        await t.test(
            "JWT Bearer authentication is configured",
            () => {

                assert.deepEqual(
                    openApiDocument.components
                        .securitySchemes
                        .bearerAuth.type,
                    "http"
                );

                assert.equal(
                    openApiDocument.components
                        .securitySchemes
                        .bearerAuth.scheme,
                    "bearer"
                );
            }
        );

        await t.test(
            "All 26 application endpoints are listed",
            () => {

                const applicationRoutes =
                    apiRoutes.filter(
                        (route) =>
                            route.path !== "/api/health"
                    );

                assert.equal(
                    applicationRoutes.length,
                    26
                );

                for (const route of applicationRoutes) {

                    const path =
                        openApiDocument.paths[route.path];

                    assert.ok(
                        path,
                        `Missing path: ${route.path}`
                    );

                    assert.ok(
                        path[route.method],
                        `Missing ${route.method.toUpperCase()} ${route.path}`
                    );
                }
            }
        );

        await t.test(
            "Temporary organizer test route is excluded",
            () => {

                assert.equal(
                    openApiDocument.paths[
                        "/api/auth/organizer-test"
                    ],
                    undefined
                );
            }
        );

        await t.test(
            "Protected routes declare JWT authentication",
            () => {

                for (const route of apiRoutes) {

                    if (!route.protected) {
                        continue;
                    }

                    const operation =
                        openApiDocument.paths[route.path][
                            route.method
                        ] as {
                            security?: Array<
                                Record<string, string[]>
                            >;
                        };

                    assert.deepEqual(
                        operation.security,
                        [{
                            bearerAuth: []
                        }]
                    );
                }
            }
        );

        await t.test(
            "QR verification documents denial decisions",
            () => {

                const operation =
                    openApiDocument.paths[
                        "/api/tickets/verify"
                    ].post as {
                        responses: Record<
                            string,
                            {
                                description: string;
                            }
                        >;
                    };

                assert.match(
                    operation.responses["200"].description,
                    /APPROVED.*DENIED/
                );
            }
        );

        await t.test(
            "OpenAPI document does not expose JWT secrets",
            () => {

                const documentText =
                    JSON.stringify(openApiDocument);

                assert.equal(
                    documentText.includes(
                        "JWT_SECRET"
                    ),
                    false
                );

                assert.equal(
                    documentText.includes(
                        "password_hash"
                    ),
                    false
                );
            }
        );
        // ========================================
// TEST 9: REGISTER REQUEST BODY
// ========================================

await t.test(
    "Registration request schema is documented",
    () => {

        const operation =
            openApiDocument.paths[
                "/api/auth/register"
            ].post as any;

        const schema =
            operation.requestBody
                .content["application/json"]
                .schema;

        assert.deepEqual(
            schema.required,
            ["fullName", "email", "password"]
        );

        assert.equal(
            schema.properties.password.minLength,
            12
        );

        assert.equal(
            schema.properties.password.maxLength,
            128
        );

        assert.equal(
            schema.additionalProperties,
            false
        );
    }
);

// ========================================
// TEST 10: EVENT CREATION
// ========================================

await t.test(
    "Event creation schema includes capacity rules",
    () => {

        const operation =
            openApiDocument.paths[
                "/api/events"
            ].post as any;

        const schema =
            operation.requestBody
                .content["application/json"]
                .schema;

        assert.equal(
            schema.properties.capacity.minimum,
            1
        );

        assert.equal(
            schema.properties.capacity.maximum,
            100000
        );

        assert.ok(
            schema.required.includes("startsAt")
        );

        assert.ok(
            schema.required.includes("endsAt")
        );
    }
);

// ========================================
// TEST 11: EVENT UPDATES
// ========================================

await t.test(
    "Event update accepts partial changes",
    () => {

        const operation =
            openApiDocument.paths[
                "/api/events/{id}"
            ].patch as any;

        const schema =
            operation.requestBody
                .content["application/json"]
                .schema;

        assert.equal(
            schema.minProperties,
            1
        );

        assert.equal(
            schema.additionalProperties,
            false
        );
    }
);

// ========================================
// TEST 12: GATE STATUS
// ========================================

await t.test(
    "Gate status requires boolean",
    () => {

        const operation =
            openApiDocument.paths[
                "/api/events/{eventId}/gates/{gateId}/status"
            ].patch as any;

        const schema =
            operation.requestBody
                .content["application/json"]
                .schema;

        assert.equal(
            schema.properties.isActive.type,
            "boolean"
        );

        assert.deepEqual(
            schema.required,
            ["isActive"]
        );
    }
);

// ========================================
// TEST 13: TICKET CATEGORY QUOTA
// ========================================

await t.test(
    "Ticket category quota constraints are documented",
    () => {

        const operation =
            openApiDocument.paths[
                "/api/events/{eventId}/ticket-categories"
            ].post as any;

        const schema =
            operation.requestBody
                .content["application/json"]
                .schema;

        assert.equal(
            schema.properties.quota.type,
            "integer"
        );

        assert.equal(
            schema.properties.quota.minimum,
            1
        );
    }
);

// ========================================
// TEST 14: QR VERIFICATION
// ========================================

await t.test(
    "QR verification requires a 64-character token",
    () => {

        const operation =
            openApiDocument.paths[
                "/api/tickets/verify"
            ].post as any;

        const schema =
            operation.requestBody
                .content["application/json"]
                .schema;

        assert.equal(
            schema.properties.token.minLength,
            64
        );

        assert.equal(
            schema.properties.token.maxLength,
            64
        );

        assert.equal(
            schema.properties.token.pattern,
            "^[0-9a-fA-F]{64}$"
        );
    }
);

// ========================================
// TEST 15: REQUEST BODY COVERAGE
// ========================================

await t.test(
    "All 12 JSON-body endpoints have request schemas",
    () => {

        const bodyRoutes = apiRoutes.filter(
            (route) =>
                route.method === "post" ||
                (
                    route.method === "patch" &&
                    !route.path.endsWith("/publish") &&
                    !route.path.endsWith("/cancel") &&
                    !route.path.endsWith("/deactivate") &&
                    !route.path.endsWith("/reactivate")
                )
        );

        assert.equal(
            bodyRoutes.length,
            12
        );

        for (const route of bodyRoutes) {

            const operation =
                openApiDocument.paths[route.path][
                    route.method
                ] as {
                    requestBody?: unknown;
                };

            assert.ok(
                operation.requestBody,
                `Missing request body: ${route.method.toUpperCase()} ${route.path}`
            );
        }
    }
);
// ========================================
// TEST 16: REGISTRATION RESPONSE
// ========================================

await t.test(
    "Registration response includes public user data",
    () => {

        const properties =
            registrationResponseSchema.properties;

        assert.ok(properties.user);

        assert.equal(
            "password_hash" in
                properties.user.properties,
            false
        );
    }
);

// ========================================
// TEST 17: LOGIN RESPONSE
// ========================================

await t.test(
    "Login response documents JWT expiration",
    () => {

        assert.equal(
            loginResponseSchema
                .properties
                .expiresIn
                .const,
            900
        );

        assert.equal(
            loginResponseSchema
                .properties
                .tokenType
                .const,
            "Bearer"
        );
    }
);

// ========================================
// TEST 18: EVENT LIST RESPONSE
// ========================================

await t.test(
    "Event list response includes event array",
    () => {

        assert.equal(
            eventListResponseSchema
                .properties
                .events
                .type,
            "array"
        );

        assert.equal(
            eventListResponseSchema
                .properties
                .count
                .type,
            "integer"
        );
    }
);

// ========================================
// TEST 19: QR VERIFICATION RESPONSE
// ========================================

await t.test(
    "QR verification documents approved and denied responses",
    () => {

        assert.equal(
            verificationResponseSchema.oneOf.length,
            2
        );

        assert.equal(
            verificationResponseSchema
                .oneOf[0]
                .properties
                .decision
                .const,
            "APPROVED"
        );

        assert.equal(
            verificationResponseSchema
                .oneOf[1]
                .properties
                .decision
                .const,
            "DENIED"
        );
    }
);

// ========================================
// TEST 20: LOGIN ENDPOINT INTEGRATION
// ========================================

await t.test(
    "OpenAPI login endpoint uses detailed response",
    () => {

        const operation =
            openApiDocument.paths[
                "/api/auth/login"
            ].post as any;

        const schema =
            operation.responses["200"]
                .content["application/json"]
                .schema;

        assert.deepEqual(
            schema,
            loginResponseSchema
        );
    }
);

// ========================================
// TEST 21: VERIFICATION ENDPOINT INTEGRATION
// ========================================

await t.test(
    "OpenAPI verification endpoint uses oneOf schema",
    () => {

        const operation =
            openApiDocument.paths[
                "/api/tickets/verify"
            ].post as any;

        const schema =
            operation.responses["200"]
                .content["application/json"]
                .schema;

        assert.equal(
            schema.oneOf.length,
            2
        );
    }
);

    }
);