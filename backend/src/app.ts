import express from "express";

const app = express();

app.use(express.json());

app.get("/", (_req, res) => {
    res.send("Welcome to CrowdGate Backend!");
});

app.get("/api/health", (_req, res) => {
    res.json({
        success: true,
        message: "CrowdGate API is running"
    });
});

export default app;