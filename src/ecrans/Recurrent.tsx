import { useState } from "react";
import { ActionSheetIOS, Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { api, libelleCategorie, type Operation, type SaisieOperation } from "../api";
import { useChargement, useComptes } from "../hooks";
import { FormulaireOperation } from "../composants/Formulaires";
import { Bouton, Carte, Chargement, Feuille, Message, Montant, Vide, s } from "../ui";
import { C } from "../theme";

const rythme = (op: Operation) =>
  op.frequence === "MENSUELLE" ? "le " + op.jourDuMois + " du mois" : op.frequence === "HEBDOMADAIRE" ? "chaque semaine" : "chaque annee";

export default function Recurrent() {
  const { donnees: operations, erreur, chargement, recharger } = useChargement<Operation[]>(() => api.get("/api/operations"));
  const comptes = useComptes();
  const [nouvelle, setNouvelle] = useState(false);
  const [enEdition, setEnEdition] = useState<Operation | null>(null);
  const [message, setMessage] = useState("");

  const ajouter = async (saisie: SaisieOperation) => {
    await api.post("/api/operations", saisie);
    setNouvelle(false);
    await recharger();
  };

  const enregistrer = async (saisie: SaisieOperation) => {
    if (!enEdition) return;
    await api.put("/api/operations/" + enEdition.id, saisie);
    setEnEdition(null);
    await recharger();
  };

  const basculer = async (op: Operation) => {
    try {
      await api.put("/api/operations/" + op.id, { ...op, active: !op.active });
      await recharger();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Erreur");
    }
  };

  const supprimer = async (op: Operation) => {
    let detail = op.virementPartenaireId ? "C est un virement : le debit et le credit seront supprimes." : "";
    try {
      const impact = await api.get("/api/operations/" + op.id + "/impact");
      const pertes: string[] = [];
      if (impact.ajustements > 0) pertes.push(impact.ajustements + " ajustement(s) d echeance");
      if (impact.prelevementsRetrouves > 0) pertes.push("le lien avec " + impact.prelevementsRetrouves + " prelevement(s)");
      if (pertes.length) detail += "\nCela retirera aussi " + pertes.join(" et ") + ". Pour garder l historique, utilise plutot Suspendre.";
    } catch {
      /* confirmation simple */
    }
    Alert.alert("Supprimer « " + op.libelle + " » ?", detail.trim() || undefined, [
      { text: "Annuler", style: "cancel" },
      {
        text: "Supprimer",
        style: "destructive",
        onPress: () => {
          api.supprimer("/api/operations/" + op.id).then(recharger).catch((e) => setMessage(e.message));
        },
      },
    ]);
  };

  const actions = (op: Operation) =>
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: op.libelle,
        options: ["Modifier", op.active ? "Suspendre" : "Reactiver", "Supprimer", "Annuler"],
        destructiveButtonIndex: 2,
        cancelButtonIndex: 3,
        userInterfaceStyle: "dark",
      },
      (i) => {
        if (i === 0) setEnEdition(op);
        if (i === 1) basculer(op);
        if (i === 2) supprimer(op);
      }
    );

  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={false} onRefresh={recharger} tintColor={C.accent} />}
    >
      <View style={styles.tete}>
        <View style={{ flex: 1 }}>
          <Text style={s.titrePage}>Recurrent</Text>
          <Text style={s.intro}>Loyer, salaire, abonnements : tout ce qui revient a date fixe.</Text>
        </View>
        <Bouton titre="+ Ajouter" petit onPress={() => setNouvelle(true)} />
      </View>

      <Message texte={erreur || message} erreur />
      {chargement && !operations && <Chargement />}
      {operations?.length === 0 && <Vide texte="Aucune operation." />}

      {(operations ?? []).map((op) => (
        <Pressable key={op.id} onPress={() => actions(op)}>
          <Carte style={[styles.ligne, !op.active && { opacity: 0.45 }]}>
            <View style={{ flex: 1 }}>
              <Text style={s.libelle}>
                {op.libelle}
                {op.virementPartenaireId ? <Text style={styles.badge}>  virement</Text> : null}
                {!op.active ? <Text style={styles.badge}>  suspendue</Text> : null}
              </Text>
              <Text style={s.detail}>
                {rythme(op)} · {libelleCategorie(op.categorie)}
                {comptes.actifs.length > 1 ? " · " + comptes.nomDe(op.compteId) : ""}
              </Text>
            </View>
            <Montant valeur={op.montant} type={op.type} />
          </Carte>
        </Pressable>
      ))}

      <Feuille visible={nouvelle} titre="Nouvelle operation" onFermer={() => setNouvelle(false)}>
        <FormulaireOperation onValider={ajouter} />
      </Feuille>

      <Feuille visible={enEdition !== null} titre={"Modifier « " + (enEdition?.libelle ?? "") + " »"} onFermer={() => setEnEdition(null)}>
        {enEdition && <FormulaireOperation key={enEdition.id} initiale={enEdition} onValider={enregistrer} />}
      </Feuille>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  tete: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  ligne: { flexDirection: "row", alignItems: "center", gap: 10 },
  badge: { color: C.accent, fontSize: 12 },
});
