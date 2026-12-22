// Supabase Edge Function: agencyzoom-tickets
//
// Keeps az_service_tickets the same as AgencyZoom's Service Center, for Critical Alerts on the Daily Huddle Report.
// AgencyZoom is the system of record: this only reads from it, and the app never edits a ticket.
//
// Runs hourly at :52 on weekdays (9:52 is the one before the 10 AM huddle), and when someone presses Refresh now. A pass
// is about 8 AgencyZoom calls, so it has its own button instead of using up the 3 full force refreshes.
//
// AgencyZoom calls, all GET (checked against the live account 12/21/2026):
//   /v1/api/serviceTicket/service-tickets/list?status=1|2&page=&pageSize=100  1 = open, 2 = completed; page starts at 0
//   /v1/api/service-categories, /service-resolutions, /service-priorities, /employees   the ticket list has ids, not names
//   /v1/api/pipelines-and-stages?type=service
// The API has no ticket activity log, so a ticket's outcome comes from its resolution note, or from ticket custom fields
// named "Confirmed Outcome" and "Next Step" when the agency has them.
//
// Who can call it: the schedule (x-cron-secret), or signed-in staff who see the agency's numbers. Deploy with JWT
// verification off, like the other scheduled functions; both kinds of caller are checked below.
// Secrets (already set): AGENCYZOOM_USERNAME, AGENCYZOOM_PASSWORD, CRON_SECRET.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { ticketRow } from "./map.js";

const AZ = "https://api.agencyzoom.com";
const PACE_MS = 600, BUDGET_MS = 120000, MAX_PAGES = 60, COOLDOWN_MS = 60000;
const SOURCE = "agencyzoom-tickets";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// deno-lint-ignore no-explicit-any
type Any = any;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: agency } = await db.from("agencies").select("id").eq("agencyzoom_sync", true).maybeSingle();
  if (!agency) return json({ ok: false, error: "No agency is set up for the AgencyZoom sync" }, 500);
  const A = agency.id as string;

  const secret = Deno.env.get("CRON_SECRET");
  const scheduled = !!secret && req.headers.get("x-cron-secret") === secret;
  if (!scheduled) {
    const { data: u } = await db.auth.getUser((req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, ""));
    if (!u?.user) return json({ ok: false, error: "Not signed in" }, 401);
    const { data: s } = await db.from("staff_accounts").select("role, active, access, agency_id").eq("user_id", u.user.id).maybeSingle();
    // the same rule as the database's staff_sees_numbers()
    const sees = s?.active && (["owner", "admin"].includes(s.role) || (s.role !== "new_hire" && !s.access?.commissions_only));
    if (!sees) return json({ ok: false, error: "Staff only" }, 403);
    if (s.agency_id !== A) return json({ ok: false, error: "AgencyZoom isn't connected for this agency." }, 403);
    // several people pressing Refresh at once share one read
    const { data: last } = await db.from("sync_log").select("id").eq("agency_id", A).eq("source", SOURCE).neq("status", "error")
      .gt("started_at", new Date(Date.now() - COOLDOWN_MS).toISOString()).limit(1);
    if (last?.length) return json({ ok: true, recent: true });
  }

  const t0 = Date.now(), startedAt = new Date().toISOString();
  const stats: Record<string, unknown> = { open: 0, resolved: 0, alerts: 0 };
  const { data: logRow } = await db.from("sync_log").insert({ agency_id: A, source: SOURCE, status: "running" }).select().single();
  const finish = (status: string, n = 0) => db.from("sync_log").update({ status, finished_at: new Date().toISOString(), records_pulled: n, details: stats }).eq("id", logRow?.id);
  try {
    const lr = await fetch(`${AZ}/v1/api/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: Deno.env.get("AGENCYZOOM_USERNAME"), password: Deno.env.get("AGENCYZOOM_PASSWORD") }) });
    const lb = await lr.json().catch(() => ({}));
    const token = lb.jwt || lb.token;
    if (!lr.ok || !token) throw new Error(`AgencyZoom login failed (${lr.status}). Check the AgencyZoom username/password saved in Supabase (Edge Functions > Secrets).`);
    let calls = 0;
    const get = async (path: string): Promise<Any> => {
      for (let attempt = 0; ; attempt++) {
        if (Date.now() - t0 > BUDGET_MS) throw new Error("Ran out of time reading AgencyZoom");
        if (calls++) await sleep(PACE_MS);
        const r = await fetch(`${AZ}${path}`, { headers: { Authorization: `Bearer ${token}` } });
        if (r.status === 429 && attempt === 0) { await sleep(20000); continue; }
        if (!r.ok) throw new Error(`AgencyZoom ${path.split("?")[0]} failed (${r.status})`);
        return await r.json();
      }
    };
    const list = (b: Any): Any[] => (Array.isArray(b) ? b : Object.values(b || {}).find(Array.isArray) as Any[] || []);
    const names = async (path: string) => new Map(list(await get(path)).map((x) => [String(x.id), String(x.name || "").trim()]));

    const categories = await names("/v1/api/service-categories");
    const resolutions = await names("/v1/api/service-resolutions");
    const priorities = await names("/v1/api/service-priorities");
    const employees = new Map(list(await get("/v1/api/employees")).map((e) =>
      [String(e.id), { name: [e.firstname, e.lastname].map((x) => String(x || "").trim()).filter(Boolean).join(" "), active: e.isActive !== false }]));
    const stages = new Map<string, { name: string; pipeline: string; first: boolean }>();
    for (const p of list(await get("/v1/api/pipelines-and-stages?type=service"))) {
      const ss: Any[] = p.stages || [], first = Math.min(...ss.map((x) => Number(x.seq)));
      for (const x of ss) stages.set(String(x.id), { name: String(x.name), pipeline: String(p.name), first: Number(x.seq) === first });
    }

    // open tickets, then completed ones, so a ticket closed while this reads is kept as completed
    const byId = new Map<string, Any>();
    let complete = true;
    for (const status of [1, 2]) {
      const got = new Set<string>();
      for (let page = 0; ; page++) {
        const b = await get(`/v1/api/serviceTicket/service-tickets/list?status=${status}&page=${page}&pageSize=100`);
        // an answer in another shape must never read as "no tickets": that would clear the board
        if (!Array.isArray(b?.serviceTickets) || typeof b.totalCount !== "number") throw new Error("AgencyZoom's ticket list came back in an unexpected format");
        for (const t of b.serviceTickets) if (t?.id != null && Number(t.status) === status) { got.add(String(t.id)); byId.set(String(t.id), t); }
        if (b.serviceTickets.length < 100) { if (got.size < b.totalCount) complete = false; break; }
        if (page + 1 >= MAX_PAGES) { complete = false; break; }
      }
      stats[status === 1 ? "open" : "resolved"] = got.size;
    }

    const rows = [...byId.values()].map((t) => ({ agency_id: A, ...ticketRow(t, { categories, resolutions, priorities, employees, stages }), seen_at: startedAt }));
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await db.from("az_service_tickets").upsert(rows.slice(i, i + 500), { onConflict: "agency_id,ticket_id" });
      if (error) throw new Error(`az_service_tickets: ${error.message}`);
    }
    // tickets deleted in AgencyZoom drop out, only once every page was read
    if (complete) {
      const { error } = await db.from("az_service_tickets").delete().eq("agency_id", A).lt("seen_at", startedAt);
      if (error) throw new Error(`az_service_tickets cleanup: ${error.message}`);
    }
    stats.alerts = rows.filter((r) => r.alert_category).length; stats.complete = complete; stats.calls = calls; stats.seconds = Math.round((Date.now() - t0) / 1000);
    await finish(complete ? "success" : "partial", rows.length);
    return json({ ok: true, ...stats });
  } catch (e) {
    stats.fatal = String((e as Error)?.message || e);
    await finish("error");
    return json({ ok: false, error: stats.fatal }, 502);
  }
});
