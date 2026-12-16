
import mongoose from "mongoose";

const transportAssignmentSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      required: true,
    },
    admissionNo: {
      type: String,
      required: true,
      trim: true,
    },
    studentName: {
      type: String,
      required: true,
      trim: true,
    },
    studentClass: {
      type: String,
      required: true,
      trim: true,
    },
    section: {
      type: String,
      required: true,
      trim: true,
    },
    session: {
      type: String,
      default: "",
      trim: true,
    },
    route: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TransportRoute",
      required: true,
    },
    routeName: {
      type: String,
      required: true,
      trim: true,
    },
    vehicle: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TransportVehicle",
      required: true,
    },
    vehicleNumber: {
      type: String,
      required: true,
      trim: true,
    },
    pickupPoint: {
      type: String,
      required: true,
      trim: true,
    },
    dropPoint: {
      type: String,
      required: true,
      trim: true,
    },
    monthlyFee: {
      type: Number,
      required: true,
      min: 0,
    },
    startDate: {
      type: Date,
      required: true,
    },
    status: {
      type: String,
      enum: ["Active", "Inactive"],
      default: "Active",
    },
  },
  { timestamps: true }
);

transportAssignmentSchema.index({
  student: 1,
  session: 1,
  status: 1,
});

export default mongoose.model("TransportAssignment", transportAssignmentSchema);
