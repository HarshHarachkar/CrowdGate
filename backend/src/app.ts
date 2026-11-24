import express from "express";
import eventRoutes from "./routes/event.routes.js";
import authRoutes from "./routes/auth.routes.js";

const app = express();

app.use(express.json({ limit: "10kb" }));

app.get("/", (_req, res) => {
    res.send("Welcome to CrowdGate Backend!");
});

app.get("/api/health", (_req, res) => {
    res.json({
        success: true,
        message: "CrowdGate API is running"
    });
});

app.use("/api/events", eventRoutes);

app.use("/api/auth", authRoutes);

app.use((
    error: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
) => {
    console.error("Unexpected server error:", error);

    res.status(500).json({
        success: false,
        message: "Internal server error"
    });
});

export default app;