
import mongoose from "mongoose";
import OnlineAdmission from "../models/OnlineAdmission.js";
import AdmissionSetting from "../models/AdmissionSetting.js";
import Student from "../models/Student.js";

const validStatuses = [
  "Pending",
  "Under Review",
  "Approved",
  "Rejected",
];

const SCHOOL_TIMEZONE = "Asia/Kolkata";

// ==========================================
// ACADEMIC SESSION: JANUARY TO DECEMBER
// ==========================================

const getCurrentAcademicSession = () => {
  const year = new Intl.DateTimeFormat("en-IN", {
    timeZone: SCHOOL_TIMEZONE,
    year: "numeric",
  }).format(new Date());

  return year;
};

// ==========================================
// ADMISSION NUMBER COUNTER
// ==========================================

const admissionCounterSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      required: true,
    },
    seq: {
      type: Number,
      default: 0,
    },
  },
  {
    versionKey: false,
  }
);

const AdmissionCounter =
  mongoose.models.AdmissionCounter ||
  mongoose.model("AdmissionCounter", admissionCounterSchema);

const generateAdmissionNumber = async (academicSession) => {
  const year = String(academicSession);

  if (!/^\d{4}$/.test(year)) {
    throw new Error("Invalid academic session.");
  }

  const counter = await AdmissionCounter.findOneAndUpdate(
    {
      _id: `student-admission-${year}`,
    },
    {
      $inc: {
        seq: 1,
      },
    },
    {
      new: true,
      upsert: true,
      setDefaultsOnInsert: true,
    }
  );

  return `AMA-${year}-${String(counter.seq).padStart(3, "0")}`;
};

// ==========================================
// APPLICATION NUMBER
// ==========================================

const makeApplicationNumber = () => {
  const random = Math.floor(100000 + Math.random() * 900000);

  return `ADM-${Date.now()}-${random}`;
};

// ==========================================
// ADMISSION OPEN CHECK
// ==========================================

const isAdmissionOpen = (settings, now = new Date()) => {
  if (!settings || settings.isOpen !== true) {
    return false;
  }

  if (settings.startDate && new Date(settings.startDate) > now) {
    return false;
  }

  if (settings.endDate && new Date(settings.endDate) < now) {
    return false;
  }

  return true;
};

// ==========================================
// PUBLIC ADMISSION SETTINGS
// ==========================================

export const getPublicAdmissionSettings = async (req, res) => {
  try {
    const settings = await AdmissionSetting.findOne().lean();

    const academicSession = getCurrentAcademicSession();

    if (!isAdmissionOpen(settings)) {
      return res.status(200).json({
        success: true,
        admissionOpen: false,
        settings: settings
          ? {
              academicSession,
              allowedClasses: settings.allowedClasses || [],
              instructions: settings.instructions || "",
              requiredFields: settings.requiredFields || [],
              startDate: settings.startDate || null,
              endDate: settings.endDate || null,
            }
          : null,
      });
    }

    return res.status(200).json({
      success: true,
      admissionOpen: true,
      settings: {
        academicSession,
        allowedClasses: Array.isArray(settings.allowedClasses)
          ? settings.allowedClasses
          : [],
        instructions: settings.instructions || "",
        requiredFields: settings.requiredFields || [],
        startDate: settings.startDate || null,
        endDate: settings.endDate || null,
      },
    });
  } catch (error) {
    console.error("PUBLIC ADMISSION SETTINGS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Admission settings load nahi ho sakin.",
    });
  }
};

// ==========================================
// SUBMIT ONLINE ADMISSION
// ==========================================

export const submitApplication = async (req, res) => {
  try {
    const body = req.body || {};

    const student = body.student || {};
    const admission = body.admission || {};
    const parents = body.parents || {};
    const address = body.address || {};

    const settings = await AdmissionSetting.findOne().lean();

    const now = new Date();

    if (!isAdmissionOpen(settings, now)) {
      return res.status(403).json({
        success: false,
        message: "Online admission abhi open nahi hai.",
      });
    }

    const requiredValues = [
      student.firstName,
      student.dateOfBirth,
      student.gender,
      admission.classApplyingFor,
      parents.fatherName,
      parents.motherName,
      parents.phone,
      address.addressLine,
      address.city,
      address.state,
      address.postalCode,
    ];

    if (
      requiredValues.some(
        (value) => !String(value ?? "").trim()
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Sabhi required fields fill karein.",
      });
    }

    const dateOfBirth = new Date(student.dateOfBirth);

    if (
      !["Male", "Female", "Other"].includes(student.gender) ||
      Number.isNaN(dateOfBirth.getTime()) ||
      dateOfBirth > now
    ) {
      return res.status(400).json({
        success: false,
        message: "Date of birth ya gender valid nahi hai.",
      });
    }

    const phone = String(parents.phone).trim();

    if (!/^[0-9+\-\s()]{7,20}$/.test(phone)) {
      return res.status(400).json({
        success: false,
        message: "Valid parent phone number enter karein.",
      });
    }

    const email = String(parents.email || "").trim();

    if (
      email &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid parent email address enter karein.",
      });
    }

    const requestedClass = String(
      admission.classApplyingFor
    ).trim();

    const allowedClasses = Array.isArray(settings.allowedClasses)
      ? settings.allowedClasses
      : [];

    if (!allowedClasses.includes(requestedClass)) {
      return res.status(400).json({
        success: false,
        message: "Selected class mein admission available nahi hai.",
      });
    }

    // January to December academic session
    const academicSession = getCurrentAcademicSession();

    const application = await OnlineAdmission.create({
      applicationNumber: makeApplicationNumber(),

      academicSession,

      student: {
        firstName: String(student.firstName).trim(),
        middleName: String(student.middleName || "").trim(),
        lastName: String(student.lastName || "").trim(),
        dateOfBirth,
        gender: student.gender,
        bloodGroup: student.bloodGroup || "",
        nationality: student.nationality || "Indian",
      },

      admission: {
        classApplyingFor: requestedClass,
        previousSchool: admission.previousSchool || "",
        previousClass: admission.previousClass || "",
        previousResult: admission.previousResult || "",
      },

      parents: {
        fatherName: String(parents.fatherName).trim(),
        motherName: String(parents.motherName).trim(),
        guardianName: String(parents.guardianName || "").trim(),
        phone,
        alternatePhone: parents.alternatePhone || "",
        email,
        occupation: parents.occupation || "",
      },

      address: {
        addressLine: String(address.addressLine).trim(),
        city: String(address.city).trim(),
        district: String(address.district || "").trim(),
        state: String(address.state).trim(),
        postalCode: String(address.postalCode).trim(),
      },

      documents: [],
    });

    return res.status(201).json({
      success: true,
      message: "Admission application successfully submit ho gayi.",
      application: {
        _id: application._id,
        applicationNumber: application.applicationNumber,
        status: application.status,
        academicSession: application.academicSession,
        admission: application.admission,
      },
    });
  } catch (error) {
    console.error("SUBMIT ADMISSION ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Application submit nahi ho saki.",
    });
  }
};

// ==========================================
// ADMIN DASHBOARD
// ==========================================

export const getAdmissionDashboard = async (req, res) => {
  try {
    const [
      total,
      pending,
      underReview,
      approved,
      rejected,
      recent,
    ] = await Promise.all([
      OnlineAdmission.countDocuments(),
      OnlineAdmission.countDocuments({ status: "Pending" }),
      OnlineAdmission.countDocuments({ status: "Under Review" }),
      OnlineAdmission.countDocuments({ status: "Approved" }),
      OnlineAdmission.countDocuments({ status: "Rejected" }),

      OnlineAdmission.find()
        .sort({ createdAt: -1 })
        .limit(10)
        .select(
          "applicationNumber academicSession student admission parents status studentId createdAt"
        )
        .lean(),
    ]);

    return res.json({
      success: true,
      academicSession: getCurrentAcademicSession(),

      stats: {
        total,
        pending,
        underReview,
        approved,
        rejected,
      },

      recent,
    });
  } catch (error) {
    console.error("ADMISSION DASHBOARD ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Dashboard data load nahi ho saka.",
    });
  }
};

// ==========================================
// ADMIN APPLICATION LIST
// ==========================================

export const getApplications = async (req, res) => {
  try {
    const page = Math.max(
      1,
      Number.parseInt(req.query.page, 10) || 1
    );

    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(req.query.limit, 10) || 10)
    );

    const filter = {};

    const status = String(req.query.status || "").trim();
    const className = String(req.query.className || "").trim();
    const session = String(req.query.session || "").trim();
    const search = String(req.query.search || "").trim();

    if (validStatuses.includes(status)) {
      filter.status = status;
    }

    if (className) {
      filter["admission.classApplyingFor"] = className;
    }

    if (session) {
      filter.academicSession = session;
    }

    if (search) {
      const escaped = search.replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
      );

      const regex = new RegExp(escaped, "i");

      filter.$or = [
        { applicationNumber: regex },
        { academicSession: regex },
        { "student.firstName": regex },
        { "student.middleName": regex },
        { "student.lastName": regex },
        { "parents.fatherName": regex },
        { "parents.motherName": regex },
        { "parents.phone": regex },
      ];
    }

    const [applications, total, sessions] = await Promise.all([
      OnlineAdmission.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      OnlineAdmission.countDocuments(filter),

      OnlineAdmission.distinct("academicSession"),
    ]);

    return res.json({
      success: true,

      currentAcademicSession: getCurrentAcademicSession(),

      availableSessions: sessions
        .filter(Boolean)
        .sort()
        .reverse(),

      applications,

      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("GET ADMISSIONS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Applications load nahi ho sakin.",
    });
  }
};

// ==========================================
// SINGLE APPLICATION
// ==========================================

export const getApplicationById = async (req, res) => {
  try {
    const id = req.params.id;

    const query = mongoose.isValidObjectId(id)
      ? { _id: id }
      : { applicationNumber: id };

    const application = await OnlineAdmission.findOne(query).lean();

    if (!application) {
      return res.status(404).json({
        success: false,
        message: "Application nahi mili.",
      });
    }

    return res.json({
      success: true,
      application,
    });
  } catch (error) {
    console.error("GET ADMISSION ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Application details load nahi ho sakin.",
    });
  }
};

// ==========================================
// APPROVE APPLICATION + CREATE STUDENT
// ==========================================

export const reviewApplication = async (req, res) => {
  try {
    const {
      status,
      adminRemarks = "",
      studentDetails = {},
    } = req.body || {};

    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid admission status.",
      });
    }

    const id = req.params.id;

    const query = mongoose.isValidObjectId(id)
      ? { _id: id }
      : { applicationNumber: id };

    const application = await OnlineAdmission.findOne(query);

    if (!application) {
      return res.status(404).json({
        success: false,
        message: "Application nahi mili.",
      });
    }

    let createdStudent = null;

    if (status === "Approved") {
      const rollNo = Number(studentDetails.rollNo);

      const section = String(
        studentDetails.section || ""
      ).trim();

      // Check existing Student
      if (application.studentId) {
        createdStudent = await Student.findById(
          application.studentId
        );
      }

      if (!createdStudent) {
        createdStudent = await Student.findOne({
          sourceAdmissionId: application._id,
        });
      }

      if (!createdStudent) {
        if (!Number.isInteger(rollNo) || rollNo <= 0) {
          return res.status(400).json({
            success: false,
            message: "Valid Roll Number enter karein.",
          });
        }

        if (!section) {
          return res.status(400).json({
            success: false,
            message: "Section enter karein.",
          });
        }

        const studentData = {
          sourceAdmissionId: application._id,

          rollNo,

          firstName: application.student.firstName,

          houseName: application.student.middleName || "",

          lastName: application.student.lastName || "",

          gender: application.student.gender,

          dob: application.student.dateOfBirth,

          fatherName: application.parents.fatherName,

          motherName: application.parents.motherName || "",

          phone: application.parents.phone,

          email: application.parents.email || "",

          address: [
            application.address.addressLine,
            application.address.city,
            application.address.district,
            application.address.state,
            application.address.postalCode,
          ]
            .filter(Boolean)
            .join(", "),

          className: application.admission.classApplyingFor,

          section,

          session: application.academicSession,

          bloodGroup: application.student.bloodGroup || "",

          photo: "",

          status: "Active",
        };

        // Admission number generation with duplicate protection
        for (let attempt = 0; attempt < 5; attempt++) {
          try {
            const admissionNo = await generateAdmissionNumber(
              application.academicSession
            );

            createdStudent = await Student.findOneAndUpdate(
              {
                sourceAdmissionId: application._id,
              },
              {
                $setOnInsert: {
                  ...studentData,
                  admissionNo,
                },
              },
              {
                new: true,
                upsert: true,
                runValidators: true,
                setDefaultsOnInsert: true,
              }
            );

            break;
          } catch (createError) {
            if (createError.code === 11000) {
              const existing = await Student.findOne({
                sourceAdmissionId: application._id,
              });

              if (existing) {
                createdStudent = existing;
                break;
              }

              if (
                createError.keyPattern?.admissionNo &&
                attempt < 4
              ) {
                continue;
              }
            }

            throw createError;
          }
        }

        if (!createdStudent) {
          return res.status(500).json({
            success: false,
            message: "Student create nahi ho saka.",
          });
        }
      }

      application.studentId = createdStudent._id;
    }

    application.status = status;
    application.adminRemarks = String(adminRemarks).trim();
    application.reviewedAt = new Date();

    application.reviewedBy = String(
      req.user?.id || req.user?._id || "admin"
    );

    await application.save();

    return res.status(200).json({
      success: true,

      message:
        status === "Approved"
          ? "Admission approved aur Student Management mein student add ho gaya."
          : `Application status ${status} kar diya gaya.`,

      application,

      student: createdStudent
        ? {
            _id: createdStudent._id,
            admissionNo: createdStudent.admissionNo,
            rollNo: createdStudent.rollNo,
            firstName: createdStudent.firstName,
            className: createdStudent.className,
            section: createdStudent.section,
            session: createdStudent.session,
          }
        : null,
    });
  } catch (error) {
    console.error("REVIEW ADMISSION ERROR:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Duplicate Admission Number ya Student record.",
      });
    }

    return res.status(500).json({
      success: false,
      message:
        error.message || "Application review update nahi ho saka.",
    });
  }
};

// ==========================================
// ADMISSION REPORTS
// ==========================================

export const getAdmissionReports = async (req, res) => {
  try {
    const requestedSession = String(
      req.query.session || ""
    ).trim();

    const academicSession =
      requestedSession || getCurrentAcademicSession();

    const match = {
      academicSession,
    };

    if (req.query.from || req.query.to) {
      match.createdAt = {};

      if (req.query.from) {
        const from = new Date(req.query.from);

        if (Number.isNaN(from.getTime())) {
          return res.status(400).json({
            success: false,
            message: "Invalid from date.",
          });
        }

        from.setHours(0, 0, 0, 0);
        match.createdAt.$gte = from;
      }

      if (req.query.to) {
        const to = new Date(req.query.to);

        if (Number.isNaN(to.getTime())) {
          return res.status(400).json({
            success: false,
            message: "Invalid to date.",
          });
        }

        to.setHours(23, 59, 59, 999);
        match.createdAt.$lte = to;
      }
    }

    const [byStatus, byClass, total, availableSessions] =
      await Promise.all([
        OnlineAdmission.aggregate([
          { $match: match },
          {
            $group: {
              _id: "$status",
              count: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
        ]),

        OnlineAdmission.aggregate([
          { $match: match },
          {
            $group: {
              _id: "$admission.classApplyingFor",
              count: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
        ]),

        OnlineAdmission.countDocuments(match),

        OnlineAdmission.distinct("academicSession"),
      ]);

    return res.json({
      success: true,

      academicSession,

      currentAcademicSession: getCurrentAcademicSession(),

      availableSessions: availableSessions
        .filter(Boolean)
        .sort()
        .reverse(),

      total,
      byStatus,
      byClass,
    });
  } catch (error) {
    console.error("ADMISSION REPORT ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Admission reports load nahi ho sakin.",
    });
  }
};
