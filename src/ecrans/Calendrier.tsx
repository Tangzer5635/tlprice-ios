import { useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { api, euros, formatLocal, jourLong, libelleCategorie, NOMS_MOIS, versDate, type JourCalendrier } from "../api";
import { useChargement, useComptes } from "../hooks";
import { Carte, Feuille, Message, Montant, SelecteurCompte, Vide, s } from "../ui";
import { C, MONO } from "../theme";

const ENTIER = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const JOURS = ["lun", "mar", "mer", "jeu", "ven", "sam", "dim"];

export default function Calendrier() {
  const maintenant = new Date();
  const [annee, setAnnee] = useState(maintenant.getFullYear());
  const [mois, setMois] = useState(maintenant.getMonth() + 1);
  const [ouvert, setOuvert] = useState<JourCalendrier | null>(null);
  const comptes = useComptes();
  const departX = useRef(0);

  const { donnees: jours, erreur } = useChargement<JourCalendrier[] | null>(
    () => comptes.pret
      ? api.get(`/api/calendrier/${annee}/${String(mois).padStart(2, "0")}` + (comptes.parametre ? "?" + comptes.parametre : ""))
      : Promise.resolve(null),
    [annee, mois, comptes.parametre, comptes.pret]
  );

  const naviguer = (delta: number) => {
    const d = new Date(annee, mois - 1 + delta, 1);
    setAnnee(d.getFullYear());
    setMois(d.getMonth() + 1);
  };

  const bilan = useMemo(() => {
    let revenus = 0, depenses = 0;
    for (const j of jours ?? []) {
      for (const m of j.mouvements) {
        if (m.origine === "SCENARIO" || (comptes.selection === "tous" && m.virement)) continue;
        if (m.type === "CREDIT") revenus += Number(m.montant);
        else depenses += Number(m.montant);
      }
    }
    return { revenus, depenses };
  }, [jours, comptes.selection]);

  const decalage = jours && jours.length ? (versDate(jours[0].date).getDay() + 6) % 7 : 0;
  const aujourdhui = formatLocal(new Date());
  const cases: (JourCalendrier | null)[] = [...Array(decalage).fill(null), ...(jours ?? [])];

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
      <View style={styles.titreMois}>
        <Pressable onPress={() => naviguer(-1)} hitSlop={14}><Text style={styles.fleche}>‹</Text></Pressable>
        <Text style={styles.mois}>{NOMS_MOIS[mois - 1]} {annee}</Text>
        <Pressable onPress={() => naviguer(1)} hitSlop={14}><Text style={styles.fleche}>›</Text></Pressable>
      </View>

      <SelecteurCompte />

      <View style={styles.bilan}>
        <Bilan titre="Revenus" valeur={"+ " + euros(bilan.revenus)} couleur={C.credit} />
        <Bilan titre="Depenses" valeur={"− " + euros(bilan.depenses)} couleur={C.debit} />
        <Bilan titre="Reste" valeur={euros(bilan.revenus - bilan.depenses)} couleur={bilan.revenus < bilan.depenses ? C.debit : C.encre} />
      </View>

      <Message texte={erreur} erreur />

      <View
        style={styles.grille}
        onTouchStart={(e) => (departX.current = e.nativeEvent.pageX)}
        onTouchEnd={(e) => {
          const dx = e.nativeEvent.pageX - departX.current;
          if (Math.abs(dx) > 60) naviguer(dx < 0 ? 1 : -1);
        }}
      >
        {JOURS.map((j) => <Text key={j} style={styles.enteteJour}>{j}</Text>)}
        {cases.map((jour, i) =>
          jour === null ? (
            <View key={"vide" + i} style={styles.case} />
          ) : (
            <Pressable
              key={jour.date}
              onPress={() => setOuvert(jour)}
              style={[styles.case, styles.casePleine, jour.date === aujourdhui && styles.aujourdhui]}
            >
              <Text style={styles.numero}>{Number(jour.date.slice(-2))}</Text>
              <View style={styles.points}>
                {jour.mouvements.slice(0, 4).map((m, k) => (
                  <View key={k} style={[styles.point, { backgroundColor: m.type === "DEBIT" ? C.debit : C.credit }]} />
                ))}
              </View>
              <Text style={[styles.soldeJour, jour.soldeProjete < 0 && { color: C.debit }]} numberOfLines={1} adjustsFontSizeToFit>
                {ENTIER.format(jour.soldeProjete)}
              </Text>
            </Pressable>
          )
        )}
      </View>
      <Text style={styles.note}>Touche un jour pour le detail, balaye pour changer de mois.</Text>

      <Feuille
        visible={ouvert !== null}
        onFermer={() => setOuvert(null)}
        titre={
          ouvert && (
            <View>
              <Text style={[s.feuilleTitre, { textTransform: "capitalize" }]}>{jourLong(ouvert.date)}</Text>
              <Text style={s.detail}>
                Solde en fin de journee :{" "}
                <Text style={{ color: ouvert.soldeProjete < 0 ? C.debit : C.encre, fontFamily: MONO }}>{euros(ouvert.soldeProjete)}</Text>
              </Text>
            </View>
          )
        }
      >
        {ouvert && ouvert.mouvements.length === 0 && <Vide texte="Aucun mouvement ce jour." />}
        {ouvert && ouvert.mouvements.length > 0 && (
          <Carte>
            {ouvert.mouvements.map((m, i) => (
              <View key={i} style={[styles.ligne, i > 0 && styles.separateur]}>
                <View style={{ flex: 1 }}>
                  <Text style={s.libelle}>{m.libelle}</Text>
                  <Text style={s.detail}>
                    {libelleCategorie(m.categorie)}
                    {m.origine === "TRANSACTION" ? " · pas encore debitee" : ""}
                  </Text>
                </View>
                <Montant valeur={m.montant} type={m.type} />
              </View>
            ))}
          </Carte>
        )}
      </Feuille>
    </ScrollView>
  );
}

function Bilan({ titre, valeur, couleur }: { titre: string; valeur: string; couleur: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={styles.bilanTitre}>{titre}</Text>
      <Text style={[styles.bilanValeur, { color: couleur }]} numberOfLines={1} adjustsFontSizeToFit>{valeur}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  titreMois: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  fleche: { color: C.accent, fontSize: 34, paddingHorizontal: 8 },
  mois: { color: C.encre, fontSize: 24, fontWeight: "800", textTransform: "capitalize" },
  bilan: { flexDirection: "row", gap: 10, backgroundColor: C.papier, borderRadius: 14, padding: 14, marginVertical: 10 },
  bilanTitre: { color: C.encreDouce, fontSize: 12, textTransform: "uppercase" },
  bilanValeur: { fontFamily: MONO, fontSize: 15, marginTop: 2 },
  grille: { flexDirection: "row", flexWrap: "wrap" },
  enteteJour: { width: `${100 / 7}%`, textAlign: "center", color: C.encreDouce, fontSize: 12, marginBottom: 6 },
  case: { width: `${100 / 7}%`, aspectRatio: 0.8, padding: 2 },
  casePleine: { backgroundColor: C.papier, borderRadius: 8, borderWidth: 2, borderColor: C.brume, justifyContent: "space-between" },
  aujourdhui: { borderColor: C.accent },
  numero: { color: C.encre, fontSize: 13, fontWeight: "600", marginLeft: 3 },
  points: { flexDirection: "row", gap: 2, marginLeft: 3 },
  point: { width: 5, height: 5, borderRadius: 3 },
  soldeJour: { color: C.encreDouce, fontSize: 10, fontFamily: MONO, textAlign: "right", marginRight: 2 },
  note: { color: C.encreDouce, fontSize: 12, textAlign: "center", marginTop: 10 },
  ligne: { flexDirection: "row", alignItems: "center", paddingVertical: 10, gap: 10 },
  separateur: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.filet },
});
