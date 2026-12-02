const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { defineSecret, defineString } = require("firebase-functions/params");
const admin = require("firebase-admin");

admin.initializeApp();
const db = admin.firestore();

const RAPIDAPI_KEY = defineSecret("RAPIDAPI_KEY");
const RAPIDAPI_HOST = defineString("RAPIDAPI_HOST");
const BOOTSTRAP_ADMIN_EMAIL = "xtriomazibuko@gmail.com";

function validateHost(host) {
  if (!host || !/^[a-zA-Z0-9.-]+$/.test(host) || host === "localhost") {
    throw new HttpsError("failed-precondition", "RAPIDAPI_HOST is not configured validly.");
  }
  return host;
}

function sanitizePath(rawPath) {
  if (typeof rawPath !== "string" || !rawPath.startsWith("/") || rawPath.includes("..") || /\s/.test(rawPath)) {
    throw new HttpsError("invalid-argument", "Invalid RapidAPI endpoint path configured.");
  }
  return rawPath;
}

async function assertActiveUser(auth) {
  if (!auth) {
    throw new HttpsError("unauthenticated", "Authentication is required.");
  }
  const userSnap = await db.collection("users").doc(auth.uid).get();
  if (userSnap.exists && userSnap.data().accountStatus === "suspended") {
    throw new HttpsError("permission-denied", "Account is suspended.");
  }
  return {
    uid: auth.uid,
    email: (auth.token.email || "").toLowerCase(),
    emailVerified: Boolean(auth.token.email_verified),
    userData: userSnap.exists ? userSnap.data() : { membership: "free", role: "user" },
  };
}

async function assertAdmin(auth) {
  const user = await assertActiveUser(auth);
  if (!user.emailVerified) {
    throw new HttpsError("permission-denied", "Verified email required.");
  }
  if (user.email === BOOTSTRAP_ADMIN_EMAIL) return user;
  const adminSnap = await db.collection("admins").doc(auth.uid).get();
  if (!adminSnap.exists) {
    throw new HttpsError("permission-denied", "Administrator privileges required.");
  }
  return user;
}

async function getApiEndpointSettings() {
  const doc = await db.collection("settings").doc("rapidapi_endpoints").get();
  if (doc.exists) return doc.data();
  const legacy = await db.collection("settings").doc("apiConfig").get();
  return legacy.exists ? legacy.data() : {};
}

async function callRapidApi(path, queryParams = {}, options = {}) {
  const key = RAPIDAPI_KEY.value();
  const host = validateHost(RAPIDAPI_HOST.value());
  if (!key) {
    throw new HttpsError("failed-precondition", "RAPIDAPI_KEY secret is not configured.");
  }
  const safePath = sanitizePath(path);
  const url = new URL(`https://${host}${safePath}`);
  const method = options.method === "POST" ? "POST" : "GET";
  if (method === "GET") {
    for (const [k, v] of Object.entries(queryParams)) {
      if (v !== undefined && v !== null) {
        url.searchParams.set(k, String(v));
      }
    }
  }
  const headers = {
    "x-rapidapi-key": key,
    "x-rapidapi-host": host,
    Accept: "application/json",
  };
  const init = { method, headers };
  if (method === "POST" && options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(options.body);
  }
  const resp = await fetch(url.toString(), init);
  if (!resp.ok) {
    throw new HttpsError("internal", `RapidAPI provider returned HTTP ${resp.status}`);
  }
  return resp.json();
}

exports.searchMovies = onCall({ secrets: [RAPIDAPI_KEY] }, async (request) => {
  await assertActiveUser(request.auth);
  const query = typeof request.data?.query === "string" ? request.data.query.trim() : "";
  if (!query) throw new HttpsError("invalid-argument", "query is required.");
  const cfg = await getApiEndpointSettings();
  const host = (cfg.rapidApiHost || RAPIDAPI_HOST.value() || "").toLowerCase();
  const searchPath =
    cfg.rapidApiSearchPath || (host === "youtube138.p.rapidapi.com" ? "/search/" : "");
  if (!searchPath) {
    throw new HttpsError("failed-precondition", "Configure rapidApiSearchPath in settings/rapidapi_endpoints first.");
  }
  if (cfg.searchHttpMethod === "POST") {
    const escaped = JSON.stringify(query).slice(1, -1);
    const tpl = cfg.searchBodyTemplate || `{"q":"{{query}}"}`;
    const rendered = tpl.split("{{query}}").join(escaped);
    let body;
    try {
      body = JSON.parse(rendered);
    } catch {
      throw new HttpsError("invalid-argument", "Invalid searchBodyTemplate JSON.");
    }
    return callRapidApi(searchPath, {}, { method: "POST", body });
  }
  const paramName =
    cfg.searchQueryParam || (host === "youtube138.p.rapidapi.com" ? "q" : "query");
  return callRapidApi(searchPath, { [paramName]: query });
});

exports.getMovieDetails = onCall({ secrets: [RAPIDAPI_KEY] }, async (request) => {
  await assertActiveUser(request.auth);
  const id = typeof request.data?.id === "string" ? request.data.id.trim() : "";
  if (!id) throw new HttpsError("invalid-argument", "id is required.");
  const cfg = await getApiEndpointSettings();
  if (!cfg.rapidApiDetailsPath) {
    throw new HttpsError("failed-precondition", "Configure rapidApiDetailsPath in settings/rapidapi_endpoints first.");
  }
  if (cfg.rapidApiDetailsPath.includes("{id}")) {
    return callRapidApi(cfg.rapidApiDetailsPath.replace("{id}", encodeURIComponent(id)));
  }
  return callRapidApi(cfg.rapidApiDetailsPath, { id });
});

exports.getSeriesDetails = onCall({ secrets: [RAPIDAPI_KEY] }, async (request) => {
  await assertActiveUser(request.auth);
  const id = typeof request.data?.id === "string" ? request.data.id.trim() : "";
  if (!id) throw new HttpsError("invalid-argument", "id is required.");
  const cfg = await getApiEndpointSettings();
  if (!cfg.rapidApiSeriesPath) {
    throw new HttpsError("failed-precondition", "Configure rapidApiSeriesPath in settings/apiConfig first.");
  }
  return callRapidApi(cfg.rapidApiSeriesPath.replace("{id}", encodeURIComponent(id)));
});

exports.getEpisodes = onCall({ secrets: [RAPIDAPI_KEY] }, async (request) => {
  await assertActiveUser(request.auth);
  const id = typeof request.data?.id === "string" ? request.data.id.trim() : "";
  if (!id) throw new HttpsError("invalid-argument", "id is required.");
  const cfg = await getApiEndpointSettings();
  if (!cfg.rapidApiEpisodesPath) {
    throw new HttpsError("failed-precondition", "Configure rapidApiEpisodesPath in settings/apiConfig first.");
  }
  return callRapidApi(cfg.rapidApiEpisodesPath.replace("{id}", encodeURIComponent(id)));
});

exports.getStreamingSources = onCall({ secrets: [RAPIDAPI_KEY] }, async (request) => {
  const user = await assertActiveUser(request.auth);
  const movieId = typeof request.data?.movieId === "string" ? request.data.movieId.trim() : "";
  if (!movieId) throw new HttpsError("invalid-argument", "movieId is required.");

  const movieSnap = await db.collection("movies").doc(movieId).get();
  if (movieSnap.exists && movieSnap.data().membershipRequired === "premium") {
    if (user.userData.membership !== "premium") {
      throw new HttpsError("permission-denied", "Premium membership required.");
    }
  }

  const sourcesSnap = await db
    .collection("streamingSources")
    .where("movieId", "==", movieId)
    .where("availability", "==", "available")
    .get();

  const sources = sourcesSnap.docs
    .map((d) => d.data())
    .filter((s) => s.membershipRequired === "free" || user.userData.membership === "premium");

  return { authorized: true, sources };
});

exports.checkMembership = onCall(async (request) => {
  const user = await assertActiveUser(request.auth);
  return {
    uid: user.uid,
    membership: user.userData.membership || "free",
    accountStatus: user.userData.accountStatus || "active",
    subscriptionExpiry: user.userData.subscriptionExpiry || null,
  };
});

exports.adminImportMovie = onCall(async (request) => {
  await assertAdmin(request.auth);
  const payload = request.data || {};
  if (!payload.movieId || !payload.title) {
    throw new HttpsError("invalid-argument", "movieId and title are required.");
  }
  const now = admin.firestore.FieldValue.serverTimestamp();
  await db.collection("movies").doc(payload.movieId).set(
    {
      movieId: payload.movieId,
      title: String(payload.title).slice(0, 200),
      description: String(payload.description || "").slice(0, 4000),
      posterUrl: String(payload.posterUrl || "").slice(0, 1000),
      backdropUrl: String(payload.backdropUrl || "").slice(0, 1000),
      releaseDate: String(payload.releaseDate || "").slice(0, 32),
      genres: Array.isArray(payload.genres) ? payload.genres.slice(0, 10) : [],
      duration: Number(payload.duration || 0),
      rating: Number(payload.rating || 0),
      membershipRequired: payload.membershipRequired === "premium" ? "premium" : "free",
      featured: Boolean(payload.featured),
      metadataProvider: String(payload.metadataProvider || "rapidapi"),
      metadataProviderId: String(payload.metadataProviderId || ""),
      createdAt: now,
      updatedAt: now,
    },
    { merge: true }
  );
  return { ok: true, movieId: payload.movieId };
});
