import express from "express";

import {
  createStudent,
  getStudents,
  getStudentById,
  updateStudent,
  deleteStudent,
} from "../controllers/student.controller.js";

import {
  assignStudentsToHouse,
} from "../controllers/studentHouse.controller.js";

const router = express.Router();

// Create student
router.post("/", createStudent);

// Get all students
router.get("/", getStudents);

// Assign / remove students from house
router.patch("/house/assign", assignStudentsToHouse);

// Get single student
router.get("/:id", getStudentById);

// Update student
router.put("/:id", updateStudent);

// Delete student
router.delete("/:id", deleteStudent);

export default router;