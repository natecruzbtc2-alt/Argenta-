const cors = (origin, env) => ({
  "Access-Control-Allow-Origin": origin === (env.ALLOWED_ORIGIN || "https://integra-58639.web.app") ? origin : "https://integra-58639.web.app",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin"
});
const json = (data, status, headers) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", ...headers } });
const fsBase = project => `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents`;
const val = v => v?.stringValue ?? v?.integerValue ?? v?.doubleValue ?? v?.booleanValue ?? v?.timestampValue ?? null;
function decode(doc) { return Object.fromEntries(Object.entries(doc?.fields || {}).map(([k,v]) => [k,val(v)])); }
function fv(v) {
  if (typeof v === "string") return { stringValue: v };
  if (typeof v === "boolean") return { booleanValue: v };
  if (Number.isInteger(v)) return { integerValue: String(v) };
  if (typeof v === "number") return { doubleValue: v };
  return { nullValue: null };
}
async function fbGet(path, token, project) {
  const r = await fetch(`${fsBase(project)}/${path}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(`Firestore read failed (${r.status}).`);
  return r.json();
}
async function fbPatch(path, token, project, fields, updateTime) {
  const mask = Object.keys(fields).map(k => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join("&");
  const url = `${fsBase(project)}/${path}?${mask}&currentDocument.updateTime=${encodeURIComponent(updateTime)}`;
  const r = await fetch(url, { method: "PATCH", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(fields).map(([k,v]) => [k,fv(v)])) }) });
  if (!r.ok) throw new Error(`Firestore update failed (${r.status}).`);
  return r.json();
}
async function identify(token, env) {
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${env.FIREBASE_API_KEY}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken: token }) });
  if (!r.ok) throw new Error("Your sign-in session could not be verified.");
  const data = await r.json();
  const user = data.users?.[0];
  if (!user || !user.email) throw new Error("The administrator account could not be verified.");
  return user;
}
async function customerEmail(uid, token, env) {
  if (!uid || typeof uid !== "string") throw new Error("The withdrawal has no valid customer reference.");
  const profile = decode(await fbGet(`customerProfiles/${encodeURIComponent(uid)}`, token, env.FIREBASE_PROJECT_ID));
  if (!profile.email || typeof profile.email !== "string") throw new Error("The customer profile has no email address.");
  return profile.email;
}
async function sendApprovalEmail(env, recipient, request, id) {
  const amount = (Number(request.amountMinor) / 100).toFixed(2);
  const currency = String(request.currency || "EUR");
  const destination = String(request.destinationLabel || "Your saved withdrawal destination");
  const subject = "Your Argenta withdrawal request has been approved";
  const html = `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#17251f"><div style="background:#123d2b;padding:28px;color:white;font-size:22px;font-weight:bold">ARGENTA</div><div style="padding:30px 24px"><p style="color:#26734d;font-weight:bold;letter-spacing:1px">APPROVAL CONFIRMATION</p><h1 style="font-size:25px">Your withdrawal request is approved.</h1><p>Your withdrawal request has been approved by the Argenta operations team. This message confirms approval only; it does not mean funds have been transferred or received.</p><div style="background:#f4f7f4;padding:18px;border-radius:8px"><p><b>Amount:</b> ${amount} ${currency}</p><p><b>Destination:</b> ${destination.replace(/[<>]/g,"")}</p><p><b>Reference:</b> ${id}</p><p><b>Approved:</b> ${new Date().toUTCString()}</p></div><p style="font-size:12px;color:#77847b">If you did not request this withdrawal, contact support@vaultx-crypto.com.</p></div></div>`;
  const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ from: "Argenta <support@vaultx-crypto.com>", to: [recipient], subject, html }) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.message || "Resend could not send the approval email.");
  return data.id || "";
}
export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const headers = cors(origin, env);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (origin && origin !== (env.ALLOWED_ORIGIN || "https://integra-58639.web.app")) return json({ error: "Origin not allowed." }, 403, headers);
    if (request.method !== "POST") return json({ error: "Method not allowed." }, 405, headers);
    if (!env.RESEND_API_KEY || !env.FIREBASE_API_KEY || !env.FIREBASE_PROJECT_ID) return json({ error: "Worker configuration is incomplete." }, 503, headers);
    try {
      const url = new URL(request.url);
      const match = url.pathname.match(/^\/withdrawals\/([^/]+)\/(approve|reject)$/);
      if (!match) return json({ error: "Route not found." }, 404, headers);
      const [, id, action] = match;
      if (!/^[A-Za-z0-9_-]{1,150}$/.test(id)) return json({ error: "Invalid withdrawal reference." }, 400, headers);
      const auth = request.headers.get("Authorization") || "";
      const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
      if (!token) return json({ error: "Sign-in required." }, 401, headers);
      const user = await identify(token, env);
      const adminDoc = await fbGet(`adminUsers/${user.localId}`, token, env.FIREBASE_PROJECT_ID);
      if (decode(adminDoc).enabled !== true) return json({ error: "Administrator access required." }, 403, headers);
      const path = `withdrawalRequests/${id}`;
      const current = await fbGet(path, token, env.FIREBASE_PROJECT_ID);
      const data = decode(current);
      if (data.status !== "pending") return json({ error: "This withdrawal is no longer pending.", status: data.status }, 409, headers);
      if (action === "reject") {
        await fbPatch(path, token, env.FIREBASE_PROJECT_ID, { status: "rejected", reviewedBy: user.localId, reviewedAt: new Date().toISOString() }, current.updateTime);
        return json({ ok: true, status: "rejected", emailSent: false }, 200, headers);
      }
      const safeLookupRetry = data.emailStatus === "failed" && data.emailError === "The customer account could not be verified.";
      if (data.emailStatus && data.emailStatus !== "not_sent" && !safeLookupRetry) return json({ error: "An approval email has already been started for this request." }, 409, headers);
      // Claim the email attempt while leaving the withdrawal pending.
      // The optimistic update-time precondition prevents concurrent approvals.
      await fbPatch(path, token, env.FIREBASE_PROJECT_ID, { emailStatus: "sending" }, current.updateTime);

      let emailId;
      try {
        const recipient = await customerEmail(data.ownerUid, token, env);
        emailId = await sendApprovalEmail(env, recipient, data, id);
      } catch (emailError) {
        // Fail closed: an email failure must never approve the withdrawal.
        const latest = await fbGet(path, token, env.FIREBASE_PROJECT_ID).catch(() => null);
        if (latest?.updateTime && decode(latest).status === "pending" && decode(latest).emailStatus === "sending") {
          await fbPatch(path, token, env.FIREBASE_PROJECT_ID, {
            emailStatus: "failed",
            emailError: String(emailError.message || "Approval email failed.").slice(0, 500)
          }, latest.updateTime).catch(() => {});
        }
        return json({
          error: "Approval email could not be sent. The withdrawal remains pending and requires review.",
          status: "pending",
          emailSent: false
        }, 502, headers);
      }

      // Only mark approved after Resend confirms the email was accepted.
      // If this Firestore write fails, leave the request pending/sending for
      // manual reconciliation rather than falsely reporting approval.
      const latest = await fbGet(path, token, env.FIREBASE_PROJECT_ID);
      const latestData = decode(latest);
      if (latestData.status !== "pending" || latestData.emailStatus !== "sending") {
        return json({ error: "The email was sent, but the withdrawal state changed. Manual reconciliation is required.", status: latestData.status || "unknown", emailSent: true }, 409, headers);
      }
      await fbPatch(path, token, env.FIREBASE_PROJECT_ID, {
        status: "approved",
        reviewedBy: user.localId,
        reviewedAt: new Date().toISOString(),
        emailStatus: "sent",
        emailSentAt: new Date().toISOString(),
        emailProviderId: emailId
      }, latest.updateTime);
      return json({ ok: true, status: "approved", emailSent: true }, 200, headers);
    } catch (error) {
      return json({ error: error.message || "Request failed." }, 400, headers);
    }
  }
};
