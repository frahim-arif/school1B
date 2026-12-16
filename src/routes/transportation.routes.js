
import express from "express";

import { protect } from "../middleware/auth.Middleware.js";
import { adminOnly } from "../middleware/adminOnly.js";

import {
  getDashboard,

  getRoutes,
  createRoute,
  updateRoute,
  deleteRoute,

  getVehicles,
  createVehicle,
  updateVehicle,
  deleteVehicle,

  getStaff,
  createStaff,
  updateStaff,
  deleteStaff,

  searchTransportStudents,
  getAssignments,
  createAssignment,
  updateAssignment,
  deleteAssignment,

  getAttendance,
  saveAttendance,

  getFees,
  createFee,
  updateFee,
  deleteFee,

  getMaintenance,
  createMaintenance,
  updateMaintenance,
  deleteMaintenance,

  getSettings,
  updateSettings,

  getReports,
} from "../controllers/transportation.controller.js";

const router = express.Router();

// All transportation APIs require an active Admin or Super Admin.
router.use(protect, adminOnly);

// Dashboard
router.get("/dashboard", getDashboard);

// Routes
router.route("/routes")
  .get(getRoutes)
  .post(createRoute);

router.route("/routes/:id")
  .put(updateRoute)
  .delete(deleteRoute);

// Vehicles
router.route("/vehicles")
  .get(getVehicles)
  .post(createVehicle);

router.route("/vehicles/:id")
  .put(updateVehicle)
  .delete(deleteVehicle);

// Drivers and Attendants
router.route("/staff")
  .get(getStaff)
  .post(createStaff);

router.route("/staff/:id")
  .put(updateStaff)
  .delete(deleteStaff);

// Existing school students for assignment
router.get("/students/search", searchTransportStudents);

// Student Assignments
router.route("/assignments")
  .get(getAssignments)
  .post(createAssignment);

router.route("/assignments/:id")
  .put(updateAssignment)
  .delete(deleteAssignment);

// Attendance
router.get("/attendance", getAttendance);
router.post("/attendance", saveAttendance);

// Transport Fees
router.route("/fees")
  .get(getFees)
  .post(createFee);

router.route("/fees/:id")
  .put(updateFee)
  .delete(deleteFee);

// Fuel and Maintenance
router.route("/maintenance")
  .get(getMaintenance)
  .post(createMaintenance);

router.route("/maintenance/:id")
  .put(updateMaintenance)
  .delete(deleteMaintenance);

// Settings
router.route("/settings")
  .get(getSettings)
  .put(updateSettings);

// Reports
router.get("/reports", getReports);

export default router;
