
import mongoose from "mongoose";

const attendanceSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      required: true,
      index: true,
    },

    date: {
      type: Date,
      required: true,
    },

 academicYear: {
  type: String,
  default: "",
  index: true,
},
    status: {
      type: String,
      enum: ["Present", "Absent", "Late", "Half Day", "Leave"],
      required: true,
    },

    remarks: {
      type: String,
      default: "",
      trim: true,
      maxlength: 500,
    },

    markedBy: {
      type: String,
      default: "",
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

// One attendance record per student per date.
attendanceSchema.index(
  { student: 1, date: 1 },
  { unique: true }
);

attendanceSchema.index({ academicYear: 1, date: 1 });

export default mongoose.model("Attendance", attendanceSchema);
