// How an AgencyZoom Service Center ticket becomes a row in az_service_tickets. No network and no database here, so
// tests/unit/service-tickets.mjs can check the rules directly.

export const ALERTS = ["NonPay Pending Cancel", "Missing Documents", "Underwriting", "Retention/Non-Renewal", "Expired/Cancelled", "Invalid Payment", "Earned Premium Due", "Other Critical Alert"];

const squash = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
/** AgencyZoom text (some of it HTML) as one plain line. A full card number is never kept: only its last four digits. */
export function clean(v, max = 600) {
  const s = String(v ?? "").replace(/<\s*(br|\/p|\/div|\/li)[^>]*>/gi, " ").replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&quot;/gi, '"').replace(/&#0?39;/g, "'").replace(/&amp;/gi, "&")
    .replace(/\b(?:\d[ -]?){11,15}(\d{4})\b/g, "card ending $1").replace(/\s+/g, " ").trim();
  return s ? s.slice(0, max) : null;
}
const isoDay = (v) => (/^\d{4}-\d{2}-\d{2}/.test(String(v || "")) ? String(v).slice(0, 10) : null);
/** AgencyZoom timestamps ("2026-04-28 16:00:37") are UTC, with no zone written */
const stamp = (v) => {
  if (!isoDay(v)) return null;
  const s = String(v), d = new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(s) && s.length > 10 ? s : s.replace(" ", "T") + (s.length > 10 ? "Z" : "T12:00:00Z"));
  return isNaN(d.getTime()) ? null : d.toISOString();
};
const field = (t, rx) => {
  for (const f of Array.isArray(t.customFields) ? t.customFields : []) {
    if (!rx.test(String(f?.fieldName || "").trim())) continue;
    const v = clean([].concat(f.fieldValue ?? []).filter((x) => x != null && x !== "").join(", "));
    if (v) return v;
  }
  return null;
};

// words that name an alert whatever category the ticket was filed under
const STRONG = [
  ["Invalid Payment", /invalid (payment|pmt|bank|card|account)|(payment|pmt|check|eft|ach)( was| is)? (returned|declined|rejected)|returned (payment|check)|\bnsf\b|insufficient funds/i],
  ["Earned Premium Due", /earned premium/i],
  ["NonPay Pending Cancel", /non[ -]?pay|pending cancel/i],
  ["Retention/Non-Renewal", /non[ -]?renew/i],
  ["Underwriting", /underwriting/i],
  ["Missing Documents", /missing (doc|sign|proof|application|form)|(documents?|documentation|signatures?) (is |are )?(needed|due|required|missing)/i],
];
// the agency's AgencyZoom categories (GET /v1/api/service-categories) that are alerts
const BY_CATEGORY = [
  ["NonPay Pending Cancel", /pending cancel|^[1-4] pay$|^monthly$|^mortgagee bill$/i],
  ["Missing Documents", /^missing the /i],
  ["Underwriting", /inspection|carrier request/i],
  ["Retention/Non-Renewal", /non[ -]?renew/i],
];
const BY_PIPELINE = [["NonPay Pending Cancel", /^late payments?$/i], ["Missing Documents", /^missing documents?$/i], ["Underwriting", /^inspections?$/i]];
// everyday service work: only an alert when its subject says so
const ROUTINE = /renewal|policy change|^requested to|claim|coi|driver|insured|coverage change|question|remarket|client cancel/i;

/** which critical alert a ticket is, or null for everyday service work */
export function alertOf({ subject, category, pipeline, stage, priority, description }) {
  const exact = ALERTS.find((a) => squash(a) === squash(category));
  if (exact) return exact;
  if (/^late payments?$/i.test(pipeline || "") && /cancell?ed|reinstate/i.test(stage || "")) return "Expired/Cancelled";
  const s = subject || "", hit = (list, v) => list.find(([, rx]) => rx.test(v || ""))?.[0];
  const found = hit(STRONG, s) || hit(BY_CATEGORY, category) || hit(BY_PIPELINE, pipeline);
  if (found) return found;
  if (!ROUTINE.test(category || "") && /\b(expired|cancell?ed|lapsed?)\b|reinstat/i.test(s)) return "Expired/Cancelled";
  // the team files some alerts under everyday categories (General, COI) and marks them Urgent, or says so in the description.
  // A bare "APEX" only counts in the subject: descriptions mention it for routine work ("verify in APEX").
  return /critical alert|\bapex\b/i.test(s) || /critical alert/i.test(description || "") || /^urgent\b/i.test(priority || "") ? "Other Critical Alert" : null;
}

// An outcome is a result ("payment collected", "carrier approved"), not an attempt ("left voicemail") or a hope ("will pay Friday").
const RESULT = /\b(paid|pmt made|payment (was |has been )?(made|collected|received|posted|processed|taken|cleared)|collected|received|approved|reinstated|retained|renewed|rewritten|rewrote|removed|rescinded|waived|cancell?ed|signed|uploaded|accepted|declined|replaced|bound|saved|confirmed)\b/i;
const ATTEMPT = /voice ?mail|\blvm\b|\bvm\b|left (a |him |her |them )?(message|msg)|no answer|\bcall(ed|ing)?\b|e-?mail(ed)?\b|\btext(ed)?\b|reach(ed)? out|follow(ed|ing)?[ -]?up|\bsent\b|reminder/i;
const NOT_YET = /\b(not|never|no|hasn'?t|haven'?t|didn'?t|isn'?t|wasn'?t|can'?t|won'?t|will|would|should|need(s|ed)?|await(ing)?|wait(ing)?|pending|until|if|once|when|to be|to get|promised?|requested|asked|trying|unable|says?|said|scheduled|unless)\b/i;
const clauses = (s) => String(s || "").split(/[.;,\n!?]|\s[-–—]\s|\b(?:then|and|but)\b/i).map((x) => x.trim()).filter(Boolean);
const showsResult = (s) => clauses(s).some((c) => RESULT.test(c) && !NOT_YET.test(c));

const UNFINISHED = /shot clock|unable to/i; // AgencyZoom closed it on a timer, or whoever closed it couldn't finish it
const DEFINITE = /^renewal: |^rewrite |^cancelled by |nonrenewal/i; // the resolution itself is the outcome

/** the ticket's outcome in words, and whether it is a confirmed result */
export function outcomeOf({ closed, resolution, text }) {
  if (!closed) return { outcome: text || null, confirmed: showsResult(text) };
  const unfinished = UNFINISHED.test(resolution || ""), definite = DEFINITE.test(resolution || "");
  const wrote = !!text && (showsResult(text) || !(ATTEMPT.test(text) || NOT_YET.test(text) || /^(done|ok|completed?|closed?|resolved|n\/?a)\.?$/i.test(text)));
  return { outcome: [definite ? resolution : null, text].filter(Boolean).join(" · ") || null, confirmed: !unfinished && (definite || wrote) };
}

/** one AgencyZoom ticket as an az_service_tickets row (the agency and seen_at are added by the sync) */
export function ticketRow(t, look) {
  const closed = Number(t.status) === 2;
  const category = clean(t.categoryName) || look.categories.get(String(t.categoryId)) || null;
  const known = look.stages.get(String(t.workflowStageId));
  const pipeline = clean(t.workflowName) || known?.pipeline || null, stage = clean(t.workflowStageName) || known?.name || null;
  const subject = clean(t.subject, 300), description = clean(t.serviceDesc);
  const priority = clean(t.priorityName) || look.priorities.get(String(t.priorityId)) || null;
  const resolution = look.resolutions.get(String(t.resolutionId)) || null;
  const text = field(t, /^(confirmed |latest )?outcome$/i) || clean(t.resolutionDesc);
  const { outcome, confirmed } = outcomeOf({ closed, resolution, text });
  const emp = look.employees.get(String(t.csr));
  const amount = Number(String(field(t, /\$ ?due|amount due|premium due/i) || "").replace(/[$,\s]/g, ""));
  return {
    ticket_id: String(t.id), customer_id: t.householdId == null ? null : String(t.householdId),
    client: clean(t.name) || clean([t.householdFirstname, t.householdLastname].filter(Boolean).join(" ")) || "(no name)",
    subject, description, az_category: category, alert_category: alertOf({ subject, category, pipeline, stage, priority, description }),
    pipeline, stage, status: closed ? "Resolved" : (known?.first || /^new\b/i.test(stage || "")) ? "New" : "In Progress",
    owner: clean([t.csrFirstname, t.csrLastname].filter(Boolean).join(" ")) || emp?.name || null, owner_active: emp ? emp.active : null,
    priority,
    due_date: isoDay(t.dueDate), amount_due: amount > 0 ? amount : null, opened_at: stamp(t.createDate), resolved_at: closed ? stamp(t.completeDate) : null,
    resolution, outcome, outcome_confirmed: confirmed, next_step: field(t, /^next step(s)?( note)?$/i), modified_at: stamp(t.modifyDate),
  };
}
