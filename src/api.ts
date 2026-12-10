// Client HTTP vers l'API tlprice du Raspberry Pi, + types et formats.
// Les cookies (session, connexion persistante) sont geres par iOS tout seul.
// Le jeton CSRF, lui, doit etre renvoye en en-tete : on le capte au vol
// dans les Set-Cookie des reponses.

export const SERVEUR = "https://tlprices.tangzersite.com";

let jetonCsrf: string | null = null;
let surSessionExpiree: () => void = () => {};
export const ecouterSessionExpiree = (f: () => void) => {
  surSessionExpiree = f;
};

export class ErreurApi extends Error {
  statut: number;
  constructor(statut: number, message: string) {
    super(message);
    this.statut = statut;
  }
}

async function requete(methode: string, url: string, corps?: unknown, formulaire?: string) {
  const entetes: Record<string, string> = { Accept: "application/json" };
  if (methode !== "GET" && jetonCsrf) entetes["X-XSRF-TOKEN"] = jetonCsrf;
  if (corps !== undefined) entetes["Content-Type"] = "application/json";
  if (formulaire !== undefined) entetes["Content-Type"] = "application/x-www-form-urlencoded";

  let reponse: Response;
  try {
    reponse = await fetch(SERVEUR + url, {
      method: methode,
      headers: entetes,
      body: corps !== undefined ? JSON.stringify(corps) : formulaire,
      credentials: "include",
    });
  } catch {
    throw new ErreurApi(0, "Serveur injoignable. Verifie ta connexion.");
  }

  const cookies = reponse.headers.get("set-cookie");
  const m = cookies?.match(/XSRF-TOKEN=([^;,\s]*)/);
  if (m) jetonCsrf = m[1] || null;

  if (reponse.status === 401 && !url.startsWith("/api/auth/")) surSessionExpiree();

  if (!reponse.ok) {
    let message = "Erreur " + reponse.status;
    if (reponse.status === 403) message = "Action refusee par le serveur (403).";
    if (reponse.status >= 500) message = "Serveur injoignable pour le moment.";
    try {
      const json = await reponse.json();
      if (json.message) message = json.message;
    } catch {
      /* pas de JSON */
    }
    throw new ErreurApi(reponse.status, message);
  }
  const texte = await reponse.text();
  return texte ? JSON.parse(texte) : null;
}

export const api = {
  get: (url: string) => requete("GET", url),
  post: (url: string, corps?: unknown) => requete("POST", url, corps),
  put: (url: string, corps: unknown) => requete("PUT", url, corps),
  patch: (url: string, corps?: unknown) => requete("PATCH", url, corps),
  supprimer: (url: string) => requete("DELETE", url),
  login: async (email: string, motDePasse: string) => {
    // Premier GET : le serveur publie le cookie CSRF s'il manque.
    await requete("GET", "/api/auth/config").catch(() => {});
    const corps = "username=" + encodeURIComponent(email) + "&password=" + encodeURIComponent(motDePasse);
    return requete("POST", "/api/auth/login", undefined, corps);
  },
};

// ---------- Types ----------

export type Sens = "DEBIT" | "CREDIT";
export type Frequence = "HEBDOMADAIRE" | "MENSUELLE" | "ANNUELLE";

export type Mouvement = {
  date: string;
  libelle: string;
  montant: number;
  type: Sens;
  categorie: string;
  origine: "ECHEANCE" | "TRANSACTION" | "SCENARIO";
  operationId: number | null;
  transactionId: number | null;
  compteId: number | null;
  virement?: boolean;
};

export type Compte = {
  id: number;
  nom: string;
  manuel: boolean;
  principal: boolean;
  actif: boolean;
  solde: number;
};

export type SoldeProjete = {
  soldeReel: number;
  dateMaj: string;
  dateProjection: string;
  totalDebits: number;
  totalCredits: number;
  soldeProjete: number;
  mouvements: Mouvement[];
};

export type PointPasse = { date: string; soldeReel: number };

export type JourCalendrier = { date: string; mouvements: Mouvement[]; soldeProjete: number };

export type Operation = {
  id: number;
  libelle: string;
  montant: number;
  type: Sens;
  frequence: Frequence;
  jourDuMois: number | null;
  categorie: string;
  dateDebut: string;
  dateFin: string | null;
  active: boolean;
  compteId: number | null;
  virementPartenaireId?: number | null;
};

export type SaisieOperation = Omit<Operation, "id">;

export type TransactionBancaire = {
  id: number;
  date: string;
  libelle: string;
  libelleAuto: string | null;
  categorieAuto: string | null;
  dejaImporte: boolean;
  ignoree: boolean;
  montant: number;
  type: Sens;
  nomAbonnement: string | null;
  compteId: number;
  virementInterne: boolean;
};

// ---------- Formats ----------

const FORMAT_EUROS = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
export const euros = (v: number | string) => FORMAT_EUROS.format(Number(v));

/** YYYY-MM-DD dans le fuseau local (jamais toISOString). */
export const formatLocal = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const versDate = (iso: string) => {
  const [y, m, j] = iso.split("-").map(Number);
  return new Date(y, m - 1, j);
};

export const dateFr = (iso: string) => versDate(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });

export const jourLong = (iso: string) =>
  versDate(iso).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });

export const prochaineDate = (iso: string, f: Frequence) => {
  const d = versDate(iso);
  if (f === "HEBDOMADAIRE") d.setDate(d.getDate() + 7);
  else if (f === "MENSUELLE") d.setMonth(d.getMonth() + 1);
  else d.setFullYear(d.getFullYear() + 1);
  return formatLocal(d);
};

export const lireMontant = (s: string) => Number(s.replace(/\s/g, "").replace(",", "."));

export const NOMS_MOIS = [
  "janvier", "fevrier", "mars", "avril", "mai", "juin",
  "juillet", "aout", "septembre", "octobre", "novembre", "decembre",
];

// ---------- Categories ----------

export const CATEGORIES: [string, string][] = [
  ["LOGEMENT", "Logement"], ["ENERGIE", "Energie et eau"], ["TELEPHONIE", "Internet et telephone"],
  ["ASSURANCES", "Assurances"], ["ABONNEMENTS", "Abonnements"], ["IMPOTS", "Impots et taxes"],
  ["FRAIS_BANCAIRES", "Frais bancaires"], ["ALIMENTATION", "Courses"], ["RESTAURANTS", "Restaurants"],
  ["TRANSPORT", "Transport"], ["VOITURE", "Voiture"], ["SANTE", "Sante"], ["SHOPPING", "Shopping"],
  ["ANIMAUX", "Animaux"], ["ENFANTS", "Enfants"], ["LOISIRS", "Loisirs"], ["SPORT", "Sport"],
  ["VOYAGES", "Voyages"], ["CADEAUX", "Cadeaux"], ["EDUCATION", "Education"], ["REVENUS", "Revenus"],
  ["REMBOURSEMENTS", "Remboursements"], ["EPARGNE", "Epargne"], ["AUTRE", "Autre"],
];

export const libelleCategorie = (c: string) => {
  for (let i = 0; i < CATEGORIES.length; i++) if (CATEGORIES[i][0] === c) return CATEGORIES[i][1];
  return c;
};
