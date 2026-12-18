
import "dotenv/config";
import mongoose from "mongoose";
import AdmissionSetting from "./src/models/AdmissionSetting.js";

async function run() {
  try {
    await mongoose.connect(process.env.MONGO_URI);

    await AdmissionSetting.findOneAndUpdate(
      { academicSession: "2027-2028" },
      {
        $set: {
          isOpen: true,
          allowedClasses: [
            "Nursery", "LKG", "UKG",
            "I", "II", "III", "IV", "V",
            "VI", "VII", "VIII", "IX", "X",
            "XI", "XII"
          ],
          instructions: "Please fill all required details carefully.",
          startDate: null,
          endDate: null
        }
      },
      { upsert: true, new: true, runValidators: true }
    );

    console.log("Admission settings successfully saved!");
  } catch (error) {
    console.error(error);
  } finally {
    await mongoose.disconnect();
  }
}

run();
