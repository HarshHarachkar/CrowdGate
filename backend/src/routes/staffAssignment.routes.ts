import { Router } from "express";

import {
    assignStaffController,
    listStaffAssignmentsController,
    deactivateAssignmentController,
    reactivateAssignmentController
} from "../controllers/staffAssignment.controller.js";

import {
    authenticate
} from "../middleware/authenticate.js";

import {
    authorize
} from "../middleware/authorize.js";

const router = Router();

// All assignment routes require organizer access.
router.use(
    authenticate,
    authorize("ORGANIZER")
);

// Create assignment
router.post(
    "/:eventId/staff-assignments",
    assignStaffController
);

// List assignments
router.get(
    "/:eventId/staff-assignments",
    listStaffAssignmentsController
);

// Deactivate assignment
router.patch(
    "/:eventId/staff-assignments/:assignmentId/deactivate",
    deactivateAssignmentController
);

// Reactivate assignment
router.patch(
    "/:eventId/staff-assignments/:assignmentId/reactivate",
    reactivateAssignmentController
);

export default router;