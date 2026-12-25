
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import Student from "../models/Student.js";

// ==================================================
// HELPER: SAFE STUDENT RESPONSE
// ==================================================

const safeStudent = (student) => {
  if (!student) return null;

  const data =
    typeof student.toObject === "function"
      ? student.toObject()
      : { ...student };

  delete data.password;
  return data;
};

// ==================================================
// HELPER: SESSION NORMALIZATION
// ==================================================

const normalizeSession = (value) => {
  const session = String(value || "").trim();

  const match = session.match(/^(\d{4})(?:\s*[-/]\s*(?:\d{2}|\d{4}))?$/);

  return match ? match[1] : null;
};

// ==================================================
// HELPER: DUPLICATE ERROR
// ==================================================

const handleDuplicateError = (err, res) => {
  if (err.code !== 11000) return null;

  const field = Object.keys(err.keyPattern || {})[0];

  const messages = {
    username: "This student username is already taken.",
    admissionNo: "This admission number already exists.",
    sourceAdmissionId: "This online admission is already linked to a student.",
  };

  return res.status(409).json({
    success: false,
    message: messages[field] || "Student record already exists.",
    duplicateField: field || null,
  });
};

// ==================================================
// CREATE STUDENT
// ==================================================

export const createStudent = async (req, res) => {
  try {
    const {
      username,
      password,
      ...studentData
    } = req.body || {};

    if (!username || !String(username).trim()) {
      return res.status(400).json({
        success: false,
        message: "Student username is required.",
      });
    }

    if (!password || String(password).length < 6) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 6 characters.",
      });
    }

    const cleanUsername = String(username).trim().toLowerCase();

    const existingUsername = await Student.findOne({
      username: cleanUsername,
    }).select("_id");

    if (existingUsername) {
      return res.status(409).json({
        success: false,
        message: "This username is already taken.",
      });
    }

    const hashedPassword = await bcrypt.hash(
      String(password),
      10
    );

    const student = await Student.create({
      ...studentData,
      username: cleanUsername,
      password: hashedPassword,
    });

    return res.status(201).json({
      success: true,
      message: "Student added successfully.",
      student: safeStudent(student),
    });
  } catch (err) {
    console.error("CREATE STUDENT ERROR:", err);

    const duplicateResponse = handleDuplicateError(err, res);
    if (duplicateResponse) return duplicateResponse;

    if (err.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: err.message,
      });
    }

    return res.status(500).json({
      success: false,
      message: "Unable to create student.",
      error: err.message,
    });
  }
};

// ==================================================
// GET ALL STUDENTS
// GET /api/students
// ==================================================

export const getStudents = async (req, res) => {
  try {
    const {
      session,
      className,
      search,
      status,
    } = req.query;

    const filter = {};

    // Session filter supports both 2026 and 2026-2027
    if (session && session !== "All Sessions") {
      const year = normalizeSession(session);

      if (!year) {
        return res.status(400).json({
          success: false,
          message: "Invalid academic session.",
        });
      }

      filter.session = {
        $regex: `^${year}(?:\\s*[-/]\\s*(?:\\d{2}|\\d{4}))?$`,
      };
    }

    // Class filter
    if (className && className !== "All Classes") {
      filter.className = String(className).trim();
    }

    // Status filter
    if (status && status !== "All Status") {
      filter.status = String(status).trim();
    }

    // Search filter
    if (search && String(search).trim()) {
      const term = String(search).trim();

      const escaped = term.replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
      );

      filter.$or = [
        { firstName: { $regex: escaped, $options: "i" } },
        { houseName: { $regex: escaped, $options: "i" } },
        { lastName: { $regex: escaped, $options: "i" } },
        { admissionNo: { $regex: escaped, $options: "i" } },
        { phone: { $regex: escaped, $options: "i" } },
        { fatherName: { $regex: escaped, $options: "i" } },
        { username: { $regex: escaped, $options: "i" } },
      ];
    }

    const students = await Student.find(filter)
      .select("-password")
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: students.length,
      students,
    });
  } catch (err) {
    console.error("GET STUDENTS ERROR:", err);

    return res.status(500).json({
      success: false,
      message: "Unable to load students.",
      error: err.message,
    });
  }
};

// ==================================================
// GET SINGLE STUDENT
// GET /api/students/:id
// ==================================================

export const getStudentById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid student ID.",
      });
    }

    const student = await Student.findById(id)
      .select("-password")
      .lean();

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Student not found.",
      });
    }

    return res.status(200).json({
      success: true,
      student,
    });
  } catch (err) {
    console.error("GET STUDENT ERROR:", err);

    return res.status(500).json({
      success: false,
      message: "Unable to load student.",
      error: err.message,
    });
  }
};

// ==================================================
// UPDATE STUDENT
// PUT /api/students/:id
// ==================================================

export const updateStudent = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid student ID.",
      });
    }

    const {
      password,
      username,
      ...updateData
    } = req.body || {};

    // Hash password before saving
    if (password !== undefined && password !== "") {
      if (String(password).length < 6) {
        return res.status(400).json({
          success: false,
          message: "Password must be at least 6 characters.",
        });
      }

      updateData.password = await bcrypt.hash(
        String(password),
        10
      );
    }

    // Username validation
    if (username !== undefined) {
      const cleanUsername = String(username).trim().toLowerCase();

      if (!cleanUsername) {
        return res.status(400).json({
          success: false,
          message: "Username cannot be empty.",
        });
      }

      const existingUsername = await Student.findOne({
        username: cleanUsername,
        _id: { $ne: id },
      }).select("_id");

      if (existingUsername) {
        return res.status(409).json({
          success: false,
          message: "This username is already taken.",
        });
      }

      updateData.username = cleanUsername;
    }

    const student = await Student.findByIdAndUpdate(
      id,
      { $set: updateData },
      {
        returnDocument: "after",
        runValidators: true,
      }
    ).select("-password");

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Student not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Student updated successfully.",
      student: safeStudent(student),
    });
  } catch (err) {
    console.error("UPDATE STUDENT ERROR:", err);

    const duplicateResponse = handleDuplicateError(err, res);
    if (duplicateResponse) return duplicateResponse;

    if (err.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: err.message,
      });
    }

    return res.status(500).json({
      success: false,
      message: "Unable to update student.",
      error: err.message,
    });
  }
};

// ==================================================
// DELETE STUDENT
// DELETE /api/students/:id
// ==================================================

export const deleteStudent = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid student ID.",
      });
    }

    const student = await Student.findByIdAndDelete(id);

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Student not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Student deleted successfully.",
    });
  } catch (err) {
    console.error("DELETE STUDENT ERROR:", err);

    return res.status(500).json({
      success: false,
      message: "Unable to delete student.",
      error: err.message,
    });
  }
};
