import test from "node:test";
import assert from "node:assert/strict";

import {
    apiRoutes,
    openApiDocument
} from "../src/docs/openapi.js";

import {
    responseSchemas,
    gateResponseSchema,
    staffAssignmentResponseSchema,
    categoryResponseSchema,
    gatePermissionResponseSchema,
    ticketQrImageResponse
} from "../src/docs/responseSchemas.js";

type Schema = Record<string, any>;

function operation(method: string, path: string): Schema {
    const pathItem = (openApiDocument.paths as Schema)[path];
    assert.ok(pathItem, `Missing path: ${path}`);
    const result = pathItem[method];
    assert.ok(result, `Missing operation: ${method.toUpperCase()} ${path}`);
    return result as Schema;
}

function successSchema(method: string, path: string, status: string): Schema {
    const response = operation(method, path).responses[status];
    assert.ok(response, `Missing response ${status}: ${method.toUpperCase()} ${path}`);
    return response.content?.["application/json"]?.schema as Schema;
}

test("CrowdGate Final Swagger Response Documentation", async (t) => {
    await t.test("Every documented operation has a response registry entry", () => {
        assert.equal(apiRoutes.length, 27); // 26 public-facing application operations + health
        for (const route of apiRoutes) {
            const key = `${route.method.toUpperCase()} ${route.path}`;
            assert.ok(responseSchemas[key], `Missing detailed response: ${key}`);
        }
    });

    await t.test("Gate creation and listing use the gate record schema", () => {
        assert.deepEqual(
            successSchema("post", "/api/events/{eventId}/gates", "201").properties.gate,
            gateResponseSchema
        );
        assert.deepEqual(
            successSchema("get", "/api/events/{eventId}/gates", "200").properties.gates.items,
            gateResponseSchema
        );
    });

    await t.test("Gate rename and status changes document the gate object", () => {
        for (const path of [
            "/api/events/{eventId}/gates/{gateId}",
            "/api/events/{eventId}/gates/{gateId}/status"
        ]) {
            assert.deepEqual(successSchema("patch", path, "200").properties.gate, gateResponseSchema);
        }
    });

    await t.test("Staff assignment responses include active state", () => {
        assert.equal(staffAssignmentResponseSchema.properties.is_active.type, "boolean");
        assert.deepEqual(
            successSchema("post", "/api/events/{eventId}/staff-assignments", "201").properties.assignment,
            staffAssignmentResponseSchema
        );
        assert.deepEqual(
            successSchema("get", "/api/events/{eventId}/staff-assignments", "200").properties.assignments.items,
            staffAssignmentResponseSchema
        );
    });

    await t.test("Deactivate/reactivate operations document assignment responses", () => {
        for (const suffix of ["deactivate", "reactivate"]) {
            assert.deepEqual(
                successSchema("patch", `/api/events/{eventId}/staff-assignments/{assignmentId}/${suffix}`, "200").properties.assignment,
                staffAssignmentResponseSchema
            );
        }
    });

    await t.test("Category create/list responses have the correct wrapper", () => {
        assert.deepEqual(
            successSchema("post", "/api/events/{eventId}/ticket-categories", "201").properties.category,
            categoryResponseSchema
        );
        assert.deepEqual(
            successSchema("get", "/api/events/{eventId}/ticket-categories", "200").properties.categories.items,
            categoryResponseSchema
        );
    });

    await t.test("Gate permission create/list responses have the correct wrapper", () => {
        assert.deepEqual(
            successSchema("post", "/api/events/{eventId}/gate-permissions", "201").properties.permission,
            gatePermissionResponseSchema
        );
        assert.deepEqual(
            successSchema("get", "/api/events/{eventId}/gate-permissions", "200").properties.permissions.items,
            gatePermissionResponseSchema
        );
    });

    await t.test("Ticket issuance and attendee list document confirmed envelopes", () => {
        assert.ok(successSchema("post", "/api/events/{eventId}/tickets", "201").properties.ticket);
        const list = successSchema("get", "/api/tickets/mine", "200");
        assert.equal(list.properties.tickets.type, "array");
        assert.equal(list.properties.count.type, "integer");
    });

    await t.test("Ticket QR response is binary PNG, not JSON", () => {
        const response = operation("get", "/api/tickets/{ticketId}/qr").responses["200"];
        assert.deepEqual(response, ticketQrImageResponse);
        assert.equal(response.content["image/png"].schema.format, "binary");
        assert.equal(response.content["application/json"], undefined);
        assert.ok(operation("get", "/api/tickets/{ticketId}/qr").responses["409"]);
    });

    await t.test("Health check documents expected response fields", () => {
        const schema = successSchema("get", "/api/health", "200");
        assert.equal(schema.properties.success.const, true);
        assert.equal(schema.properties.message.const, "CrowdGate API is running");
    });

    await t.test("OpenAPI descriptions do not contain internal secret field names", () => {
        const document = JSON.stringify(openApiDocument);
        for (const forbidden of ["password_hash", "token_hash", "token_ciphertext", "token_auth_tag", "JWT_SECRET"]) {
            assert.equal(document.includes(forbidden), false, `Sensitive field appears: ${forbidden}`);
        }
    });
});
