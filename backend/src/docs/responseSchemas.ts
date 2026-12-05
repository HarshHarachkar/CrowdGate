// CrowdGate OpenAPI response schemas.
// Based on the authentication, event, and verification controllers reviewed.

const idField = { type: "string", description: "PostgreSQL BIGINT identifier" };
const successField = { type: "boolean" };
const messageField = { type: "string" };
const dateTimeField = { type: "string", format: "date-time" };

export const userResponseSchema = {
    type: "object",
    required: ["id", "full_name", "email", "role"],
    properties: {
        id: idField,
        full_name: { type: "string" },
        email: { type: "string", format: "email" },
        role: { type: "string", enum: ["ATTENDEE", "STAFF", "ORGANIZER"] }
    }
};

export const eventResponseSchema = {
    type: "object",
    required: ["id", "organizer_id", "title", "description", "venue", "starts_at", "ends_at", "capacity", "status"],
    properties: {
        id: idField,
        organizer_id: idField,
        title: { type: "string" },
        description: { type: ["string", "null"] },
        venue: { type: "string" },
        starts_at: dateTimeField,
        ends_at: dateTimeField,
        capacity: { type: "integer" },
        status: { type: "string", enum: ["DRAFT", "PUBLISHED", "CANCELLED"] }
    }
};

export const verifiedTicketSchema = {
    type: "object",
    required: ["id", "eventId", "categoryId", "gateId", "status"],
    properties: {
        id: idField,
        eventId: idField,
        categoryId: idField,
        gateId: idField,
        status: { type: "string", const: "USED" }
    }
};

export const registrationResponseSchema = {
    type: "object",
    required: ["success", "message", "user"],
    properties: {
        success: { type: "boolean", const: true },
        message: messageField,
        user: userResponseSchema
    }
};

export const loginResponseSchema = {
    type: "object",
    required: ["success", "message", "accessToken", "tokenType", "expiresIn", "user"],
    properties: {
        success: { type: "boolean", const: true },
        message: messageField,
        accessToken: { type: "string", description: "15-minute JWT access token" },
        tokenType: { type: "string", const: "Bearer" },
        expiresIn: { type: "integer", const: 900 },
        user: userResponseSchema
    }
};

export const profileResponseSchema = {
    type: "object",
    required: ["success", "message", "user"],
    properties: { success: successField, message: messageField, user: userResponseSchema }
};

export const singleEventResponseSchema = {
    type: "object",
    required: ["success", "message", "event"],
    properties: { success: successField, message: messageField, event: eventResponseSchema }
};

export const eventListResponseSchema = {
    type: "object",
    required: ["success", "message", "count", "events"],
    properties: {
        success: successField,
        message: messageField,
        count: { type: "integer", minimum: 0 },
        events: { type: "array", items: eventResponseSchema }
    }
};

export const approvedVerificationSchema = {
    type: "object",
    required: ["success", "decision", "message", "ticket"],
    properties: {
        success: { type: "boolean", const: true },
        decision: { type: "string", const: "APPROVED" },
        message: { type: "string", const: "Entry approved" },
        ticket: verifiedTicketSchema
    }
};

export const deniedVerificationSchema = {
    type: "object",
    required: ["success", "decision", "code", "message"],
    properties: {
        success: { type: "boolean", const: false },
        decision: { type: "string", const: "DENIED" },
        code: {
            type: "string",
            enum: ["INVALID_TICKET", "ALREADY_USED", "TICKET_CANCELLED", "EVENT_NOT_ACTIVE", "GATE_NOT_AUTHORIZED"]
        },
        message: messageField
    }
};

export const verificationResponseSchema = {
    oneOf: [approvedVerificationSchema, deniedVerificationSchema]
};

// ========================================
// GATES, ASSIGNMENTS, CATEGORIES, PERMISSIONS
// ========================================

export const gateResponseSchema = {
    type: "object",
    required: ["id", "event_id", "name", "is_active"],
    properties: {
        id: idField,
        event_id: idField,
        name: { type: "string" },
        is_active: { type: "boolean" }
    }
};

export const staffAssignmentResponseSchema = {
    type: "object",
    required: ["id", "staff_id", "event_id", "gate_id", "is_active"],
    properties: {
        id: idField,
        staff_id: idField,
        event_id: idField,
        gate_id: idField,
        is_active: { type: "boolean" }
    }
};

export const categoryResponseSchema = {
    type: "object",
    required: ["id", "event_id", "name", "quota"],
    properties: {
        id: idField,
        event_id: idField,
        name: { type: "string" },
        quota: { type: "integer", minimum: 1 }
    }
};

export const gatePermissionResponseSchema = {
    type: "object",
    required: ["id", "event_id", "category_id", "gate_id"],
    properties: {
        id: idField,
        event_id: idField,
        category_id: idField,
        gate_id: idField
    }
};

// The ticket service/repository output has not yet been provided.
// Document the confirmed response envelope without inventing fields
// or falsely implying the service strips internal token fields.
export const issuedTicketResponseSchema = {
    type: "object",
    description: "Ticket object returned by the issuance service. Its detailed fields must be verified against the service/repository before declaring a stable contract. Do not expose QR secrets or internal storage fields.",
    additionalProperties: true
};

export const attendeeTicketResponseSchema = {
    type: "object",
    description: "Attendee ticket object returned by the retrieval service. Exact properties require reviewing the underlying service/repository.",
    additionalProperties: true
};

function singleResourceResponse(key: string, schema: object) {
    return {
        type: "object",
        required: ["success", "message", key],
        properties: {
            success: { type: "boolean", const: true },
            message: messageField,
            [key]: schema
        }
    };
}

function listResourceResponse(key: string, schema: object) {
    return {
        type: "object",
        required: ["success", "message", "count", key],
        properties: {
            success: { type: "boolean", const: true },
            message: messageField,
            count: { type: "integer", minimum: 0 },
            [key]: { type: "array", items: schema }
        }
    };
}

export const singleGateResponseSchema = singleResourceResponse("gate", gateResponseSchema);
export const gateListResponseSchema = listResourceResponse("gates", gateResponseSchema);
export const singleAssignmentResponseSchema = singleResourceResponse("assignment", staffAssignmentResponseSchema);
export const assignmentListResponseSchema = listResourceResponse("assignments", staffAssignmentResponseSchema);
export const singleCategoryResponseSchema = singleResourceResponse("category", categoryResponseSchema);
export const categoryListResponseSchema = listResourceResponse("categories", categoryResponseSchema);
export const singlePermissionResponseSchema = singleResourceResponse("permission", gatePermissionResponseSchema);
export const permissionListResponseSchema = listResourceResponse("permissions", gatePermissionResponseSchema);
export const ticketIssuanceResponseSchema = singleResourceResponse("ticket", issuedTicketResponseSchema);
export const attendeeTicketListResponseSchema = listResourceResponse("tickets", attendeeTicketResponseSchema);
export const healthResponseSchema = {
    type: "object",
    required: ["success", "message"],
    properties: {
        success: { type: "boolean", const: true },
        message: { type: "string", const: "CrowdGate API is running" }
    }
};

function jsonResponse(description: string, schema: object) {
    return {
        description,
        content: { "application/json": { schema } }
    };
}

// Confirmed from ticketRetrieval.controller.ts: image/png, not JSON.
export const ticketQrImageResponse = {
    description: "PNG QR image. Cache-Control: no-store, private. Contains a ticket credential; never log or cache it.",
    headers: {
        "Cache-Control": {
            description: "Prevents storing the QR image",
            schema: { type: "string", example: "no-store, private" }
        }
    },
    content: {
        "image/png": {
            schema: { type: "string", format: "binary" }
        }
    }
};

// Response wrappers/statuses are grounded in the uploaded controllers.
// Data-record properties for ticket issuance/retrieval remain conservative
// until their service/repository implementations can be checked.
export const responseSchemas: Record<string, Record<string, unknown>> = {
    "POST /api/auth/register": { "201": jsonResponse("User registered successfully", registrationResponseSchema) },
    "POST /api/auth/login": { "200": jsonResponse("Login successful", loginResponseSchema) },
    "GET /api/auth/me": { "200": jsonResponse("Profile fetched successfully", profileResponseSchema) },
    "POST /api/events": { "201": jsonResponse("Event created successfully", singleEventResponseSchema) },
    "GET /api/events": { "200": jsonResponse("Events fetched successfully", eventListResponseSchema) },
    "GET /api/events/mine": { "200": jsonResponse("Organizer events fetched successfully", eventListResponseSchema) },
    "GET /api/events/{id}": { "200": jsonResponse("Event fetched successfully", singleEventResponseSchema) },
    "PATCH /api/events/{id}": { "200": jsonResponse("Event updated successfully", singleEventResponseSchema) },
    "PATCH /api/events/{id}/publish": { "200": jsonResponse("Event published successfully", singleEventResponseSchema) },
    "PATCH /api/events/{id}/cancel": { "200": jsonResponse("Event cancelled successfully", singleEventResponseSchema) },

    "POST /api/events/{eventId}/gates": { "201": jsonResponse("Gate created successfully", singleGateResponseSchema) },
    "GET /api/events/{eventId}/gates": { "200": jsonResponse("Gates fetched successfully", gateListResponseSchema) },
    "PATCH /api/events/{eventId}/gates/{gateId}": { "200": jsonResponse("Gate renamed successfully", singleGateResponseSchema) },
    "PATCH /api/events/{eventId}/gates/{gateId}/status": { "200": jsonResponse("Gate status updated successfully", singleGateResponseSchema) },

    "POST /api/events/{eventId}/staff-assignments": { "201": jsonResponse("Staff assigned successfully", singleAssignmentResponseSchema) },
    "GET /api/events/{eventId}/staff-assignments": { "200": jsonResponse("Staff assignments fetched successfully", assignmentListResponseSchema) },
    "PATCH /api/events/{eventId}/staff-assignments/{assignmentId}/deactivate": { "200": jsonResponse("Staff assignment deactivated successfully", singleAssignmentResponseSchema) },
    "PATCH /api/events/{eventId}/staff-assignments/{assignmentId}/reactivate": { "200": jsonResponse("Staff assignment reactivated successfully", singleAssignmentResponseSchema) },

    "POST /api/events/{eventId}/ticket-categories": { "201": jsonResponse("Ticket category created successfully", singleCategoryResponseSchema) },
    "GET /api/events/{eventId}/ticket-categories": { "200": jsonResponse("Categories fetched successfully", categoryListResponseSchema) },
    "POST /api/events/{eventId}/gate-permissions": { "201": jsonResponse("Gate permission created successfully", singlePermissionResponseSchema) },
    "GET /api/events/{eventId}/gate-permissions": { "200": jsonResponse("Gate permissions fetched successfully", permissionListResponseSchema) },

    "POST /api/events/{eventId}/tickets": { "201": jsonResponse("Ticket issued successfully", ticketIssuanceResponseSchema) },
    "GET /api/tickets/mine": { "200": jsonResponse("Tickets fetched successfully", attendeeTicketListResponseSchema) },
    "GET /api/tickets/{ticketId}/qr": { "200": ticketQrImageResponse, "409": jsonResponse("QR unavailable for this ticket", { type: "object", required: ["success", "message"], properties: { success: { type: "boolean", const: false }, message: { type: "string" } } }) },
    "POST /api/tickets/verify": { "200": jsonResponse("Verification completed: APPROVED or DENIED", verificationResponseSchema) },
    "GET /api/health": { "200": jsonResponse("API health check", healthResponseSchema) }
};

export function getDocumentedResponses(method: string, path: string): Record<string, unknown> {
    return responseSchemas[`${method.toUpperCase()} ${path}`] ?? {};
}
