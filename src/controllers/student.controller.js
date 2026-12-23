import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import Student from "../models/Student.js";

// ==================================================
// HELPER: REMOVE PASSWORD FROM RESPONSE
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
// HELPER: HANDLE MONGODB DUPLICATE KEY
// ==================================================
const handleDuplicateError = (err, res) => {
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0];

    let message = "Student record already exists.";

    if (field === "username") {
      message = "This student username is already taken.";
    } else if (field === "admissionNo") {
      message = "This admission number already exists.";
    } else if (field === "sourceAdmissionId") {
      message = "This online admission is already linked to a student.";
    }

    return res.status(409).json({
      success: false,
      message,
      duplicateField: field || null,
    });
  }

  return null;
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
    } = req.body;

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

    const hashedPassword = await bcrypt.hash(String(password), 10);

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

    if (session && session !== "All Sessions") {
      filter.session = String(session).trim();
    }

    if (className && className !== "All Classes") {
      filter.className = String(className).trim();
    }

    if (status) {
      filter.status = String(status).trim();
    }

    if (search && String(search).trim()) {
      const term = String(search).trim();

      filter.$or = [
        { firstName: { $regex: term, $options: "i" } },
        { lastName: { $regex: term, $options: "i" } },
        { admissionNo: { $regex: term, $options: "i" } },
        { phone: { $regex: term, $options: "i" } },
        { fatherName: { $regex: term, $options: "i" } },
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
    } = req.body;

    // Password ko kabhi plaintext mein save nahi karna.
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
        new: true,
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