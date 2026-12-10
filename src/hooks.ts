import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { api, type Compte } from "./api";

/** Charge une donnee de l'API : donnees, erreur, chargement, recharger(). */
export function useChargement<T>(charger: () => Promise<T>, dependances: unknown[] = []) {
  const [donnees, setDonnees] = useState<T | null>(null);
  const [erreur, setErreur] = useState("");
  const [chargement, setChargement] = useState(true);
  const generation = useRef(0);

  const recharger = useCallback(async () => {
    const moi = ++generation.current;
    setChargement(true);
    try {
      const r = await charger();
      if (moi === generation.current) {
        setDonnees(r);
        setErreur("");
      }
    } catch (e) {
      if (moi === generation.current) setErreur(e instanceof Error ? e.message : "Erreur");
    } finally {
      if (moi === generation.current) setChargement(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, dependances);

  useEffect(() => {
    recharger();
  }, [recharger]);

  return { donnees, erreur, chargement, recharger };
}

/** Compte affiche : un id, ou "tous". */
export type Selection = number | "tous";

type EtatComptes = {
  comptes: Compte[];
  actifs: Compte[];
  principal: Compte | null;
  selection: Selection | null;
  choisir: (s: Selection) => void;
  /** "compte=ID", ou "" pour la vue Tous. */
  parametre: string;
  nomDe: (id: number | null) => string;
  pret: boolean;
  connectee: boolean;
  recharger: () => Promise<void>;
};

export const ContexteComptes = createContext<EtatComptes | null>(null);

/** Comptes + statut banque, partages par tous les ecrans (fourni par App). */
export function useEtatComptes(): EtatComptes {
  const { donnees, recharger } = useChargement<Compte[]>(() => api.get("/api/comptes"));
  const banque = useChargement<{ connectee: boolean }>(() => api.get("/api/banque/statut"));
  const [choix, setChoix] = useState<Selection | null>(null);

  const comptes = donnees ?? [];
  const actifs = comptes.filter((c) => c.actif);
  const principal = comptes.find((c) => c.principal) ?? actifs[0] ?? null;
  const selection: Selection | null = !donnees
    ? null
    : choix === "tous" && actifs.length > 1
      ? "tous"
      : typeof choix === "number" && actifs.some((c) => c.id === choix)
        ? choix
        : principal?.id ?? null;

  return {
    comptes,
    actifs,
    principal,
    selection,
    choisir: setChoix,
    parametre: selection === null || selection === "tous" ? "" : "compte=" + selection,
    nomDe: (id) => comptes.find((c) => c.id === (id ?? principal?.id))?.nom ?? "",
    pret: donnees !== null,
    connectee: !!banque.donnees?.connectee,
    recharger: async () => {
      await Promise.all([recharger(), banque.recharger()]);
    },
  };
}

export function useComptes() {
  const c = useContext(ContexteComptes);
  if (!c) throw new Error("ContexteComptes manquant");
  return c;
}
