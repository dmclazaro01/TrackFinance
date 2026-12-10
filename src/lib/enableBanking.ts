import "server-only";
import crypto from "node:crypto";
import type { RawBankBalance } from "@/lib/bankMap";

// Cliente mínimo de Enable Banking (Open Banking / PSD2), solo lectura.
// Documentación: https://enablebanking.com/docs/api/reference/
// Las credenciales (ID de aplicación y clave privada RSA) viven en variables de
// entorno; la clave nunca sale del servidor.

const API = "https://api.enablebanking.com";

export function bankConfigured(): boolean {
  return Boolean(process.env.ENABLE_BANKING_APP_ID && process.env.ENABLE_BANKING_PRIVATE_KEY);
}

function b64(o: object): string {
  return Buffer.from(JSON.stringify(o)).toString("base64url");
}

/** JWT RS256 que exige Enable Banking: `kid` = ID de aplicación, validez 1 h. */
function signJwt(): string {
  const id = process.env.ENABLE_BANKING_APP_ID;
  const pem = process.env.ENABLE_BANKING_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!id || !pem) throw new Error("Enable Banking no está configurado");
  const now = Math.floor(Date.now() / 1000);
  const unsigned =
    b64({ typ: "JWT", alg: "RS256", kid: id }) +
    "." +
    b64({ iss: "enablebanking.com", aud: "api.enablebanking.com", iat: now, exp: now + 3600 });
  const sig = crypto.sign("RSA-SHA256", Buffer.from(unsigned), pem).toString("base64url");
  return `${unsigned}.${sig}`;
}

export class BankApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function call<T>(method: "GET" | "POST" | "DELETE", path: string, body?: unknown): Promise<T> {
  const res = await fetch(API + path, {
    method,
    headers: {
      Authorization: `Bearer ${signJwt()}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* respuesta no JSON */
  }
  if (!res.ok) {
    const msg =
      (json && typeof json === "object" && ("message" in json || "error" in json)
        ? String((json as { message?: string; error?: string }).message ?? (json as { error?: string }).error)
        : text.slice(0, 200)) || `HTTP ${res.status}`;
    throw new BankApiError(msg, res.status);
  }
  return json as T;
}

// ── Tipos de la API (solo los campos que usamos) ──

export type Aspsp = {
  name: string;
  country: string;
  psu_types?: string[];
  maximum_consent_validity?: number; // segundos
};

type Money = { amount: string; currency: string };

export type BankTransaction = {
  entry_reference?: string | null;
  transaction_id?: string | null;
  transaction_amount: Money;
  credit_debit_indicator: "CRDT" | "DBIT";
  status?: string; // BOOK = contabilizado, PDNG = pendiente
  booking_date?: string | null;
  value_date?: string | null;
  transaction_date?: string | null;
  remittance_information?: string[] | null;
  creditor?: { name?: string | null } | null;
  debtor?: { name?: string | null } | null;
  note?: string | null;
};

export type SessionAccount = {
  uid: string;
  name?: string | null;
  currency?: string | null;
  account_id?: { iban?: string | null } | null;
};

export type BankSession = {
  session_id: string;
  accounts: SessionAccount[];
  access?: { valid_until?: string };
};

// ── Operaciones ──

export async function listAspsps(country = "ES"): Promise<Aspsp[]> {
  const r = await call<{ aspsps: Aspsp[] }>("GET", `/aspsps?country=${country}`);
  return r.aspsps ?? [];
}

/** Inicia la autorización: devuelve la URL del banco a la que enviar al usuario. */
export async function startAuth(opts: {
  aspsp: string;
  country?: string;
  state: string;
  redirectUrl: string;
  validForSeconds: number;
}): Promise<{ url: string }> {
  const validUntil = new Date(Date.now() + opts.validForSeconds * 1000).toISOString();
  return call<{ url: string }>("POST", "/auth", {
    access: { valid_until: validUntil },
    aspsp: { name: opts.aspsp, country: opts.country ?? "ES" },
    state: opts.state,
    redirect_url: opts.redirectUrl,
    psu_type: "personal",
  });
}

/** Cambia el `code` del retorno por una sesión con las cuentas autorizadas. */
export async function createSession(code: string): Promise<BankSession> {
  return call<BankSession>("POST", "/sessions", { code });
}

/** Sesión ya creada: permite recuperar las cuentas autorizadas si no se guardaron. */
export async function getSession(sessionId: string): Promise<BankSession> {
  // Al consultar una sesión existente, `accounts` son solo identificadores (texto);
  // el nombre, el IBAN y la moneda se piden por cuenta.
  const s = await call<Omit<BankSession, "accounts"> & { accounts?: (string | SessionAccount)[] }>(
    "GET",
    `/sessions/${encodeURIComponent(sessionId)}`,
  );
  const accounts: SessionAccount[] = [];
  for (const a of s.accounts ?? []) {
    if (typeof a !== "string") {
      accounts.push(a);
      continue;
    }
    try {
      const d = await call<SessionAccount>("GET", `/accounts/${encodeURIComponent(a)}/details`);
      accounts.push({ ...d, uid: a });
    } catch {
      accounts.push({ uid: a }); // sin detalles: se guarda igualmente para poder sincronizarla
    }
  }
  return { ...s, accounts };
}

/** Saldos de una cuenta (varios tipos: contabilizado, disponible…). */
export async function fetchBalances(uid: string): Promise<RawBankBalance[]> {
  const r = await call<{ balances?: RawBankBalance[] }>("GET", `/accounts/${encodeURIComponent(uid)}/balances`);
  return r.balances ?? [];
}

/** Movimientos de una cuenta desde `dateFrom` (YYYY-MM-DD), paginados. */
export async function fetchTransactions(uid: string, dateFrom: string): Promise<BankTransaction[]> {
  const out: BankTransaction[] = [];
  let key: string | undefined;
  for (let page = 0; page < 40; page++) {
    const q = new URLSearchParams({ date_from: dateFrom });
    if (key) q.set("continuation_key", key);
    const r = await call<{ transactions?: BankTransaction[]; continuation_key?: string | null }>(
      "GET",
      `/accounts/${encodeURIComponent(uid)}/transactions?${q}`,
    );
    out.push(...(r.transactions ?? []));
    if (!r.continuation_key) break;
    key = r.continuation_key;
  }
  return out;
}
