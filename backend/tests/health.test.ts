import test from "node:test";
import assert from "node:assert/strict";

test("CrowdGate Health API", async () => {

    const response = await fetch(
        "http://localhost:3000/api/health"
    );

    assert.equal(response.status, 200);

    const data = await response.json();

    assert.equal(data.success, true);

    assert.equal(
        data.message,
        "CrowdGate API is running"
    );
});