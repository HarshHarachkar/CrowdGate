const API_URL =
    "http://localhost:3000/api/tickets/verify";

const token = process.env.TEST_TICKET_TOKEN;
const jwt = process.env.TEST_STAFF_JWT;
const gateId = process.env.TEST_GATE_ID;

if (!token || !jwt || !gateId) {
    console.error(
        "Missing test environment variables."
    );

    process.exit(1);
}

if (!/^[0-9a-fA-F]{64}$/.test(token)) {
    throw new Error("Invalid test ticket token");
}

const requestBody = JSON.stringify({
    token,
    gateId
});

async function scanTicket(requestNumber) {

    const response = await fetch(API_URL, {
        method: "POST",

        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${jwt}`
        },

        body: requestBody
    });

    const result = await response.json();

    return {
        requestNumber,
        httpStatus: response.status,
        decision: result.decision ?? "ERROR",
        code: result.code ?? null
    };
}

async function runTest() {

    console.log(
        "Starting simultaneous QR verification test..."
    );

    const results = await Promise.all([
        scanTicket(1),
        scanTicket(2)
    ]);

    console.table(results);

    const approved = results.filter(
        (result) =>
            result.decision === "APPROVED"
    );

    const denied = results.filter(
        (result) =>
            result.decision === "DENIED"
    );

    console.log(
        "Approved requests:",
        approved.length
    );

    console.log(
        "Denied requests:",
        denied.length
    );

    const passed =
        approved.length === 1 &&
        denied.length === 1 &&
        denied[0].code === "ALREADY_USED";

    if (passed) {
        console.log(
            "PASS: Ticket was redeemed exactly once."
        );
    } else {
        console.log(
            "FAIL: Expected one APPROVED and one ALREADY_USED."
        );

        process.exitCode = 1;
    }
}

runTest().catch((error) => {
    console.error(
        "Concurrent test failed:",
        error.message
    );

    process.exitCode = 1;
});