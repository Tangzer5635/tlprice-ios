import { useMemo, useState } from "react";
import { ActionSheetIOS, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { api, jourLong, prochaineDate, versDate, type SaisieOperation, type TransactionBancaire } from "../api";
import { useChargement, useComptes } from "../hooks";
import { FormulaireOperation, FormulairePonctuel, type SaisiePonctuelle } from "../composants/Formulaires";
import { Carte, Chargement, Feuille, Message, Montant, Puces, Vide, s } from "../ui";
import { C } from "../theme";

type Formulaire = { mode: "recurrent" | "ponctuel"; ligne: TransactionBancaire };

const nomPropose = (l: TransactionBancaire) => l.libelleAuto ?? l.nomAbonnement ?? l.libelle;
const categorieProposee = (l: TransactionBancaire) =>
  l.categorieAuto ?? (l.type === "CREDIT" ? "REVENUS" : l.nomAbonnement ? "ABONNEMENTS" : "AUTRE");

export default function Import() {
  const comptes = useComptes();
  const [jours, setJours] = useState(30);
  const [filtre, setFiltre] = useState<"tout" | "abonnements" | "ignorees">("tout");
  const [formulaire, setFormulaire] = useState<Formulaire | null>(null);
  const [message, setMessage] = useState("");
  const [rafraichit, setRafraichit] = useState(false);

  const { donnees: lignes, chargement, erreur, recharger } = useChargement<TransactionBancaire[]>(
    () => (comptes.connectee ? api.get("/api/banque/transactions?jours=" + jours) : Promise.resolve([])),
    [jours, comptes.connectee]
  );

  const probables = (lignes ?? []).filter((l) => l.nomAbonnement !== null && !l.dejaImporte && !l.ignoree).length;

  const parJour = useMemo(() => {
    const visibles = (lignes ?? []).filter((l) =>
      filtre === "ignorees" ? l.ignoree : !l.ignoree && (filtre !== "abonnements" || l.nomAbonnement !== null)
    );
    const groupes = new Map<string, TransactionBancaire[]>();
    for (const l of visibles) groupes.set(l.date, [...(groupes.get(l.date) ?? []), l]);
    return Array.from(groupes.entries()).sort(([a], [b]) => b.localeCompare(a));
  }, [lignes, filtre]);

  const lier = (l: TransactionBancaire, type: "IMPORT" | "PONCTUELLE", cibleId: number) =>
    api.post(`/api/banque/transactions/${l.id}/lien`, { type, cibleId });

  /** Retenir le nom choisi pour les prochaines lignes semblables. */
  const apprendre = async (l: TransactionBancaire, libelle: string, categorie: string) => {
    if (libelle === l.libelle && l.libelleAuto === null) return;
    await api.post("/api/regles-renommage", { libelleOriginal: l.libelle, libelleFinal: libelle, categorie }).catch(() => {});
  };

  const creerOperation = async (l: TransactionBancaire, saisie: SaisieOperation) => {
    const op = await api.post("/api/operations", saisie);
    await apprendre(l, saisie.libelle, saisie.categorie);
    await lier(l, "IMPORT", op.id);
  };

  const executer = async (action: () => Promise<void>) => {
    setMessage("");
    try {
      await action();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Erreur");
    }
  };

  const ajouterAbonnement = (l: TransactionBancaire) =>
    executer(async () => {
      const jour = versDate(l.date).getDate();
      await creerOperation(l, {
        libelle: nomPropose(l), montant: l.montant, type: l.type, frequence: "MENSUELLE", jourDuMois: jour,
        categorie: categorieProposee(l), dateDebut: prochaineDate(l.date, "MENSUELLE"), dateFin: null, active: true,
        compteId: l.compteId,
      });
      setMessage(`${nomPropose(l)} ajoute aux abonnements (le ${jour} de chaque mois).`);
      await recharger();
    });

  const ignorer = (l: TransactionBancaire) =>
    executer(async () => {
      await api.patch(`/api/banque/transactions/${l.id}/ignoree`, { ignoree: !l.ignoree });
      await recharger();
    });

  const validerRecurrent = async (saisie: SaisieOperation) => {
    if (!formulaire) return;
    await creerOperation(formulaire.ligne, saisie);
    setFormulaire(null);
    setMessage(`${saisie.libelle} ajoute aux operations recurrentes.`);
    await recharger();
  };

  const validerPonctuel = async (saisie: SaisiePonctuelle) => {
    if (!formulaire) return;
    const t = await api.post("/api/transactions", { ...saisie, debiteeEnBanque: true });
    await apprendre(formulaire.ligne, saisie.libelle, saisie.categorie);
    await lier(formulaire.ligne, "PONCTUELLE", t.id);
    setFormulaire(null);
    setMessage(`${saisie.libelle} ajoute.`);
    await recharger();
  };

  const actions = (l: TransactionBancaire) => {
    if (l.dejaImporte) {
      ActionSheetIOS.showActionSheetWithOptions(
        { title: nomPropose(l), message: "Deja dans tlprice", options: [l.ignoree ? "Reafficher" : "Ignorer", "Annuler"], cancelButtonIndex: 1, userInterfaceStyle: "dark" },
        (i) => i === 0 && ignorer(l)
      );
      return;
    }
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: nomPropose(l),
        message: l.libelle,
        options: ["+ Abonnement mensuel", "Operation recurrente…", "Depense ponctuelle…", l.ignoree ? "Reafficher" : "Ignorer", "Annuler"],
        cancelButtonIndex: 4,
        userInterfaceStyle: "dark",
      },
      (i) => {
        if (i === 0) ajouterAbonnement(l);
        if (i === 1) setFormulaire({ mode: "recurrent", ligne: l });
        if (i === 2) setFormulaire({ mode: "ponctuel", ligne: l });
        if (i === 3) ignorer(l);
      }
    );
  };

  const rafraichir = async () => {
    setRafraichit(true);
    await executer(async () => {
      await api.post("/api/banque/transactions/actualiser");
      setMessage("Historique recharge depuis ta banque.");
      await recharger();
    });
    setRafraichit(false);
  };

  if (!comptes.connectee) {
    return (
      <View style={{ padding: 16 }}>
        <Text style={s.titrePage}>Import bancaire</Text>
        <Text style={s.intro}>Connecte d abord ta banque depuis la version web (Reglages → Banque) pour retrouver tes transactions ici.</Text>
      </View>
    );
  }

  const l0 = formulaire?.ligne;

  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={rafraichit} onRefresh={rafraichir} tintColor={C.accent} />}
    >
      <Text style={s.titrePage}>Import bancaire</Text>
      <Text style={s.intro}>Touche une transaction pour en faire un abonnement, une operation recurrente ou une depense.</Text>

      <Puces options={[30, 60, 90].map((n) => ({ valeur: n, libelle: n + " jours" }))} valeur={jours} onChange={setJours} />
      <Puces
        options={[
          { valeur: "tout" as const, libelle: "Tout" },
          { valeur: "abonnements" as const, libelle: `Abonnements probables (${probables})` },
          { valeur: "ignorees" as const, libelle: "Ignorees" },
        ]}
        valeur={filtre}
        onChange={setFiltre}
      />

      <Message texte={message} />
      <Message texte={erreur} erreur />
      {chargement && !lignes && <Chargement />}
      {lignes && parJour.length === 0 && <Vide texte="Aucune transaction sur cette periode." />}

      {parJour.map(([date, liste]) => (
        <View key={date}>
          <Text style={styles.jour}>{jourLong(date)}</Text>
          <Carte style={{ paddingVertical: 4 }}>
            {liste.map((l, i) => (
              <Pressable key={l.id} onPress={() => actions(l)} style={[styles.ligne, i > 0 && styles.separateur, l.ignoree && { opacity: 0.45 }]}>
                <View style={{ flex: 1 }}>
                  <Text style={s.libelle}>{l.libelleAuto ?? l.libelle}</Text>
                  {comptes.actifs.length > 1 && <Text style={s.detail}>{comptes.nomDe(l.compteId)}</Text>}
                  {l.nomAbonnement && !l.dejaImporte && <Text style={styles.badge}>abonnement ?</Text>}
                  {l.virementInterne ? (
                    <Text style={styles.badgeDoux}>virement entre tes comptes</Text>
                  ) : l.dejaImporte ? (
                    <Text style={styles.badgeDoux}>deja dans tlprice</Text>
                  ) : null}
                </View>
                <Montant valeur={l.montant} type={l.type} />
              </Pressable>
            ))}
          </Carte>
        </View>
      ))}

      <Feuille
        visible={formulaire !== null}
        onFermer={() => setFormulaire(null)}
        titre={
          formulaire && (
            <View>
              <Text style={s.feuilleTitre}>{formulaire.mode === "recurrent" ? "Operation recurrente" : "Depense ponctuelle"}</Text>
              <Text style={s.detail}>Libelle bancaire : {formulaire.ligne.libelle}</Text>
            </View>
          )
        }
      >
        {formulaire?.mode === "recurrent" && l0 && (
          <FormulaireOperation
            key={l0.id}
            libelleValider="Creer"
            initiale={{
              libelle: nomPropose(l0), montant: l0.montant, type: l0.type, frequence: "MENSUELLE",
              jourDuMois: versDate(l0.date).getDate(), categorie: categorieProposee(l0),
              // Apres l'occurrence deja debitee : pas de double comptage.
              dateDebut: prochaineDate(l0.date, "MENSUELLE"), compteId: l0.compteId,
            }}
            onValider={validerRecurrent}
          />
        )}
        {formulaire?.mode === "ponctuel" && l0 && (
          <FormulairePonctuel
            key={l0.id}
            initiale={{
              libelle: nomPropose(l0), montant: l0.montant, type: l0.type, categorie: categorieProposee(l0),
              dateOperation: l0.date, compteId: l0.compteId,
            }}
            onValider={validerPonctuel}
          />
        )}
      </Feuille>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  jour: { color: C.encre, fontWeight: "700", fontSize: 15, marginTop: 14, marginBottom: 6, textTransform: "capitalize" },
  ligne: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10 },
  separateur: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.filet },
  badge: { color: C.accent, fontSize: 12, marginTop: 2 },
  badgeDoux: { color: C.encreDouce, fontSize: 12, marginTop: 2 },
});
