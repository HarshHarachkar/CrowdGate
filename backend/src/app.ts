import express from "express";
import eventRoutes from "./routes/event.routes.js";
import authRoutes from "./routes/auth.routes.js";
import gateRoutes from "./routes/gate.routes.js";
import staffAssignmentRoutes from "./routes/staffAssignment.routes.js";
import ticketCategoryRoutes from "./routes/ticketCategory.routes.js";
import gatePermissionRoutes from "./routes/gatePermission.routes.js";
import ticketRoutes from "./routes/ticket.routes.js";
import ticketRetrievalRoutes from "./routes/ticketRetrieval.routes.js";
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
app.use("/api/events", gateRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/auth", authRoutes);

app.use("/api/events", eventRoutes);
app.use("/api/events", ticketCategoryRoutes);
app.use("/api/events", gateRoutes);
app.use("/api/events", gatePermissionRoutes);
app.use("/api/events", staffAssignmentRoutes);
app.use("/api/events", ticketRoutes);
app.use("/api/tickets", ticketRetrievalRoutes);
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