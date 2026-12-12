import mongoose from "mongoose";

/** Signs a person out everywhere (used when an account is suspended or its password is reset). */
export async function endSessionsOf(userId) {
  try {
    await mongoose.connection.collection("sessions").deleteMany({ "session.userId": userId });
  } catch (error) {
    console.error("[sessions] could not end sessions:", error);
  }
}
