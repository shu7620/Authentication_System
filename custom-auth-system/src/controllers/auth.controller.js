import { User } from "../models/User.js";
import { hashPassword } from "../utils/password.js";
import { registerSchema } from "../validators/auth.validator.js";

export const register = async (req, res) => {
  try {
    // * 1. validate and sanitize req body using zod schema
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "Validation failed",
        details: parsed.error.flatten().fieldErrors,
      });
    }

    const { email, password } = parsed.data;

    // * 2. Check if a user with this email already exists
    const existingUser = await User.findOne({ email }).lean();

    if (existingUser) {
      //* Timing-attack & enumeration defense:
      //* Still run hashPassword() so this branch takes roughly the same time
      //* as a real registration, and return the exact same generic response.
      await hashPassword(password);
      return res.status(201).json({
        message:
          "Registration request received. If the email is eligible, please check your inbox to verify your account.",
      });
    }

    // * 3. hash the password with Argon2id
    const passwordHash = await hashPassword(password);

    // * 4. Create the user in MongoDB
    // * Never accept `role` from req.body (prevents Mass Assignment attacks!)
    await User.create({
      email,
      passwordHash,
      // * role defaults to "user" from the Mongodb schema
    });

    // * 5. Return a generic success response without exposing internal fields
    return res.status(201).json({
      message:
        "Registration request received. If the email is eligible, please check your inbox to verify your account.",
    });
  } catch (err) {
    // * Handle MongoDB duplicate key race condition (error code 11000)
    // * This happens if two simultaneous requests try to register the same email
    // * and both pass the initial User.findOne() check at the same millisecond.

    if (err.code === 11000) {
      return res.status(201).json({
        message:
          "Registration request received. If the email is eligible, please check your inbox to verify your account.",
      });
    }
    console.log("Register error: ", err);
    return res.status(500).json({ error: "Internal Server error" });
  }
};
