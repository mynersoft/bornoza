import crypto from "crypto";
import { AppError } from "../../lib/errors.js";
import { adminAuth } from "../../lib/firebaseAdmin.js";
import {
  buildStudentProfilePath,
  buildUsernameBaseCandidate,
  getCommunityLevelInfo,
  normalizeUsernameInput,
  validateUsernameFormat,
} from "../../lib/communityUtils.js";
import User from "../../models/User.js";
import UserSettings from "../../models/UserSettings.js";

export function toPublicUser(user) {
  const xp = Math.max(0, Number(user?.communityXp || 0));
  const username = normalizeUsernameInput(user?.username || "") || null;
  return {
    id: user._id.toString(),
    name: user.name,
    username,
    profileUrl: buildStudentProfilePath(username),
    email: user.email,
    photoUrl: user.photoUrl,
    role: user.role,
    status: user.status,
    learningLevel: user.learningLevel,
    dailyGoalMinutes: user.dailyGoalMinutes,
    communityXp: xp,
    communityLevel: getCommunityLevelInfo(xp),
    communityStats: {
      postsCount: Math.max(0, Number(user?.communityStats?.postsCount || 0)),
      commentsCount: Math.max(0, Number(user?.communityStats?.commentsCount || 0)),
      likesGivenCount: Math.max(0, Number(user?.communityStats?.likesGivenCount || 0)),
      likesReceivedCount: Math.max(0, Number(user?.communityStats?.likesReceivedCount || 0)),
    },
    createdAt: user.createdAt,
  };
}

export async function generateAvailableUsername({ name = "", email = "" } = {}) {
  const base = buildUsernameBaseCandidate({ name, email });
  const candidates = [base];
  for (let i = 2; i <= 8; i += 1) {
    candidates.push(`${base.slice(0, 20)}_${i}`);
  }
  const existing = await User.find({ username: { $in: candidates } })
    .select("username")
    .lean();
  const taken = new Set(existing.map((u) => String(u.username || "").toLowerCase()));
  for (const cand of candidates) {
    if (!taken.has(cand)) return cand;
  }
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const suffix = crypto.randomBytes(2).toString("hex");
    const cand = `${base.slice(0, 19)}_${suffix}`;
    const exists = await User.exists({ username: cand });
    if (!exists) return cand;
  }
  return `learner_${crypto.randomBytes(4).toString("hex")}`;
}

export async function ensureUserUsername(userDoc) {
  if (!userDoc?._id) return null;
  const existingUsername = normalizeUsernameInput(userDoc.username || "");
  if (existingUsername) return existingUsername;

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const candidate = await generateAvailableUsername({
      name: userDoc.name,
      email: userDoc.email,
    });
    try {
      const updated = await User.findOneAndUpdate(
        {
          _id: userDoc._id,
          $or: [{ username: null }, { username: "" }, { username: { $exists: false } }],
        },
        { $set: { username: candidate } },
        { new: true }
      )
        .select("username")
        .lean();
      if (updated?.username) {
        return updated.username;
      }
      const current = await User.findById(userDoc._id).select("username").lean();
      if (current?.username) return current.username;
    } catch (err) {
      if (err?.code !== 11000) throw err;
    }
  }
  return null;
}

export async function updateStudentProfile({ userDoc, name, username }) {
  const updates = {};
  if (name !== undefined) {
    const cleanName = String(name || "").trim().replace(/\s+/g, " ");
    if (!cleanName || cleanName.length > 80) {
      throw new AppError(
        400,
        "INVALID_NAME",
        "Display name must be between 1 and 80 characters."
      );
    }
    updates.name = cleanName;
  }

  if (username !== undefined) {
    const cleanUsername = validateUsernameFormat(username);
    const taken = await User.exists({
      username: cleanUsername,
      _id: { $ne: userDoc._id },
    });
    if (taken) {
      throw new AppError(
        409,
        "USERNAME_TAKEN",
        "This username is already taken. Please choose another."
      );
    }
    updates.username = cleanUsername;
  }

  let updatedUser = userDoc;
  if (Object.keys(updates).length > 0) {
    try {
      updatedUser = await User.findByIdAndUpdate(
        userDoc._id,
        { $set: updates },
        { new: true }
      )
        .select("-fcmTokens")
        .lean();
    } catch (err) {
      if (err?.code === 11000) {
        throw new AppError(
          409,
          "USERNAME_TAKEN",
          "This username is already taken. Please choose another."
        );
      }
      throw err;
    }
  }

  if (updatedUser && !updatedUser.username) {
    const ensured = await ensureUserUsername(updatedUser);
    if (ensured) updatedUser = { ...updatedUser, username: ensured };
  }

  return toPublicUser(updatedUser);
}

/** Checks which Firebase sign-in method produced the token ("password" or "google.com"). */
export function assertProvider(decoded, expected) {
  const provider = decoded.firebase?.sign_in_provider;
  if (provider !== expected) {
    throw new AppError(400, "WRONG_PROVIDER", "This endpoint does not match the sign-in method used.");
  }
}

async function ensureUserSettings(userId) {
  try {
    await UserSettings.updateOne(
      { user: userId },
      { $setOnInsert: { user: userId } },
      { upsert: true }
    );
  } catch (err) {
    if (err?.code !== 11000) throw err;
  }
}

/** Creates the MongoDB profile on first sign-in, updates it on later ones. Concurrency-safe. */
export async function upsertUserFromToken(decoded, { name, updateName = false } = {}) {
  const email = decoded.email?.toLowerCase();
  if (!email) throw new AppError(400, "EMAIL_REQUIRED", "Your account has no email address.");
  const provider = decoded.firebase?.sign_in_provider || "unknown";

  const allowedAdmins = (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  const isAdminEmail = Boolean(
    decoded.admin === true || (decoded.email_verified && allowedAdmins.includes(email))
  );

  const rawName = (name || decoded.name || email.split("@")[0] || "Learner").trim();
  const safeName = (rawName.length >= 1 ? rawName : "Learner").slice(0, 80);

  const applyExistingUpdate = async (existingDoc) => {
    if (existingDoc.status !== "active") {
      throw new AppError(403, "ACCOUNT_DISABLED", "This account is deactivated.");
    }
    const setFields = {
      firebaseUid: decoded.uid,
      lastLoginAt: new Date(),
    };
    if (updateName && typeof name === "string" && name.trim()) {
      setFields.name = safeName;
    }
    if (decoded.picture && !existingDoc.photoUrl) setFields.photoUrl = decoded.picture;
    if (isAdminEmail && existingDoc.role !== "admin") setFields.role = "admin";
    let updated = await User.findByIdAndUpdate(
      existingDoc._id,
      {
        $set: setFields,
        $addToSet: { authProviders: provider },
      },
      { new: true }
    ).lean();
    if (updated && !updated.username) {
      const username = await ensureUserUsername(updated);
      if (username) updated = { ...updated, username };
    }
    return updated;
  };

  // Single indexed lookup across firebaseUid / email instead of two sequential round-trips.
  const existing = await User.findOne({
    $or: [{ firebaseUid: decoded.uid }, { email }],
  })
    .select("_id firebaseUid email name username photoUrl role status")
    .lean();

  let user;
  let isNewUser = false;

  if (existing) {
    user = await applyExistingUpdate(existing);
  } else {
    isNewUser = true;
    const setFields = { lastLoginAt: new Date() };
    if (isAdminEmail) setFields.role = "admin";
    const initialUsername = await generateAvailableUsername({ name: safeName, email });
    try {
      user = await User.findOneAndUpdate(
        { firebaseUid: decoded.uid },
        {
          $setOnInsert: {
            firebaseUid: decoded.uid,
            email,
            name: safeName,
            username: initialUsername,
            photoUrl: decoded.picture || null,
          },
          $set: setFields,
          $addToSet: { authProviders: provider },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      ).lean();
    } catch (err) {
      // Handle concurrent first-launch API fan-out racing to insert the same uid or email.
      if (err?.code === 11000) {
        isNewUser = false;
        const winner = await User.findOne({
          $or: [{ firebaseUid: decoded.uid }, { email }],
        })
          .select("_id firebaseUid email name username photoUrl role status")
          .lean();
        if (!winner) throw err;
        user = await applyExistingUpdate(winner);
      } else {
        throw err;
      }
    }

    await ensureUserSettings(user._id);
  }

  return { user, isNewUser };
}

/** Deletes app data first, then the Firebase account. Safe to retry if a step fails. */
export async function deleteAccount(decoded) {
  const user = await User.findOne({ firebaseUid: decoded.uid }).select("_id").lean();
  if (user) {
    await Promise.all([
      UserSettings.deleteOne({ user: user._id }),
      User.deleteOne({ _id: user._id }),
    ]);
  }
  try {
    await adminAuth().deleteUser(decoded.uid);
  } catch (err) {
    if (err?.code !== "auth/user-not-found") throw err;
  }
}
