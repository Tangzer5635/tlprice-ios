import { useMemo, useState } from "react";
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { api, dateFr, euros, formatLocal, versDate, type Mouvement, type PointPasse, type SoldeProjete } from "../api";
import { useChargement, useComptes } from "../hooks";
import Courbe from "../composants/Courbe";
import { Carte, ChampDate, Chargement, Message, Montant, Puces, s, SelecteurCompte, Vide } from "../ui";
import { C, MONO } from "../theme";

const dansNJours = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return formatLocal(d);
};
const finDeMois = () => {
  const d = new Date();
  return formatLocal(new Date(d.getFullYear(), d.getMonth() + 1, 0));
};

const jourRelatif = (iso: string) => {
  const ecart = Math.round((versDate(iso).getTime() - versDate(formatLocal(new Date())).getTime()) / 86400000);
  if (ecart === 0) return "Aujourd hui";
  if (ecart === 1) return "Demain";
  return versDate(iso).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });
};

type Projections = { reelle: SoldeProjete; affichee: SoldeProjete };

export default function Solde() {
  const comptes = useComptes();
  const [date, setDate] = useState(finDeMois());
  const [scenario, setScenario] = useState<number>(0);
  const [message, setMessage] = useState("");
  const [rafraichit, setRafraichit] = useState(false);
  const filtre = comptes.parametre ? "&" + comptes.parametre : "";

  const { donnees, erreur, recharger } = useChargement<Projections | null>(async () => {
    if (!comptes.pret) return null;
    const reelle: SoldeProjete = await api.get("/api/solde/projete?date=" + date + filtre);
    const affichee = scenario === 0 ? reelle : await api.get("/api/solde/projete?date=" + date + "&scenario=" + scenario + filtre);
    return { reelle, affichee };
  }, [date, scenario, filtre, comptes.pret]);

  const historique = useChargement<PointPasse[] | null>(
    () => (comptes.pret ? api.get("/api/historique?jours=45" + filtre) : Promise.resolve(null)),
    [filtre, comptes.pret]
  );
  const scenarios = useChargement<{ id: number; nom: string }[]>(() => api.get("/api/scenarios"));

  const rafraichir = async () => {
    setRafraichit(true);
    setMessage("");
    try {
      if (comptes.connectee) {
        await api.post("/api/banque/synchroniser");
        setMessage("Solde synchronise avec ta banque.");
      }
      await Promise.all([recharger(), historique.recharger(), comptes.recharger()]);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Erreur");
    } finally {
      setRafraichit(false);
    }
  };

  const supprimerDepense = (m: Mouvement) =>
    Alert.alert("Supprimer « " + m.libelle + " » ?", "Elle ne sera plus comptee dans ton solde.", [
      { text: "Annuler", style: "cancel" },
      {
        text: "Supprimer",
        style: "destructive",
        onPress: () => {
          api.supprimer("/api/transactions/" + m.transactionId).then(recharger).catch((e) => setMessage(e.message));
        },
      },
    ]);

  const parJour = useMemo(() => {
    const groupes = new Map<string, Mouvement[]>();
    for (const m of donnees?.affichee.mouvements ?? []) groupes.set(m.date, [...(groupes.get(m.date) ?? []), m]);
    return Array.from(groupes.entries()).map(([jour, liste]) => ({
      jour,
      liste,
      net: liste.reduce((n, m) => n + (m.type === "DEBIT" ? -Number(m.montant) : Number(m.montant)), 0),
    }));
  }, [donnees]);

  const horizons = [
    { valeur: dansNJours(7), libelle: "7 jours" },
    { valeur: finDeMois(), libelle: "Fin du mois" },
    { valeur: dansNJours(30), libelle: "30 jours" },
    { valeur: dansNJours(90), libelle: "90 jours" },
    { valeur: dansNJours(365), libelle: "12 mois" },
  ];

  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={rafraichit} onRefresh={rafraichir} tintColor={C.accent} />}
    >
      <SelecteurCompte />
      {!donnees ? (
        erreur ? <Message texte={erreur} erreur /> : <Chargement />
      ) : (
        <>
          <Carte style={{ backgroundColor: C.hero }}>
            <Text style={styles.eyebrow}>Ce qu il te restera le {dateFr(donnees.affichee.dateProjection)}</Text>
            <Text style={[styles.hero, donnees.affichee.soldeProjete < 0 && { color: C.debit }]}>
              {euros(donnees.affichee.soldeProjete)}
            </Text>

            <Puces options={horizons} valeur={date} onChange={setDate} />
            <ChampDate libelle="Autre date" valeur={date} onChange={setDate} />

            <View style={styles.bandes}>
              <Bande titre="Banque" valeur={euros(donnees.affichee.soldeReel)} sous={"au " + dateFr(donnees.affichee.dateMaj)} />
              <Bande titre="Entrees" valeur={"+ " + euros(donnees.affichee.totalCredits)} couleur={C.credit} />
              <Bande titre="Sorties" valeur={"− " + euros(donnees.affichee.totalDebits)} couleur={C.debit} />
            </View>

            {(scenarios.donnees ?? []).length > 0 && (
              <>
                <Puces
                  options={[{ valeur: 0, libelle: "Reel" }, ...(scenarios.donnees ?? []).map((x) => ({ valeur: x.id, libelle: x.nom }))]}
                  valeur={scenario}
                  onChange={setScenario}
                />
                {scenario !== 0 && (
                  <Text style={styles.sous}>
                    Sans le scenario : {euros(donnees.reelle.soldeProjete)} (ecart{" "}
                    {euros(donnees.affichee.soldeProjete - donnees.reelle.soldeProjete)})
                  </Text>
                )}
              </>
            )}

            <Courbe
              soldeReel={donnees.affichee.soldeReel}
              dateMaj={donnees.affichee.dateMaj}
              dateProjection={donnees.affichee.dateProjection}
              mouvements={donnees.affichee.mouvements}
              historique={historique.donnees ?? []}
            />
          </Carte>

          <Message texte={message} />
          <Text style={styles.astuce}>
            {comptes.connectee ? "Tire vers le bas pour synchroniser avec ta banque." : "Tire vers le bas pour actualiser."}
          </Text>

          <Text style={s.titreSection}>D ici la</Text>
          {parJour.length === 0 && <Vide texte="Aucun mouvement prevu." />}
          {parJour.map((g) => (
            <View key={g.jour} style={{ marginBottom: 14 }}>
              <View style={styles.jourTete}>
                <Text style={styles.jourNom}>{jourRelatif(g.jour)}</Text>
                <Text style={[styles.jourNet, { color: g.net < 0 ? C.debit : C.credit }]}>
                  {g.net < 0 ? "− " : "+ "}{euros(Math.abs(g.net))}
                </Text>
              </View>
              <Carte style={{ paddingVertical: 4 }}>
                {g.liste.map((m, i) => (
                  <Pressable
                    key={i}
                    style={[styles.mouvement, i > 0 && styles.separateur]}
                    onLongPress={m.origine === "TRANSACTION" && m.transactionId != null ? () => supprimerDepense(m) : undefined}
                  >
                    <View style={[styles.barre, { backgroundColor: m.type === "DEBIT" ? C.debit : C.credit }]} />
                    <View style={{ flex: 1 }}>
                      <Text style={s.libelle}>{m.libelle}</Text>
                      {comptes.selection === "tous" && <Text style={s.detail}>{comptes.nomDe(m.compteId)}</Text>}
                      {m.origine === "TRANSACTION" && <Text style={styles.badge}>pas encore debitee · appui long pour supprimer</Text>}
                      {m.origine === "SCENARIO" && <Text style={styles.badge}>scenario</Text>}
                    </View>
                    <Montant valeur={m.montant} type={m.type} />
                  </Pressable>
                ))}
              </Carte>
            </View>
          ))}
        </>
      )}
    </ScrollView>
  );
}

function Bande({ titre, valeur, sous, couleur }: { titre: string; valeur: string; sous?: string; couleur?: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={styles.bandeTitre}>{titre}</Text>
      <Text style={[styles.bandeValeur, couleur ? { color: couleur } : null]} numberOfLines={1} adjustsFontSizeToFit>
        {valeur}
      </Text>
      {sous && <Text style={styles.sous}>{sous}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  eyebrow: { color: C.encreDouce, fontSize: 14 },
  hero: { color: C.encre, fontSize: 44, fontWeight: "700", fontFamily: MONO, marginVertical: 8 },
  bandes: { flexDirection: "row", gap: 10, marginVertical: 12 },
  bandeTitre: { color: C.encreDouce, fontSize: 12, textTransform: "uppercase" },
  bandeValeur: { color: C.encre, fontSize: 15, fontFamily: MONO, marginTop: 2 },
  sous: { color: C.encreDouce, fontSize: 12, marginTop: 2 },
  astuce: { color: C.encreDouce, fontSize: 12, textAlign: "center", marginTop: 4 },
  jourTete: { flexDirection: "row", justifyContent: "space-between", marginBottom: 6, paddingHorizontal: 4 },
  jourNom: { color: C.encre, fontWeight: "700", fontSize: 15, textTransform: "capitalize" },
  jourNet: { fontFamily: MONO, fontSize: 14 },
  mouvement: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10 },
  separateur: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.filet },
  barre: { width: 4, alignSelf: "stretch", borderRadius: 2 },
  badge: { color: C.accent, fontSize: 12, marginTop: 2 },
});
