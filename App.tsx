import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { api, ecouterSessionExpiree } from "./src/api";
import { ContexteComptes, useEtatComptes } from "./src/hooks";
import { C } from "./src/theme";
import Connexion from "./src/ecrans/Connexion";
import Solde from "./src/ecrans/Solde";
import Calendrier from "./src/ecrans/Calendrier";
import Recurrent from "./src/ecrans/Recurrent";
import Import from "./src/ecrans/Import";

type Onglet = "calendrier" | "recurrent" | "solde" | "import";

const ONGLETS: { id: Onglet; libelle: string; icone: string }[] = [
  { id: "calendrier", libelle: "Calendrier", icone: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" },
  { id: "recurrent", libelle: "Recurrent", icone: "M4 10a8 8 0 0113-5m3 9a8 8 0 01-13 5M4 5v5h5m11 9v-5h-5" },
  { id: "solde", libelle: "Solde", icone: "M3 17l5-6 4 4 6-8 3 3" },
  { id: "import", libelle: "Import", icone: "M12 4v11m0 0l-4-4m4 4l4-4M5 19h14" },
];

export default function App() {
  const [email, setEmail] = useState<string | null>(null);
  const [chargement, setChargement] = useState(true);

  useEffect(() => {
    ecouterSessionExpiree(() => setEmail(null));
    api
      .get("/api/auth/moi")
      .then((moi) => setEmail(moi.email))
      .catch(() => setEmail(null))
      .finally(() => setChargement(false));
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      {chargement ? (
        <View style={styles.attente}>
          <ActivityIndicator color={C.accent} />
        </View>
      ) : email ? (
        <Principal email={email} onDeconnecte={() => setEmail(null)} />
      ) : (
        <Connexion onConnecte={setEmail} />
      )}
    </SafeAreaProvider>
  );
}

function Principal({ email, onDeconnecte }: { email: string; onDeconnecte: () => void }) {
  const [onglet, setOnglet] = useState<Onglet>("solde");
  const comptes = useEtatComptes();

  const deconnecter = () =>
    Alert.alert("Se deconnecter ?", email, [
      { text: "Annuler", style: "cancel" },
      {
        text: "Se deconnecter",
        style: "destructive",
        onPress: () => {
          api.post("/api/auth/logout").catch(() => {}).finally(onDeconnecte);
        },
      },
    ]);

  return (
    <ContexteComptes.Provider value={comptes}>
      <SafeAreaView style={styles.app} edges={["top"]}>
        <View style={styles.entete}>
          <Text style={styles.marque}>
            tlprice<Text style={{ color: C.accent }}>·</Text>
          </Text>
          <Pressable onPress={deconnecter} hitSlop={10}>
            <Text style={styles.compte}>{email}</Text>
          </Pressable>
        </View>

        <View style={{ flex: 1 }}>
          {onglet === "solde" && <Solde />}
          {onglet === "calendrier" && <Calendrier />}
          {onglet === "recurrent" && <Recurrent />}
          {onglet === "import" && <Import />}
        </View>
      </SafeAreaView>

      <SafeAreaView edges={["bottom"]} style={styles.barre}>
        {ONGLETS.map((o) => {
          const actif = o.id === onglet;
          const couleur = actif ? C.accent : C.encreDouce;
          return (
            <Pressable key={o.id} style={styles.onglet} onPress={() => setOnglet(o.id)}>
              <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke={couleur} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
                <Path d={o.icone} />
              </Svg>
              <Text style={[styles.ongletTexte, { color: couleur }]}>{o.libelle}</Text>
            </Pressable>
          );
        })}
      </SafeAreaView>
    </ContexteComptes.Provider>
  );
}

const styles = StyleSheet.create({
  attente: { flex: 1, backgroundColor: C.brume, alignItems: "center", justifyContent: "center" },
  app: { flex: 1, backgroundColor: C.brume },
  entete: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingVertical: 10 },
  marque: { color: C.encre, fontSize: 22, fontWeight: "800" },
  compte: { color: C.encreDouce, fontSize: 13 },
  barre: {
    flexDirection: "row", backgroundColor: C.papier,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.filet,
  },
  onglet: { flex: 1, alignItems: "center", paddingTop: 8, paddingBottom: 4 },
  ongletTexte: { fontSize: 11, marginTop: 2 },
});
