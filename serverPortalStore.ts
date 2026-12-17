import fs from 'fs';
import path from 'path';

export interface ProjectPhaseItem {
  id: string;
  name: string;
  description: string;
  status: 'Gepland' | 'Actief' | 'Afgerond';
  startDate?: string;
  endDate?: string;
  deliverables: string[];
  clientVisible: boolean;
}

export interface ProjectChangeRequest {
  id: string;
  projectId: string;
  phaseName?: string;
  pageName?: string;
  device?: 'Desktop' | 'Mobiel' | 'Beide';
  screenshotOneDriveId?: string;
  screenshotDataUrl?: string;
  title: string;
  description: string;
  author: string;
  authorRole: 'client' | 'agency';
  status: 'Nieuw' | 'In behandeling' | 'Verwerkt' | 'Afgewezen';
  agencyReply?: string;
  createdAt: string;
}

export interface SharedNote {
  id: string;
  title: string;
  folder: string;
  content: string;
  author: string;
  pinned: boolean;
  tags: string[];
  updatedAt: string;
  createdAt: string;
}

export interface LeaveEntry {
  id: string;
  person: string;
  type: 'Verlof' | 'Ziekte' | 'Thuiswerk' | 'Afwezig';
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  dayPart: 'Volledige dag' | 'Voormiddag' | 'Namiddag';
  note: string;
  createdAt: string;
}

export interface BalanceEntry {
  id: string;
  board: 'reimbursement' | 'personal';
  person: string;
  description: string;
  amount: number;
  category: string;
  date: string;
  entryType?: 'expense' | 'topup';
  note?: string;
  createdAt: string;
}

export interface TicketCreditTransaction {
  id: string;
  clientId: string;
  type: 'subscription' | 'topup' | 'usage' | 'adjustment';
  minutes: number;        // positive for credit added, negative for usage
  creditsDelta: number;   // minutes / 60 (1 credit = 1 hour)
  fromMonthly?: number;   // portion deducted from monthly package hours
  fromPurchased?: number; // portion deducted from non-expiring purchased credits
  ticketId?: string;
  ticketTitle?: string;
  note: string;
  author: string;
  month?: string;         // YYYY-MM
  createdAt: string;
}

export interface TicketCreditAccount {
  clientId: string;
  clientName: string;
  hasSubscription: boolean;
  monthlyCredits: number;   // e.g., 2 credits = 2 hours/month included in monthly package
  monthlyRemaining: number; // remaining hours from this month's package (auto-resets every 1st of month)
  purchasedCredits: number; // separately bought credits (NEVER expire!)
  rollover: boolean;        // legacy flag kept for compatibility
  currentBalance: number;   // total available = monthlyRemaining + purchasedCredits
  lastGrantMonth?: string;  // YYYY-MM
  transactions: TicketCreditTransaction[];
}

export interface MonthlyProject {
  id: string;
  clientId?: string;
  clientName: string;
  projectId?: string;
  projectName?: string;
  quoteId?: string;
  quoteNumber?: string;
  title: string;
  services: string[];
  monthlyAmount: number;
  billingCycle: 'monthly' | 'yearly';
  startDate: string;
  minMonths: number;
  endDate?: string; // JJJJ-MM-DD, leeg = doorlopend
  status: 'Actief' | 'Gepauzeerd' | 'Opgezegd';
  owner: string;
  billitMatchName?: string;
  deliverables: { id: string; title: string }[];
  completedByMonth: Record<string, string[]>; // YYYY-MM -> deliverable ids
  notes?: string;
  createdAt: string;
}

export interface BtwSubItem {
  id: string;
  label: string;
  amountIncl: number;
  vatRate: number; // e.g. 21, 6, 0
  paid: boolean;
}

export interface BtwLineItem {
  id: string;
  description: string;
  mode: 'standard' | 'account_balance'; // 'account_balance' = Huidige rekening (saldo incl. + nog te betalen btw)
  exclVat: number;
  vatAmount: number;
  inclVat: number;
  vatRate: number;          // 21, 12, 6, 0
  deductiblePct: number;    // 100 default, 50 for car, 0 for non-deductible
  source?: 'manual' | 'billit';
  billitOrderId?: string;
  billitNumber?: string;
  billitDate?: string;
  billitPaid?: boolean;
  subItems?: BtwSubItem[];  // uitklapbare detaillijst met [x] Betaald vinkjes
}

export interface BtwPeriod {
  id: string;               // e.g. "2026-Q4"
  label: string;            // e.g. "Q4 2026 (Okt - Dec)"
  year: number;
  quarter: number;          // 1 | 2 | 3 | 4
  incomes: BtwLineItem[];
  costs: BtwLineItem[];
  dismissedBillitIds?: string[];
  socialAmount?: number;    // afwijkend bedrag sociale bijdragen voor dit kwartaal
  socialPaid?: boolean;
  notes?: string;
  updatedAt: string;
}

export interface BufferPostComment {
  id: string;
  author: string;
  authorRole: 'client' | 'agency';
  text: string;
  createdAt: string;
}

export interface BufferPostReview {
  postId: string;
  status: 'pending' | 'approved' | 'changes_requested';
  updatedBy?: string;
  updatedAt: string;
  comments: BufferPostComment[];
}

export interface PortalStoreData {
  taskPhases: Record<string, string>;
  taskClients?: Record<string, string>; // taak-id -> contactpersoon-id of "client": een taak voor de klant
  taskReminders?: Record<string, string>; // taak-id -> deadline waarvoor de klant al gemaild is
  clientRemindersSince?: string; // vanaf deze datum krijgen klanten herinneringen
  projectCompletedMails?: Record<string, string>; // project-id -> wanneer de afrondingsmail vertrok
  socialContribution?: number; // sociale bijdragen per kwartaal, standaardbedrag
  projectPhases: Record<string, ProjectPhaseItem[]>;
  projectChangeRequests: ProjectChangeRequest[];
  projectBillitLinks: Record<string, string[]>;
  projectStagingUrls?: Record<string, string>;
  projectOneDriveFolders?: Record<string, string>;
  projectOneDriveShareLinks?: Record<string, string>;
  bufferClientChannels?: Record<string, string[]>; // clientId -> Buffer channelIds
  bufferPostReviews?: Record<string, BufferPostReview>; // bufferPostId -> review & comments
  granolaProcessed?: Record<string, { taskCount: number; at: string }>; // Granola-notitie -> aangemaakte taken
  quoteBillitLinks: Record<string, string>;
  sharedNotes: SharedNote[];
  leaveEntries: LeaveEntry[];
  leaveAllowances: Record<string, number>;
  balance: {
    reimbursementTargets: Record<string, number>; // per persoon: startpot / terugbetalingstegoed
    entries: BalanceEntry[];
  };
  ticketAccounts: Record<string, TicketCreditAccount>;
  monthlyProjects: MonthlyProject[];
  btwPeriods: Record<string, BtwPeriod>;
}

const DATA_DIR = path.join(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'portal_store.json');

const DEFAULT_STORE: PortalStoreData = {
  taskPhases: {},
  projectPhases: {},
  projectChangeRequests: [],
  projectBillitLinks: {},
  quoteBillitLinks: {},
  sharedNotes: [
    {
      id: 'note-welcome',
      title: 'Studio Graaf — Interne Werkafspraken & Procedures',
      folder: 'Algemeen',
      content:
        'Welkom in de gedeelde notities van Studio Graaf (vervanging van OneNote).\n\n• Alle interne nota\'s, vergaderverslagen, wachtwoord-referenties en procedures staan hier op één plek.\n• Gebruik mappen links (Algemeen, Sales, Klanten, Marketing, Techniek) om overzicht te houden.\n• Pin belangrijke notities bovenaan zodat Gérard en Warre ze direct terugvinden.',
      author: 'Studio Graaf',
      pinned: true,
      tags: ['intern', 'afspraken'],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
  ],
  leaveEntries: [],
  leaveAllowances: {
    'Gérard': 26,
    'Warre': 26,
  },
  balance: {
    reimbursementTargets: {
      'Gérard': 0,
      'Warre': 0,
    },
    entries: [],
  },
  ticketAccounts: {},
  monthlyProjects: [],
  btwPeriods: {},
};

function ensureStoreDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function readPortalStore(): PortalStoreData {
  try {
    ensureStoreDir();
    if (!fs.existsSync(STORE_PATH)) {
      fs.writeFileSync(STORE_PATH, JSON.stringify(DEFAULT_STORE, null, 2), 'utf8');
      return JSON.parse(JSON.stringify(DEFAULT_STORE));
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_STORE,
      ...parsed,
      balance: {
        ...DEFAULT_STORE.balance,
        ...(parsed.balance || {}),
        reimbursementTargets: {
          ...DEFAULT_STORE.balance.reimbursementTargets,
          ...(parsed.balance?.reimbursementTargets || {}),
        },
        entries: Array.isArray(parsed.balance?.entries) ? parsed.balance.entries : [],
      },
      sharedNotes: Array.isArray(parsed.sharedNotes) ? parsed.sharedNotes : DEFAULT_STORE.sharedNotes,
      leaveEntries: Array.isArray(parsed.leaveEntries) ? parsed.leaveEntries : [],
      leaveAllowances: {
        ...DEFAULT_STORE.leaveAllowances,
        ...(parsed.leaveAllowances || {}),
      },
      projectChangeRequests: Array.isArray(parsed.projectChangeRequests) ? parsed.projectChangeRequests : [],
      monthlyProjects: Array.isArray(parsed.monthlyProjects) ? parsed.monthlyProjects : [],
      taskPhases: parsed.taskPhases || {},
      projectPhases: parsed.projectPhases || {},
      projectBillitLinks: parsed.projectBillitLinks || {},
      bufferClientChannels: parsed.bufferClientChannels || {},
      bufferPostReviews: parsed.bufferPostReviews || {},
      quoteBillitLinks: parsed.quoteBillitLinks || {},
      ticketAccounts: parsed.ticketAccounts || {},
      btwPeriods: parsed.btwPeriods || {},
    };
  } catch (err) {
    console.error('Error reading portal store:', err);
    return JSON.parse(JSON.stringify(DEFAULT_STORE));
  }
}

const CLOUD_BUCKET = 'portal-state';
let cloudSupabase: any = null;

// Alleen de onlineversie schrijft naar de cloud. Anders overschrijft een lokale
// server met oudere gegevens wat online is ingevuld. Render zet RENDER zelf.
const isOnlineServer = () => Boolean(process.env.RENDER);
const pendingCloudTimers = new Map<string, ReturnType<typeof setTimeout>>();

function scheduleCloudUpload(remoteName: string, content: string) {
  if (!cloudSupabase || !isOnlineServer()) return;
  const existing = pendingCloudTimers.get(remoteName);
  if (existing) clearTimeout(existing);
  const timer = setTimeout(async () => {
    pendingCloudTimers.delete(remoteName);
    try {
      const { error } = await cloudSupabase.storage
        .from(CLOUD_BUCKET)
        .upload(remoteName, Buffer.from(content, 'utf8'), {
          contentType: 'application/json',
          upsert: true,
        });
      if (error) {
        console.warn(`[CloudSync] Failed to upload ${remoteName}:`, error.message);
      }
    } catch (err: any) {
      console.warn(`[CloudSync] Upload error for ${remoteName}:`, err?.message || err);
    }
  }, 400);
  pendingCloudTimers.set(remoteName, timer);
}

export function syncSettingsToCloud(settingsObj: Record<string, any>): void {
  try {
    scheduleCloudUpload('app_settings.json', JSON.stringify(settingsObj, null, 2));
  } catch {
    // ignore
  }
}

export async function initCloudStateSync(supabaseAdmin: any, settingsFilePath: string): Promise<void> {
  if (!supabaseAdmin) return;
  cloudSupabase = supabaseAdmin;
  try {
    const { data: buckets } = await supabaseAdmin.storage.listBuckets();
    const exists = Array.isArray(buckets) && buckets.some((b: any) => b.name === CLOUD_BUCKET);
    if (!exists) {
      await supabaseAdmin.storage.createBucket(CLOUD_BUCKET, { public: false });
      console.log(`[CloudSync] Created private Supabase Storage bucket "${CLOUD_BUCKET}"`);
    }

    const hydrateOrBackup = async (remoteName: string, localPath: string) => {
      const hasLocal = fs.existsSync(localPath) && fs.statSync(localPath).size > 2;
      if (!hasLocal) {
        // Fresh container (e.g. Render redeploy): restore from Supabase Storage
        const { data, error } = await supabaseAdmin.storage.from(CLOUD_BUCKET).download(remoteName);
        if (!error && data) {
          const text = await data.text();
          if (text && text.trim().startsWith('{')) {
            const dir = path.dirname(localPath);
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
            fs.writeFileSync(localPath, text, 'utf8');
            console.log(`[CloudSync] Restored ${remoteName} from Supabase Storage`);
          }
        }
      } else if (isOnlineServer()) {
        // Local file exists: ensure cloud has latest snapshot
        const localText = fs.readFileSync(localPath, 'utf8');
        if (localText && localText.trim().startsWith('{')) {
          await supabaseAdmin.storage
            .from(CLOUD_BUCKET)
            .upload(remoteName, Buffer.from(localText, 'utf8'), {
              contentType: 'application/json',
              upsert: true,
            });
          console.log(`[CloudSync] Backed up ${remoteName} to Supabase Storage`);
        }
      }
    };

    ensureStoreDir();
    await hydrateOrBackup('portal_store.json', STORE_PATH);
    await hydrateOrBackup('app_settings.json', settingsFilePath);
  } catch (err: any) {
    console.warn('[CloudSync] Initialization warning:', err?.message || err);
  }
}

export function writePortalStore(data: PortalStoreData): void {
  ensureStoreDir();
  const serialized = JSON.stringify(data, null, 2);
  const tmpPath = STORE_PATH + '.tmp';
  fs.writeFileSync(tmpPath, serialized, 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
  scheduleCloudUpload('portal_store.json', serialized);
}

export function updatePortalStore(updater: (current: PortalStoreData) => PortalStoreData): PortalStoreData {
  const current = readPortalStore();
  const next = updater(current);
  writePortalStore(next);
  return next;
}
