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

// ========================================
// CREATE STAFF ASSIGNMENT
// ========================================

router.post(
    "/:eventId/staff-assignments",
    authenticate,
    authorize("ORGANIZER"),
    assignStaffController
);

// ========================================
// LIST STAFF ASSIGNMENTS
// ========================================

router.get(
    "/:eventId/staff-assignments",
    authenticate,
    authorize("ORGANIZER"),
    listStaffAssignmentsController
);

// ========================================
// DEACTIVATE ASSIGNMENT
// ========================================

router.patch(
    "/:eventId/staff-assignments/:assignmentId/deactivate",
    authenticate,
    authorize("ORGANIZER"),
    deactivateAssignmentController
);

// ========================================
// REACTIVATE ASSIGNMENT
// ========================================

router.patch(
    "/:eventId/staff-assignments/:assignmentId/reactivate",
    authenticate,
    authorize("ORGANIZER"),
    reactivateAssignmentController
);

export default router;