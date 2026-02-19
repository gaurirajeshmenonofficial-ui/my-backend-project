require("dotenv").config();
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const admin = require("firebase-admin");

/* ==============================
   🔐 FIREBASE INITIALIZATION
============================== */

const serviceAccount = require("./serviceAccountKey.json");

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const db = admin.firestore();
const app = express();

/* ==============================
   🛡 SECURITY MIDDLEWARE
============================== */

app.use(helmet());
app.use(cors());
app.use(express.json({ limit: "10kb" })); // Added limit

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
});

app.use(limiter);

/* ==============================
   🔐 VERIFY USER MIDDLEWARE
============================== */

const verifyUser = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const idToken = authHeader.split("Bearer ")[1];

    const decodedToken = await admin.auth().verifyIdToken(idToken);
    req.user = decodedToken;

    next();
  } catch (error) {
    return res.status(401).json({ message: "Invalid or expired token" });
  }
};

/* ==============================
   👑 REQUIRE ADMIN MIDDLEWARE
============================== */

const requireAdmin = (req, res, next) => {
  if (req.user.admin !== true) {
    return res.status(403).json({ message: "Access denied (Admin only)" });
  }
  next();
};

/* ==============================
   🗳 VOTE API (Transaction Safe)
============================== */

app.post("/api/vote", verifyUser, async (req, res) => {
  try {
    const userId = req.user.uid;
    const name = req.user.displayName || "Anonymous";
    const { candidateId, linkedInProfile } = req.body;

    if (!candidateId || !linkedInProfile) {
      return res.status(400).json({
        message: "Candidate ID and LinkedIn profile required",
      });
    }

    if (!linkedInProfile.includes("linkedin.com")) {
      return res.status(400).json({
        message: "Invalid LinkedIn profile URL",
      });
    }

    const voterRef = db.collection("voters").doc(userId);
    const candidateRef = db.collection("candidates").doc(candidateId);

    await db.runTransaction(async (transaction) => {
      const voterDoc = await transaction.get(voterRef);

      if (voterDoc.exists) {
        throw new Error("You have already voted");
      }

      const candidateDoc = await transaction.get(candidateRef);

      if (!candidateDoc.exists) {
        throw new Error("Candidate not found");
      }

      transaction.set(voterRef, {
        name,
        linkedInProfile,
        candidateId,
        votedAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      transaction.update(candidateRef, {
        votes: admin.firestore.FieldValue.increment(1),
      });
    });

    res.status(200).json({ message: "Vote successful!" });
  } catch (error) {
    res.status(400).json({
      message: error.message || "Voting failed",
    });
  }
});

/* ==============================
   👥 GET ALL CANDIDATES
============================== */

app.get("/api/candidates", async (req, res) => {
  try {
    const snapshot = await db.collection("candidates").get();

    const candidates = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));

    res.status(200).json(candidates);
  } catch (error) {
    res.status(500).json({
      message: "Error fetching candidates",
      error: error.message,
    });
  }
});

/* ==============================
   📋 GET ALL VOTERS (ADMIN ONLY)
============================== */

app.get("/api/voters", verifyUser, requireAdmin, async (req, res) => {
  try {
    const snapshot = await db.collection("voters").get();

    const voters = snapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        userId: doc.id,
        name: data.name,
        linkedInProfile: data.linkedInProfile,
        candidateId: data.candidateId,
        votedAt: data.votedAt,
      };
    });

    res.status(200).json(voters);
  } catch (error) {
    res.status(500).json({
      message: "Error fetching voters",
      error: error.message,
    });
  }
});

/* ==============================
   👑 TEMP: MAKE USER ADMIN
   ⚠ DELETE AFTER SETUP
============================== */

app.post("/make-admin", verifyUser, requireAdmin, async (req, res) => {
  try {
    const { uid } = req.body;

    if (!uid) {
      return res.status(400).json({ message: "UID required" });
    }

    await admin.auth().setCustomUserClaims(uid, { admin: true });

    res.status(200).json({ message: "User is now admin!" });
  } catch (error) {
    res.status(500).json({
      message: "Error setting admin",
      error: error.message,
    });
  }
});

/* ==============================
   ❤️ HEALTH CHECK
============================== */

app.get("/", (req, res) => {
  res.send("Voting Backend Running ✅");
});

/* ==============================
   🚀 START SERVER
============================== */

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});