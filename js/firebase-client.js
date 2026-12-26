import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  addDoc,
  deleteDoc,
  collection,
  query,
  where,
  getDocs,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

export const OperationType = Object.freeze({
  CREATE: "create",
  UPDATE: "update",
  DELETE: "delete",
  LIST: "list",
  GET: "get",
  WRITE: "write",
});

export function handleFirestoreError(error, operationType, path) {
  const u = auth.currentUser;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u?.uid || null,
      email: u?.email || null,
      emailVerified: u?.emailVerified ?? null,
      isAnonymous: u?.isAnonymous ?? null,
      tenantId: u?.tenantId || null,
      providerInfo:
        u?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
  };
  console.error("Firestore Error:", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function getStandaloneUrl() {
  const url = new URL(window.location.href);
  if (url.hostname === "127.0.0.1") {
    url.hostname = "localhost";
  }
  return url.toString();
}

export function renderAuthFallbackLink(container) {
  if (!container) return;
  const href = getStandaloneUrl();
  container.innerHTML = "";
  const msg = document.createElement("div");
  msg.className = "alert alert-warning small mt-3 mb-0";
  msg.setAttribute("role", "alert");
  msg.append("Popup sign-in is blocked in this preview window. ");
  const link = document.createElement("a");
  link.href = href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.className = "fw-semibold alert-link";
  link.textContent = "Open in Browser to Sign In";
  msg.appendChild(link);
  container.appendChild(msg);
}

export async function signInWithGoogle(fallbackContainer = null) {
  // Normalize 127.0.0.1 -> localhost for Firebase Auth pre-authorized domain
  const currentUrl = new URL(window.location.href);
  if (currentUrl.hostname === "127.0.0.1") {
    currentUrl.hostname = "localhost";
    window.location.replace(currentUrl.toString());
    return null;
  }

  try {
    const cred = await signInWithPopup(auth, googleProvider);
    return cred.user;
  } catch (err) {
    const code = err?.code || "";
    if (
      code === "auth/popup-blocked" ||
      code === "auth/popup-closed-by-user" ||
      code === "auth/cancelled-popup-request" ||
      code === "auth/unauthorized-domain"
    ) {
      if (fallbackContainer) {
        renderAuthFallbackLink(fallbackContainer);
      }
    }
    throw err;
  }
}

export async function logOut() {
  await signOut(auth);
}

export async function ensureUserProfile(user, extraFields = null) {
  if (!user) return null;
  const ref = doc(db, "users", user.uid);
  let snap;
  try {
    snap = await getDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
  }

  const now = serverTimestamp();
  const baseEmail = (user.email || "").trim().slice(0, 320);
  const safeDisplayName = (user.displayName || "").trim().slice(0, 120);

  if (!snap.exists()) {
    const docData = {
      uid: user.uid,
      email: baseEmail,
      displayName: safeDisplayName,
      companyName: ((extraFields?.companyName ?? safeDisplayName) || "").trim().slice(0, 150),
      phone: (extraFields?.phone || "").trim().slice(0, 30),
      estdDate: (extraFields?.estdDate || "").trim().slice(0, 20),
      companyType: (extraFields?.companyType || "").trim().slice(0, 40),
      sector: (extraFields?.sector || "").trim().slice(0, 60),
      address: (extraFields?.address || "").trim().slice(0, 250),
      city: (extraFields?.city || "").trim().slice(0, 100),
      state: (extraFields?.state || "").trim().slice(0, 80),
      pinCode: (extraFields?.pinCode || "").trim().slice(0, 10),
      createdAt: now,
      updatedAt: now,
    };
    try {
      await setDoc(ref, docData);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}`);
    }
    return docData;
  }

  if (extraFields) {
    const existing = snap.data();
    const updated = {
      uid: existing.uid,
      email: existing.email,
      displayName: safeDisplayName || existing.displayName || "",
      companyName: (extraFields.companyName ?? existing.companyName ?? "").trim().slice(0, 150),
      phone: (extraFields.phone ?? existing.phone ?? "").trim().slice(0, 30),
      estdDate: (extraFields.estdDate ?? existing.estdDate ?? "").trim().slice(0, 20),
      companyType: (extraFields.companyType ?? existing.companyType ?? "").trim().slice(0, 40),
      sector: (extraFields.sector ?? existing.sector ?? "").trim().slice(0, 60),
      address: (extraFields.address ?? existing.address ?? "").trim().slice(0, 250),
      city: (extraFields.city ?? existing.city ?? "").trim().slice(0, 100),
      state: (extraFields.state ?? existing.state ?? "").trim().slice(0, 80),
      pinCode: (extraFields.pinCode ?? existing.pinCode ?? "").trim().slice(0, 10),
      createdAt: existing.createdAt,
      updatedAt: now,
    };
    try {
      await setDoc(ref, updated);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    }
    return updated;
  }

  return snap.data();
}

export async function getUserProfile(uid) {
  if (!uid) return null;
  try {
    const snap = await getDoc(doc(db, "users", uid));
    return snap.exists() ? snap.data() : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }
}

export async function saveCalculationToCloud(result, rawInputs) {
  const user = auth.currentUser;
  if (!user) throw new Error("Sign in required to save calculations.");

  const clampMap = (obj, limits) => {
    const out = {};
    Object.keys(limits).forEach((k) => {
      const val = obj?.[k];
      out[k] = typeof val === "number" ? val : String(val ?? "").slice(0, limits[k]);
    });
    return out;
  };

  const safeInputs = {
    org: clampMap(rawInputs?.org, {
      companyName: 150, sector: 60, state: 80, period: 20,
      financialYear: 20, employees: 30, revenueCrore: 30,
    }),
    scope1: clampMap(rawInputs?.scope1, {
      dieselStationaryL: 30, pngQty: 30, pngUnit: 20, lpgQty: 30, lpgUnit: 20,
      keroseneL: 30, petrolMobileL: 30, dieselMobileL: 30, cngMobileKg: 30,
      fleetCarKm: 30, fleetVanKm: 30, refrigerantType: 30, refrigerantKg: 30,
    }),
    scope2: clampMap(rawInputs?.scope2, {
      gridElectricity: 30, gridUnit: 20, greenPowerKwh: 30, solarKwh: 30,
    }),
    scope3: clampMap(rawInputs?.scope3, {
      flightDomesticPkm: 30, flightShortPkm: 30, flightLongPkm: 30, railTravelPkm: 30,
      taxiKm: 30, hotelNights: 30, commuteDaysPerYear: 30, commuteOneWayKm: 30,
      commuteTwoWheelerCount: 30, commutePetrolCarCount: 30, commuteDieselCarCount: 30,
      commuteEvCarCount: 30, commuteAutoCount: 30, commuteBusCount: 30,
      commuteMetroCount: 30, freightRoadTkm: 30, freightRailTkm: 30, freightSeaTkm: 30,
      freightAirTkm: 30, wasteLandfill: 30, wasteRecycled: 30, wasteUnit: 20,
      waterSupply: 30, waterUnit: 20,
    }),
  };

  const payload = {
    ownerId: user.uid,
    companyName: String(result.metadata.companyName || "My Organization").slice(0, 150),
    sector: String(result.metadata.sector || "Other").slice(0, 60),
    state: String(result.metadata.state || "Delhi").slice(0, 80),
    financialYear: String(result.metadata.financialYear || "FY2025-26").slice(0, 20),
    period: String(result.metadata.period || "annual").slice(0, 20),
    gridFactor: Number(result.metadata.gridFactor || 0.675),
    datasetVersion: String(result.metadata.datasetVersion || "1.0.0").slice(0, 20),
    inputs: safeInputs,
    totals: {
      scope1: Number(result.totals.scope1.toFixed(4)),
      scope2: Number(result.totals.scope2.toFixed(4)),
      scope2MarketBased: Number(result.totals.scope2MarketBased.toFixed(4)),
      hasMarketBased: Boolean(result.totals.hasMarketBased),
      scope3: Number(result.totals.scope3.toFixed(4)),
      total: Number(result.totals.total.toFixed(4)),
      scope1And2: Number(result.totals.scope1And2.toFixed(4)),
      renewableEnergySharePct: Number(result.totals.renewableEnergySharePct.toFixed(2)),
    },
    intensities: {
      scope12PerEmployee: result.intensities.scope12PerEmployee,
      totalPerEmployee: result.intensities.totalPerEmployee,
      scope12PerCroreINR: result.intensities.scope12PerCroreINR,
      totalPerCroreINR: result.intensities.totalPerCroreINR,
    },
    createdAt: serverTimestamp(),
  };

  try {
    const docRef = await addDoc(collection(db, "calculations"), payload);
    return docRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, "calculations");
  }
}

export async function listUserCalculations(uid) {
  if (!uid) return [];
  try {
    const q = query(collection(db, "calculations"), where("ownerId", "==", uid));
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    rows.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
    return rows;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, "calculations");
  }
}

export async function getCalculationById(calcId) {
  if (!calcId) return null;
  try {
    const snap = await getDoc(doc(db, "calculations", calcId));
    return snap.exists() ? { id: snap.id, ...snap.data() } : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `calculations/${calcId}`);
  }
}

export async function deleteCalculationById(calcId) {
  try {
    await deleteDoc(doc(db, "calculations", calcId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `calculations/${calcId}`);
  }
}

export async function saveOffsetPlanToCloud(plan) {
  const user = auth.currentUser;
  if (!user) throw new Error("Sign in required to save offsetting plans.");

  const payload = {
    ownerId: user.uid,
    companyName: String(plan.companyName || "My Organization").slice(0, 150),
    sourceLabel: String(plan.sourceLabel || "Calculator").slice(0, 100),
    grossTonnes: Number(plan.grossTonnes || 0),
    reductionPct: Number(plan.reductionPct || 0),
    residualTonnes: Number(plan.residualTonnes || 0),
    creditsNeeded: Number(plan.creditsNeeded || 0),
    portfolioLabel: String(plan.portfolioLabel || "").slice(0, 120),
    priceTier: String(plan.priceTier || "midINR").slice(0, 20),
    rateINR: Number(plan.rateINR || 0),
    annualBudgetINR: Number(plan.annualBudgetINR || 0),
    createdAt: serverTimestamp(),
  };

  try {
    const docRef = await addDoc(collection(db, "offset_plans"), payload);
    return docRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, "offset_plans");
  }
}

export async function listUserOffsetPlans(uid) {
  if (!uid) return [];
  try {
    const q = query(collection(db, "offset_plans"), where("ownerId", "==", uid));
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    rows.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
    return rows;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, "offset_plans");
  }
}

export async function deleteOffsetPlanById(planId) {
  try {
    await deleteDoc(doc(db, "offset_plans", planId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `offset_plans/${planId}`);
  }
}

// Re-export auth listener and expose shared bridge for non-module scripts
export { onAuthStateChanged };

window.VMFirebase = {
  auth,
  db,
  onAuthStateChanged,
  signInWithGoogle,
  renderAuthFallbackLink,
  logOut,
  ensureUserProfile,
  getUserProfile,
  saveCalculationToCloud,
  listUserCalculations,
  getCalculationById,
  deleteCalculationById,
  saveOffsetPlanToCloud,
  listUserOffsetPlans,
  deleteOffsetPlanById,
};
