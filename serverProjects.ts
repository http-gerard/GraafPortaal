import type { Express } from "express";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isUuid } from "./serverAuth";
import { GERARD, internalMail, PORTAL_URL, sendClientMail, sendInternalNotification, WARRE } from "./serverMail";
import { readPortalStore, updatePortalStore } from "./serverPortalStore";

/** Automatische stappen rond projecten: voorschottaak, mail bij afronding en herinneringen aan klanten. */

const DEPOSIT_TASK = "Voorschotfactuur uitsturen";

/** Datum van vandaag in België als JJJJ-MM-DD. */
export const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Brussels" });

export async function ensureDepositInvoiceTask(supabase: SupabaseClient, projectId: string, paymentTerms?: string) {
  const { data: existing, error: readError } = await supabase
    .from("tasks")
    .select("id")
    .eq("project_id", projectId)
    .eq("name", DEPOSIT_TASK)
    .limit(1);
  if (readError) throw readError;
  if (existing?.length) return false;

  const { error } = await supabase.from("tasks").insert([
    {
      name: DEPOSIT_TASK,
      description: ["Stuur de voorschotfactuur naar de klant via Billit.", paymentTerms && `Afspraak in de offerte: ${paymentTerms}`]
        .filter(Boolean)
        .join("\n"),
      type: "Intern",
      priority: "Hoog",
      status: "Te Doen",
      due_date: today(),
      project_id: projectId,
    },
  ]);
  if (error) throw error;
  return true;
}

export function registerProjectRoutes(app: Express, supabase: SupabaseClient | null) {
  app.post("/api/portal/project-started", async (req, res) => {
    const { projectId } = req.body || {};
    if (!supabase || !isUuid(projectId)) return res.status(400).json({ success: false, error: "Project ontbreekt" });
    try {
      res.json({ success: true, created: await ensureDepositInvoiceTask(supabase, projectId) });
    } catch (err) {
      console.error("[Project] Voorschottaak aanmaken mislukt:", err);
      res.status(500).json({ success: false, error: "Kon de taak voor de voorschotfactuur niet aanmaken" });
    }
  });

  // Eén mail per project, ook als de status later nog eens op Klaar gezet wordt
  app.post("/api/portal/project-completed", async (req, res) => {
    const { projectId } = req.body || {};
    if (!supabase || !isUuid(projectId)) return res.status(400).json({ success: false, error: "Project ontbreekt" });
    try {
      const { data: project, error } = await supabase
        .from("projects")
        .select("name, status, clients(name)")
        .eq("id", projectId)
        .maybeSingle();
      if (error) throw error;
      if (!project || project.status !== "Klaar" || readPortalStore().projectCompletedMails?.[projectId]) {
        return res.json({ success: true, sent: false });
      }
      const mark = (value?: string) =>
        updatePortalStore((s) => {
          const { [projectId]: _old, ...rest } = s.projectCompletedMails || {};
          return { ...s, projectCompletedMails: value ? { ...rest, [projectId]: value } : rest };
        });
      mark(new Date().toISOString());
      const clientName = (project as any).clients?.name || "";
      const sent = await sendInternalNotification(
        `Project afgerond: ${project.name}${clientName ? ` (${clientName})` : ""}`,
        internalMail("Een project is volledig afgerond", [
          ["Project", project.name],
          ["Klant", clientName],
        ]),
        WARRE
      );
      if (!sent) mark();
      res.json({ success: true, sent });
    } catch (err) {
      console.error("[Project] Melding bij afronding mislukt:", err);
      res.status(500).json({ success: false, error: "Kon de melding niet versturen" });
    }
  });

  // tasks.assignee_id verwijst naar teamleden. Een taak voor de klant staat daarom hier:
  // taak-id -> id van de contactpersoon, of "client" als het niet uitmaakt wie.
  app.post("/api/portal/task-clients", (req, res) => {
    const { taskClients } = req.body || {};
    if (!taskClients || typeof taskClients !== "object") {
      return res.status(400).json({ success: false, error: "Taken ontbreken" });
    }
    const next = updatePortalStore((s) => {
      const merged = { ...(s.taskClients || {}) };
      for (const [taskId, value] of Object.entries(taskClients)) {
        if (!isUuid(taskId)) continue;
        if (value === "client" || isUuid(value)) merged[taskId] = value as string;
        else delete merged[taskId];
      }
      return { ...s, taskClients: merged };
    });
    res.json({ success: true, taskClients: next.taskClients });
  });
}

const formatDate = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("nl-BE", { day: "numeric", month: "long", year: "numeric" });

/** Mailt de klant zodra de deadline van een klanttaak voorbij is: één keer per taak en deadline. */
export async function sendDeadlineReminders(supabase: SupabaseClient) {
  const store = readPortalStore();
  const now = today();
  // Deadlines van vóór de eerste keer dat dit draait, krijgen geen mail achteraf
  const since = store.clientRemindersSince || now;
  if (!store.clientRemindersSince) updatePortalStore((s) => ({ ...s, clientRemindersSince: since }));

  const { data: tasks, error } = await supabase
    .from("tasks")
    .select("id, name, due_date, projects(name, client_id, clients(name))")
    .eq("type", "Extern")
    .neq("status", "Klaar")
    .lt("due_date", now)
    .gte("due_date", since);
  if (error) throw error;

  const due = ((tasks || []) as any[]).filter(
    (t) => store.taskClients?.[t.id] && t.projects?.client_id && store.taskReminders?.[t.id] !== t.due_date
  );
  if (due.length === 0) return 0;

  const clientIds = [...new Set(due.map((t) => t.projects.client_id))];
  const { data: contacts, error: contactError } = await supabase
    .from("client_contacts")
    .select("id, client_id, name, email")
    .in("client_id", clientIds)
    .order("created_at");
  if (contactError) throw contactError;

  // Alles voor dezelfde persoon in één mail
  const groups = new Map<string, { contact?: any; clientName: string; tasks: any[] }>();
  for (const task of due) {
    const reachable = (contacts || []).filter((c) => c.client_id === task.projects.client_id && c.email);
    const contact = reachable.find((c) => c.id === store.taskClients![task.id]) || reachable[0];
    const key = contact?.email || `geen:${task.projects.client_id}`;
    const group = groups.get(key) || { contact, clientName: task.projects.clients?.name || "Klant", tasks: [] };
    group.tasks.push(task);
    groups.set(key, group);
  }

  let sent = 0;
  for (const { contact, clientName, tasks: list } of groups.values()) {
    const lines = list.map((t) => `• ${t.name} (${t.projects.name}), deadline ${formatDate(t.due_date)}`).join("\n");
    const one = list.length === 1;
    try {
      if (contact) {
        await sendClientMail(
          contact.email,
          one ? `Herinnering: ${list[0].name}` : `Herinnering: ${list.length} openstaande taken`,
          `Beste ${contact.name || clientName},\n\n${
            one ? "Deze taak staat nog open en de deadline is voorbij:" : "Deze taken staan nog open en de deadline is voorbij:"
          }\n\n${lines}\n\nWe hebben dit van je nodig om verder te kunnen met je project. In het portaal vind je de details:\n${PORTAL_URL}\n\nIs het intussen in orde, of lukt het niet op tijd? Antwoord dan gerust op deze mail.\n\nMet vriendelijke groet,`,
          "Open het portaal",
          { eyebrow: "Herinnering", title: one ? "Er staat nog een taak open" : "Er staan nog taken open" }
        );
      } else if (
        !(await sendInternalNotification(
          `Geen e-mailadres voor ${clientName}: herinnering niet verstuurd`,
          internalMail("Een klant kon niet verwittigd worden", [
            ["Klant", clientName],
            ["Reden", "Er is geen contactpersoon met een e-mailadres"],
            ["Taken", lines],
          ]),
          GERARD
        ))
      ) {
        continue;
      }
      updatePortalStore((s) => ({
        ...s,
        taskReminders: { ...(s.taskReminders || {}), ...Object.fromEntries(list.map((t) => [t.id, t.due_date])) },
      }));
      sent++;
    } catch (err) {
      console.error("[Herinnering] Mail naar klant mislukt:", err);
    }
  }
  return sent;
}

export function startDeadlineReminders(supabase: SupabaseClient | null) {
  if (!supabase) return;
  let running = false;
  const check = async () => {
    const hour = Number(new Date().toLocaleString("en-GB", { timeZone: "Europe/Brussels", hour: "2-digit", hour12: false }));
    if (running || hour < 8 || hour >= 18) return;
    running = true;
    try {
      await sendDeadlineReminders(supabase);
    } catch (err) {
      console.error("[Herinnering] Controle mislukt:", err);
    } finally {
      running = false;
    }
  };
  setTimeout(check, 60_000);
  setInterval(check, 60 * 60_000);
}
