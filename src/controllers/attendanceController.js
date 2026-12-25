
import mongoose from "mongoose";
import Attendance from "../models/Attendance.js";
import Student from "../models/Student.js";

const ALLOWED_STATUSES = [
  "Present",
  "Absent",
  "Late",
  "Half Day",
  "Leave",
];

// Strict YYYY-MM-DD validation
function parseDate(date) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return null;
  }

  const parsed = new Date(`${date}T00:00:00.000Z`);

  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== date
  ) {
    return null;
  }

  return parsed;
}

// School session convention:
// December 2026 = 2026-2027
// January 2027 = 2027-2028
function getAcademicYear(date) {
  const year = date.getUTCFullYear();
  return `${year}-${year + 1}`;
}

function sendError(res, error, message = "Something went wrong") {
  console.error(message, error);

  return res.status(500).json({
    success: false,
    message,
  });
}

// --------------------------------------------------
// MARK / UPDATE ATTENDANCE
// POST /api/attendance
// --------------------------------------------------

export const markAttendance = async (req, res) => {
  try {
    const {
      studentId,
      date,
      status,
      remarks,
      markedBy,
    } = req.body;

    if (!studentId || !date || !status) {
      return res.status(400).json({
        success: false,
        message: "Student ID, date and status are required.",
      });
    }

    if (!mongoose.isValidObjectId(studentId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid student ID.",
      });
    }

    if (!ALLOWED_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid attendance status.",
      });
    }

    const parsedDate = parseDate(date);

    if (!parsedDate) {
      return res.status(400).json({
        success: false,
        message: "Invalid date. Use YYYY-MM-DD.",
      });
    }

    if (typeof remarks === "string" && remarks.length > 500) {
      return res.status(400).json({
        success: false,
        message: "Remarks cannot exceed 500 characters.",
      });
    }

    const student = await Student.findById(studentId);

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Student not found.",
      });
    }

    const academicYear = getAcademicYear(parsedDate);

    const attendance = await Attendance.findOneAndUpdate(
      {
        student: studentId,
        date: parsedDate,
      },
      {
        $set: {
          status,
          remarks: typeof remarks === "string" ? remarks.trim() : "",
          markedBy:
            typeof markedBy === "string" ? markedBy.trim() : "",
          academicYear,
        },
      },
      {
        returnDocument: "after",
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true,
      }
    );

    return res.status(200).json({
      success: true,
      message: "Attendance saved successfully.",
      attendance,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message:
          "Attendance conflict. Please refresh and try again.",
      });
    }

    return sendError(res, error, "Unable to save attendance.");
  }
};

// --------------------------------------------------
// GET ATTENDANCE BY DATE
// GET /api/attendance?date=YYYY-MM-DD
// --------------------------------------------------

export const getAttendanceByDate = async (req, res) => {
  try {
    const { date, className, section } = req.query;

    const parsedDate = parseDate(date);

    if (!parsedDate) {
      return res.status(400).json({
        success: false,
        message: "Valid date is required (YYYY-MM-DD).",
      });
    }

    const studentFilter = {
      status: "Active",
    };

    if (className && className !== "All Classes") {
      studentFilter.className = className;
    }

    if (section && section !== "All Sections") {
      studentFilter.section = section;
    }

    const students = await Student.find(studentFilter)
      .select(
        "admissionNo rollNo firstName lastName className section photo"
      )
      .sort({ rollNo: 1, firstName: 1 });

    if (students.length === 0) {
      return res.json({
        success: true,
        date,
        academicYear: getAcademicYear(parsedDate),
        totalStudents: 0,
        students: [],
      });
    }

    const studentIds = students.map((student) => student._id);

    const records = await Attendance.find({
      date: parsedDate,
      student: { $in: studentIds },
    }).lean();

    const attendanceMap = new Map(
      records.map((record) => [
        record.student.toString(),
        record,
      ])
    );

    const result = students.map((student) => {
      const studentObject = student.toObject();

      return {
        ...studentObject,
        attendance:
          attendanceMap.get(student._id.toString()) || null,
      };
    });

    return res.json({
      success: true,
      date,
      academicYear: getAcademicYear(parsedDate),
      totalStudents: result.length,
      students: result,
    });
  } catch (error) {
    return sendError(res, error, "Unable to load attendance.");
  }
};

// --------------------------------------------------
// GET STUDENT MONTHLY ATTENDANCE
// GET /api/attendance/student/:studentId?month=12&year=2026
// --------------------------------------------------

export const getStudentAttendance = async (req, res) => {
  try {
    const { studentId } = req.params;
    const { month, year } = req.query;

    if (!mongoose.isValidObjectId(studentId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid student ID.",
      });
    }

    const student = await Student.findById(studentId);

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Student not found.",
      });
    }

    const now = new Date();

    const selectedMonth =
      month === undefined ? now.getUTCMonth() + 1 : Number(month);

    const selectedYear =
      year === undefined ? now.getUTCFullYear() : Number(year);

    if (
      !Number.isInteger(selectedMonth) ||
      selectedMonth < 1 ||
      selectedMonth > 12 ||
      !Number.isInteger(selectedYear) ||
      selectedYear < 2000 ||
      selectedYear > 2100
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid month or year.",
      });
    }

    const startDate = new Date(
      Date.UTC(selectedYear, selectedMonth - 1, 1)
    );

    const endDate = new Date(
      Date.UTC(selectedYear, selectedMonth, 1)
    );

    const records = await Attendance.find({
      student: studentId,
      date: {
        $gte: startDate,
        $lt: endDate,
      },
    }).sort({ date: 1 });

    const summary = {
      Present: 0,
      Absent: 0,
      Late: 0,
      "Half Day": 0,
      Leave: 0,
    };

    records.forEach((record) => {
      if (summary[record.status] !== undefined) {
        summary[record.status]++;
      }
    });

    // Leave is excluded from attendance percentage.
    const countedDays =
      summary.Present +
      summary.Absent +
      summary.Late +
      summary["Half Day"];

    const attendancePercentage =
      countedDays === 0
        ? 0
        : Math.round(
            (
              summary.Present +
              summary.Late +
              summary["Half Day"] * 0.5
            ) /
              countedDays *
              100
          );

    return res.json({
      success: true,
      student,
      month: selectedMonth,
      year: selectedYear,
      academicYear: `${selectedYear}-${selectedYear + 1}`,
      summary,
      totalRecords: records.length,
      countedDays,
      attendancePercentage,
      records,
    });
  } catch (error) {
    return sendError(
      res,
      error,
      "Unable to load student attendance history."
    );
  }
};
