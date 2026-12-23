
import mongoose from "mongoose";

const studentSchema = new mongoose.Schema(
  {
    // Online Admission se link aur duplicate prevention
    sourceAdmissionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "OnlineAdmission",
      unique: true,
      sparse: true,
    },

    admissionNo: {
      type: String,
      unique: true,
      required: true,
      trim: true,
    },

    rollNo: {
      type: Number,
      required: true,
    },

    firstName: {
      type: String,
      required: true,
      trim: true,
    },

    houseName: {
      type: String,
      default: "",
      trim: true,
    },

    lastName: {
      type: String,
      default: "",
      trim: true,
    },

    gender: {
      type: String,
      enum: ["Male", "Female", "Other"],
      required: true,
    },

    dob: {
      type: Date,
      required: true,
    },

    fatherName: {
      type: String,
      required: true,
    },

    motherName: {
      type: String,
      default: "",
    },

    phone: {
      type: String,
      required: true,
    },

    email: {
      type: String,
      default: "",
    },

    address: {
      type: String,
      default: "",
    },

    className: {
      type: String,
      required: true,
    },

    section: {
      type: String,
      required: true,
    },

    session: {
      type: String,
      required: true,
    },

    username: {
      type: String,
      unique: true,
      sparse: true,
      lowercase: true,
      trim: true,
    },

    password: {
      type: String,
      select: false,
    },

    bloodGroup: {
      type: String,
      default: "",
    },

    aadhaar: {
      type: String,
      default: "",
    },

    photo: {
      type: String,
      default: "",
    },

    status: {
      type: String,
      enum: ["Active", "Inactive"],
      default: "Active",
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.model("Student", studentSchema);
