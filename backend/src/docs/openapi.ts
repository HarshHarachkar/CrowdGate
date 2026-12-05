import { getDocumentedResponses } from "./responseSchemas.js";
// ========================================
// CROWDGATE OPENAPI DOCUMENTATION
// ========================================
type HttpMethod = "get" | "post" | "patch";
type ApiTag =
    | "Authentication"
    | "Events"
    | "Gates"
    | "Staff Assignments"
    | "Ticket Categories"
    | "Gate Permissions"
    | "Ticket Issuance"
    | "Attendee Tickets"
    | "QR Verification"
    | "System";
interface RouteDefinition {
    method: HttpMethod;
    path: string;
    tag: ApiTag;
    summary: string;
    protected?: boolean;
    role?: "ATTENDEE" | "STAFF" | "ORGANIZER";
}
// ========================================
// REGISTERED API OPERATIONS
// ========================================
export const apiRoutes: RouteDefinition[] = [
    // AUTHENTICATION
    {
        method: "post",
        path: "/api/auth/register",
        tag: "Authentication",
        summary: "Register a new attendee"
    },
    {
        method: "post",
        path: "/api/auth/login",
        tag: "Authentication",
        summary: "Login and obtain an access token"
    },
    {
        method: "get",
        path: "/api/auth/me",
        tag: "Authentication",
        summary: "Get authenticated user profile",
        protected: true
    },
    // EVENTS
    {
        method: "get",
        path: "/api/events",
        tag: "Events",
        summary: "List published events"
    },
    {
        method: "get",
        path: "/api/events/mine",
        tag: "Events",
        summary: "List organizer's events",
        protected: true,
        role: "ORGANIZER"
    },
    {
        method: "get",
        path: "/api/events/{id}",
        tag: "Events",
        summary: "Get published event details"
    },
    {
        method: "post",
        path: "/api/events",
        tag: "Events",
        summary: "Create an event",
        protected: true,
        role: "ORGANIZER"
    },
    {
        method: "patch",
        path: "/api/events/{id}",
        tag: "Events",
        summary: "Update a draft event",
        protected: true,
        role: "ORGANIZER"
    },
    {
        method: "patch",
        path: "/api/events/{id}/publish",
        tag: "Events",
        summary: "Publish a draft event",
        protected: true,
        role: "ORGANIZER"
    },
    {
        method: "patch",
        path: "/api/events/{id}/cancel",
        tag: "Events",
        summary: "Cancel an event",
        protected: true,
        role: "ORGANIZER"
    },
    // GATES
    {
        method: "post",
        path: "/api/events/{eventId}/gates",
        tag: "Gates",
        summary: "Create an event gate",
        protected: true,
        role: "ORGANIZER"
    },
    {
        method: "get",
        path: "/api/events/{eventId}/gates",
        tag: "Gates",
        summary: "List event gates",
        protected: true,
        role: "ORGANIZER"
    },
    {
        method: "patch",
        path: "/api/events/{eventId}/gates/{gateId}",
        tag: "Gates",
        summary: "Rename an event gate",
        protected: true,
        role: "ORGANIZER"
    },
    {
        method: "patch",
        path: "/api/events/{eventId}/gates/{gateId}/status",
        tag: "Gates",
        summary: "Enable or disable a gate",
        protected: true,
        role: "ORGANIZER"
    },
    // STAFF ASSIGNMENTS
    {
        method: "post",
        path: "/api/events/{eventId}/staff-assignments",
        tag: "Staff Assignments",
        summary: "Assign staff to an event gate",
        protected: true,
        role: "ORGANIZER"
    },
    {
        method: "get",
        path: "/api/events/{eventId}/staff-assignments",
        tag: "Staff Assignments",
        summary: "List staff assignments",
        protected: true,
        role: "ORGANIZER"
    },
    {
        method: "patch",
        path:
            "/api/events/{eventId}/staff-assignments/{assignmentId}/deactivate",
        tag: "Staff Assignments",
        summary: "Deactivate a staff assignment",
        protected: true,
        role: "ORGANIZER"
    },
    {
        method: "patch",
        path:
            "/api/events/{eventId}/staff-assignments/{assignmentId}/reactivate",
        tag: "Staff Assignments",
        summary: "Reactivate a staff assignment",
        protected: true,
        role: "ORGANIZER"
    },
    // TICKET CATEGORIES
    {
        method: "post",
        path: "/api/events/{eventId}/ticket-categories",
        tag: "Ticket Categories",
        summary: "Create a ticket category",
        protected: true,
        role: "ORGANIZER"
    },
    {
        method: "get",
        path: "/api/events/{eventId}/ticket-categories",
        tag: "Ticket Categories",
        summary: "List ticket categories",
        protected: true,
        role: "ORGANIZER"
    },
    // GATE PERMISSIONS
    {
        method: "post",
        path: "/api/events/{eventId}/gate-permissions",
        tag: "Gate Permissions",
        summary: "Create ticket category gate permission",
        protected: true,
        role: "ORGANIZER"
    },
    {
        method: "get",
        path: "/api/events/{eventId}/gate-permissions",
        tag: "Gate Permissions",
        summary: "List gate permissions",
        protected: true,
        role: "ORGANIZER"
    },
    // TICKET ISSUANCE
    {
        method: "post",
        path: "/api/events/{eventId}/tickets",
        tag: "Ticket Issuance",
        summary: "Issue an attendee ticket",
        protected: true,
        role: "ORGANIZER"
    },
    // ATTENDEE TICKETS
    {
        method: "get",
        path: "/api/tickets/mine",
        tag: "Attendee Tickets",
        summary: "List authenticated attendee's tickets",
        protected: true,
        role: "ATTENDEE"
    },
    {
        method: "get",
        path: "/api/tickets/{ticketId}/qr",
        tag: "Attendee Tickets",
        summary: "Retrieve attendee ticket QR",
        protected: true,
        role: "ATTENDEE"
    },
    // QR VERIFICATION
    {
        method: "post",
        path: "/api/tickets/verify",
        tag: "QR Verification",
        summary: "Verify and redeem a ticket",
        protected: true,
        role: "STAFF"
    },
    // SYSTEM
    {
        method: "get",
        path: "/api/health",
        tag: "System",
        summary: "Check API health"
    }
];
// ========================================
// REUSABLE RESPONSE SCHEMAS
// ========================================
const jsonResponse = {
    description: "Request completed",
    content: {
        "application/json": {
            schema: {
                type: "object"
            }
        }
    }
};
const errorResponse = {
    description: "Request failed",
    content: {
        "application/json": {
            schema: {
                type: "object",
                properties: {
                    success: {
                        type: "boolean",
                        const: false
                    },
                    message: {
                        type: "string"
                    }
                }
            }
        }
    }
};
// ========================================
// PATH PARAMETER GENERATOR
// ========================================
function getPathParameters(path: string) {
    const matches = [
        ...path.matchAll(/\{([^}]+)\}/g)
    ];
    return matches.map((match) => ({
        name: match[1],
        in: "path",
        required: true,
        schema: {
            type: "string",
            pattern: "^[1-9][0-9]*$"
        },
        description:
            "Positive PostgreSQL BIGINT identifier"
    }));
}
// ========================================
// REUSABLE OPENAPI REQUEST SCHEMAS
// ========================================
const idSchema = {
    type: "string",
    pattern: "^[1-9][0-9]*$",
    maxLength: 19,
    description:
        "Positive PostgreSQL BIGINT identifier, maximum 9223372036854775807"
};
const passwordSchema = {
    type: "string",
    minLength: 12,
    maxLength: 128,
    format: "password",
    writeOnly: true
};
const eventProperties = {
    title: {
        type: "string",
        minLength: 3,
        maxLength: 150
    },
    description: {
        type: "string",
        maxLength: 2000
    },
    venue: {
        type: "string",
        minLength: 3,
        maxLength: 255
    },
    startsAt: {
        type: "string",
        format: "date-time",
        description: "ISO 8601 date-time with timezone offset"
    },
    endsAt: {
        type: "string",
        format: "date-time",
        description:
            "ISO 8601 date-time with timezone offset; must be later than startsAt"
    },
    capacity: {
        type: "integer",
        minimum: 1,
        maximum: 100000
    }
};
// ========================================
// REQUEST BODY SCHEMAS
// ========================================
const requestSchemas: Record<
    string,
    Record<string, unknown>
> = {
    // ====================================
    // AUTHENTICATION
    // ====================================
    "POST /api/auth/register": {
        type: "object",
        required: [
            "fullName",
            "email",
            "password"
        ],
        additionalProperties: false,
        properties: {
            fullName: {
                type: "string",
                minLength: 2,
                maxLength: 100
            },
            email: {
                type: "string",
                format: "email"
            },
            password: passwordSchema
        }
    },
    "POST /api/auth/login": {
        type: "object",
        required: [
            "email",
            "password"
        ],
        additionalProperties: false,
        properties: {
            email: {
                type: "string",
                format: "email"
            },
            password: {
                type: "string",
                minLength: 1,
                maxLength: 128,
                format: "password",
                writeOnly: true
            }
        }
    },
    // ====================================
    // EVENTS
    // ====================================
    "POST /api/events": {
        type: "object",
        required: [
            "title",
            "venue",
            "startsAt",
            "endsAt",
            "capacity"
        ],
        additionalProperties: false,
        properties: eventProperties
    },
    "PATCH /api/events/{id}": {
        type: "object",
        minProperties: 1,
        additionalProperties: false,
        properties: {
            ...eventProperties,
            description: {
                type: [
                    "string",
                    "null"
                ],
                maxLength: 2000
            }
        }
    },
    // ====================================
    // GATES
    // ====================================
    "POST /api/events/{eventId}/gates": {
        type: "object",
        required: ["name"],
        additionalProperties: false,
        properties: {
            name: {
                type: "string",
                minLength: 3,
                maxLength: 50
            }
        }
    },
    "PATCH /api/events/{eventId}/gates/{gateId}": {
        type: "object",
        required: ["name"],
        additionalProperties: false,
        properties: {
            name: {
                type: "string",
                minLength: 3,
                maxLength: 50
            }
        }
    },
    "PATCH /api/events/{eventId}/gates/{gateId}/status": {
        type: "object",
        required: ["isActive"],
        additionalProperties: false,
        properties: {
            isActive: {
                type: "boolean"
            }
        }
    },
    // ====================================
    // STAFF ASSIGNMENTS
    // ====================================
    "POST /api/events/{eventId}/staff-assignments": {
        type: "object",
        required: [
            "staffId",
            "gateId"
        ],
        additionalProperties: false,
        properties: {
            staffId: idSchema,
            gateId: idSchema
        }
    },
    // ====================================
    // TICKET CATEGORIES
    // ====================================
    "POST /api/events/{eventId}/ticket-categories": {
        type: "object",
        required: [
            "name",
            "quota"
        ],
        additionalProperties: false,
        properties: {
            name: {
                type: "string",
                minLength: 2,
                maxLength: 50
            },
            quota: {
                type: "integer",
                minimum: 1,
                maximum: 100000
            }
        }
    },
    // ====================================
    // GATE PERMISSIONS
    // ====================================
    "POST /api/events/{eventId}/gate-permissions": {
        type: "object",
        required: [
            "categoryId",
            "gateId"
        ],
        additionalProperties: false,
        properties: {
            categoryId: idSchema,
            gateId: idSchema
        }
    },
    // ====================================
    // TICKET ISSUANCE
    // ====================================
    "POST /api/events/{eventId}/tickets": {
        type: "object",
        required: [
            "attendeeId",
            "categoryId"
        ],
        additionalProperties: false,
        properties: {
            attendeeId: idSchema,
            categoryId: idSchema
        }
    },
    // ====================================
    // QR VERIFICATION
    // ====================================
    "POST /api/tickets/verify": {
        type: "object",
        required: [
            "token",
            "gateId"
        ],
        additionalProperties: false,
        properties: {
            token: {
                type: "string",
                pattern: "^[0-9a-fA-F]{64}$",
                minLength: 64,
                maxLength: 64,
                description:
                    "64-character hexadecimal QR token. Treat as a credential."
            },
            gateId: idSchema
        }
    }
};
// ========================================
// REQUEST BODY GENERATOR
// ========================================
function getRequestBody(
    method: HttpMethod,
    path: string
) {
    const key =
        `${method.toUpperCase()} ${path}`;
    const schema = requestSchemas[key];
    if (!schema) {
        return undefined;
    }
    return {
        required: true,
        content: {
            "application/json": {
                schema
            }
        }
    };
}
// ========================================
// GENERATE OPENAPI PATHS
// ========================================
function generatePaths() {
    const paths: Record<
        string,
        Record<string, unknown>
    > = {};
    for (const route of apiRoutes) {
        if (!paths[route.path]) {
            paths[route.path] = {};
        }
        const successStatus =
            route.method === "post" &&
            route.path !== "/api/auth/login" &&
            route.path !== "/api/tickets/verify"
                ? "201"
                : "200";
     const responses: Record<
    string,
    unknown
> = {
    [successStatus]: jsonResponse,
    "400": errorResponse,
    "404": errorResponse
};
        if (route.protected) {
            responses["401"] = errorResponse;
        }
        if (route.role) {
            responses["403"] = errorResponse;
        }
        if (route.method !== "get") {
            responses["409"] = errorResponse;
        }
        // Apply endpoint-specific responses while retaining generic fallbacks.
        Object.assign(responses, getDocumentedResponses(route.method, route.path));

        paths[route.path][route.method] = {
    tags: [route.tag],
    summary: route.summary,
    ...(route.role
        ? {
            description:
                `Requires ${route.role} role.`
        }
        : {}),
    ...(route.protected
        ? {
            security: [
                {
                    bearerAuth: []
                }
            ]
        }
        : {}),
    ...(route.path.includes("{")
        ? {
            parameters:
                getPathParameters(route.path)
        }
        : {}),
    // ====================================
    // JSON REQUEST BODY
    // ====================================
    ...(getRequestBody(
        route.method,
        route.path
    )
        ? {
            requestBody: getRequestBody(
                route.method,
                route.path
            )
        }
        : {}),
    responses
};
    }
    return paths;
}
// ========================================
// OPENAPI 3.1 DOCUMENT
// ========================================
export const openApiDocument = {
    openapi: "3.1.0",
    info: {
        title: "CrowdGate API",
        version: "1.0.0",
        description:
            "REST API for CrowdGate event management, ticket issuance, gate access control and QR verification."
    },
    servers: [
        {
            url: "http://localhost:3000",
            description:
                "Local development or testing server"
        }
    ],
    tags: [
        { name: "Authentication" },
        { name: "Events" },
        { name: "Gates" },
        { name: "Staff Assignments" },
        { name: "Ticket Categories" },
        { name: "Gate Permissions" },
        { name: "Ticket Issuance" },
        { name: "Attendee Tickets" },
        { name: "QR Verification" },
        { name: "System" }
    ],
    components: {
        securitySchemes: {
            bearerAuth: {
                type: "http",
                scheme: "bearer",
                bearerFormat: "JWT",
                description:
                    "Enter the access token obtained from POST /api/auth/login"
            }
        }
    },
    paths: generatePaths()
};
