import { useState } from "react";
import { formatLocal, lireMontant, type Frequence, type Operation, type SaisieOperation, type Sens } from "../api";
import { useComptes } from "../hooks";
import { Bouton, Champ, ChampDate, Message, Puces, Saisie, SelecteurCategorie } from "../ui";

function ChoixCompte({ valeur, onChange }: { valeur: number | null; onChange: (id: number) => void }) {
  const { actifs, principal } = useComptes();
  if (actifs.length < 2) return null;
  return (
    <Champ libelle="Compte">
      <Puces options={actifs.map((c) => ({ valeur: c.id, libelle: c.nom }))} valeur={valeur ?? principal?.id ?? null} onChange={onChange} />
    </Champ>
  );
}

const SENS = [{ valeur: "DEBIT" as Sens, libelle: "Debit" }, { valeur: "CREDIT" as Sens, libelle: "Credit" }];

/** Creation / modification d'une operation recurrente. */
export function FormulaireOperation({ initiale, libelleValider, onValider }: {
  initiale?: Partial<Operation>;
  libelleValider?: string;
  onValider: (saisie: SaisieOperation) => Promise<void>;
}) {
  const modification = initiale?.id !== undefined;
  const [libelle, setLibelle] = useState(initiale?.libelle ?? "");
  const [montant, setMontant] = useState(initiale?.montant != null ? String(initiale.montant).replace(".", ",") : "");
  const [type, setType] = useState<Sens>(initiale?.type ?? "DEBIT");
  const [frequence, setFrequence] = useState<Frequence>(initiale?.frequence ?? "MENSUELLE");
  const [jour, setJour] = useState(String(initiale?.jourDuMois ?? new Date().getDate()));
  const [categorie, setCategorie] = useState(initiale?.categorie ?? "AUTRE");
  const [dateDebut, setDateDebut] = useState(initiale?.dateDebut ?? formatLocal(new Date()));
  const [compteId, setCompteId] = useState<number | null>(initiale?.compteId ?? null);
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState("");

  const valider = async () => {
    const valeur = lireMontant(montant);
    const j = Number(jour);
    if (!libelle.trim()) return setErreur("Libelle obligatoire.");
    if (!(valeur > 0)) return setErreur("Montant invalide.");
    if (frequence === "MENSUELLE" && !(j >= 1 && j <= 31)) return setErreur("Jour du mois entre 1 et 31.");
    setOccupe(true);
    setErreur("");
    try {
      await onValider({
        libelle: libelle.trim(),
        montant: valeur,
        type,
        frequence,
        jourDuMois: frequence === "MENSUELLE" ? j : null,
        categorie,
        dateDebut,
        dateFin: initiale?.dateFin ?? null,
        active: initiale?.active ?? true,
        compteId,
      });
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Erreur");
    } finally {
      setOccupe(false);
    }
  };

  return (
    <>
      <Champ libelle="Libelle">
        <Saisie placeholder="Loyer" value={libelle} onChangeText={setLibelle} />
      </Champ>
      <Champ libelle="Montant">
        <Saisie placeholder="0,00" keyboardType="decimal-pad" value={montant} onChangeText={setMontant} />
      </Champ>
      <Champ libelle="Sens">
        <Puces options={SENS} valeur={type} onChange={setType} />
      </Champ>
      <Champ libelle="Frequence">
        <Puces
          options={[
            { valeur: "MENSUELLE" as Frequence, libelle: "Mensuel" },
            { valeur: "HEBDOMADAIRE" as Frequence, libelle: "Hebdomadaire" },
            { valeur: "ANNUELLE" as Frequence, libelle: "Annuel" },
          ]}
          valeur={frequence}
          onChange={setFrequence}
        />
      </Champ>
      {frequence === "MENSUELLE" && (
        <Champ libelle="Jour du mois">
          <Saisie keyboardType="number-pad" value={jour} onChangeText={setJour} maxLength={2} />
        </Champ>
      )}
      <SelecteurCategorie valeur={categorie} onChange={setCategorie} />
      <ChoixCompte valeur={compteId} onChange={setCompteId} />
      <ChampDate libelle={modification ? "A partir du" : "Premiere echeance"} valeur={dateDebut} onChange={setDateDebut} />
      <Message texte={erreur} erreur />
      <Bouton titre={libelleValider ?? (modification ? "Enregistrer" : "Ajouter")} onPress={valider} occupe={occupe} />
    </>
  );
}

export type SaisiePonctuelle = {
  libelle: string;
  montant: number;
  type: Sens;
  categorie: string;
  dateOperation: string;
  compteId: number | null;
};

/** Depense ou rentree ponctuelle, creee depuis une ligne bancaire. */
export function FormulairePonctuel({ initiale, onValider }: {
  initiale: SaisiePonctuelle;
  onValider: (s: SaisiePonctuelle) => Promise<void>;
}) {
  const [libelle, setLibelle] = useState(initiale.libelle);
  const [montant, setMontant] = useState(String(initiale.montant).replace(".", ","));
  const [type, setType] = useState<Sens>(initiale.type);
  const [categorie, setCategorie] = useState(initiale.categorie);
  const [date, setDate] = useState(initiale.dateOperation);
  const [compteId, setCompteId] = useState<number | null>(initiale.compteId);
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState("");

  const valider = async () => {
    const valeur = lireMontant(montant);
    if (!(valeur > 0)) return setErreur("Montant invalide.");
    setOccupe(true);
    setErreur("");
    try {
      await onValider({ libelle: libelle.trim(), montant: valeur, type, categorie, dateOperation: date, compteId });
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Erreur");
    } finally {
      setOccupe(false);
    }
  };

  return (
    <>
      <Champ libelle="Libelle">
        <Saisie value={libelle} onChangeText={setLibelle} />
      </Champ>
      <Champ libelle="Montant">
        <Saisie keyboardType="decimal-pad" value={montant} onChangeText={setMontant} />
      </Champ>
      <Champ libelle="Sens">
        <Puces options={SENS} valeur={type} onChange={setType} />
      </Champ>
      <SelecteurCategorie valeur={categorie} onChange={setCategorie} />
      <ChampDate libelle="Date" valeur={date} onChange={setDate} />
      <ChoixCompte valeur={compteId} onChange={setCompteId} />
      <Message texte={erreur} erreur />
      <Bouton titre="Creer" onPress={valider} occupe={occupe} />
    </>
  );
}
