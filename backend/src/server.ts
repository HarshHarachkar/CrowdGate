import express from "express";

const app = express();

const PORT = 3000;

app.use(express.json());

app.get("/", (req, res) => {
    res.send("Welcome to CrowdGate Backend!");
});

app.get("/api/health", (req, res) => {
    res.json({
        success: true,
        message: "CrowdGate API is running"
    });
});

app.listen(PORT, () => {
    console.log(`CrowdGate server running on http://localhost:${PORT}`);
});