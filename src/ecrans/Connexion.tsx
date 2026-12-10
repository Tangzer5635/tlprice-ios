import { useState } from "react";
import { KeyboardAvoidingView, StyleSheet, Text, View } from "react-native";
import { api, ErreurApi } from "../api";
import { Bouton, Champ, Message, Saisie } from "../ui";
import { C } from "../theme";

export default function Connexion({ onConnecte }: { onConnecte: (email: string) => void }) {
  const [email, setEmail] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [visible, setVisible] = useState(false);
  const [erreur, setErreur] = useState("");
  const [enCours, setEnCours] = useState(false);

  const soumettre = async () => {
    setErreur("");
    setEnCours(true);
    try {
      await api.login(email.trim(), motDePasse);
      onConnecte(email.toLowerCase().trim());
    } catch (e) {
      if (e instanceof ErreurApi && e.statut === 401) setErreur("Email ou mot de passe incorrect.");
      else if (e instanceof ErreurApi && e.statut === 429) setErreur(e.message || "Trop de tentatives. Reessaie plus tard.");
      else setErreur(e instanceof Error ? e.message : "Erreur inattendue");
    } finally {
      setEnCours(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.ecran}>
      <View style={styles.carte}>
        <Text style={styles.marque}>
          tlprice<Text style={{ color: C.accent }}>·</Text>
        </Text>
        <Text style={styles.sousTitre}>Ton solde projete, malgre le retard d affichage de ta banque.</Text>

        <Champ libelle="Email">
          <Saisie
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            textContentType="username"
            autoComplete="email"
          />
        </Champ>
        <Champ libelle="Mot de passe">
          <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
            <Saisie
              style={{ flex: 1 }}
              value={motDePasse}
              onChangeText={setMotDePasse}
              secureTextEntry={!visible}
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="password"
              onSubmitEditing={soumettre}
              returnKeyType="go"
            />
            <Bouton variante="texte" petit titre={visible ? "Masquer" : "Afficher"} onPress={() => setVisible(!visible)} />
          </View>
        </Champ>
        <Message texte={erreur} erreur />
        <Bouton titre="Se connecter" onPress={soumettre} occupe={enCours} desactive={!email || !motDePasse} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  ecran: { flex: 1, backgroundColor: C.brume, justifyContent: "center", padding: 24 },
  carte: { backgroundColor: C.papier, borderRadius: 20, padding: 24 },
  marque: { color: C.encre, fontSize: 40, fontWeight: "800" },
  sousTitre: { color: C.encreDouce, fontSize: 15, marginTop: 6, marginBottom: 24 },
});
