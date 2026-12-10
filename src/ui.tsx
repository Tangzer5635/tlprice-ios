import { useState, type ReactNode } from "react";
import {
  ActivityIndicator, FlatList, KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type TextInputProps,
} from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { CATEGORIES, euros, formatLocal, libelleCategorie, versDate, type Sens } from "./api";
import { useComptes } from "./hooks";
import { C, MONO } from "./theme";

export function Bouton({ titre, onPress, variante = "plein", occupe, desactive, petit }: {
  titre: string;
  onPress: () => void;
  variante?: "plein" | "secondaire" | "texte" | "danger";
  occupe?: boolean;
  desactive?: boolean;
  petit?: boolean;
}) {
  const fond = variante === "plein" ? C.accent : variante === "secondaire" ? C.accentClair : "transparent";
  const couleur = variante === "plein" ? C.brume : variante === "danger" ? C.debit : C.accent;
  return (
    <Pressable
      onPress={onPress}
      disabled={occupe || desactive}
      style={({ pressed }) => [
        s.bouton,
        petit && s.boutonPetit,
        { backgroundColor: fond, opacity: desactive ? 0.4 : pressed ? 0.7 : 1 },
      ]}
    >
      {occupe ? <ActivityIndicator color={couleur} /> : <Text style={[s.boutonTexte, { color: couleur }]}>{titre}</Text>}
    </Pressable>
  );
}

export function Puces<T extends string | number>({ options, valeur, onChange }: {
  options: { valeur: T; libelle: string }[];
  valeur: T | null;
  onChange: (v: T) => void;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.puces}>
      {options.map((o) => {
        const active = o.valeur === valeur;
        return (
          <Pressable key={String(o.valeur)} onPress={() => onChange(o.valeur)} style={[s.puce, active && s.puceActive]}>
            <Text style={[s.puceTexte, active && s.puceTexteActive]}>{o.libelle}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function SelecteurCompte() {
  const c = useComptes();
  if (c.actifs.length < 2) return null;
  const options: { valeur: number | "tous"; libelle: string }[] = c.actifs.map((x) => ({ valeur: x.id, libelle: x.nom }));
  options.push({ valeur: "tous", libelle: "Tous" });
  return <Puces options={options} valeur={c.selection} onChange={c.choisir} />;
}

export function Montant({ valeur, type, style }: { valeur: number; type: Sens; style?: object }) {
  const debit = type === "DEBIT";
  return (
    <Text style={[s.montant, { color: debit ? C.debit : C.credit }, style]}>
      {debit ? "− " : "+ "}{euros(valeur)}
    </Text>
  );
}

export function Message({ texte, erreur }: { texte?: string; erreur?: boolean }) {
  if (!texte) return null;
  return <Text style={[s.message, erreur && { color: C.debit }]}>{texte}</Text>;
}

export function Vide({ texte }: { texte: string }) {
  return <Text style={s.vide}>{texte}</Text>;
}

export function Chargement() {
  return <ActivityIndicator style={{ marginTop: 40 }} color={C.accent} />;
}

/** Feuille native iOS (pageSheet), qu'on ferme en la tirant vers le bas. */
export function Feuille({ visible, titre, onFermer, children }: {
  visible: boolean;
  titre: ReactNode;
  onFermer: () => void;
  children: ReactNode;
}) {
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onFermer}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.brume }}>
        <View style={s.feuilleTete}>
          <View style={{ flex: 1 }}>{typeof titre === "string" ? <Text style={s.feuilleTitre}>{titre}</Text> : titre}</View>
          <Pressable onPress={onFermer} hitSlop={12}>
            <Text style={s.fermer}>Fermer</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function Champ({ libelle, children }: { libelle: string; children: ReactNode }) {
  return (
    <View style={s.champ}>
      <Text style={s.etiquette}>{libelle}</Text>
      {children}
    </View>
  );
}

export function Saisie(props: TextInputProps) {
  return <TextInput placeholderTextColor={C.encreDouce} {...props} style={[s.saisie, props.style]} />;
}

export function ChampDate({ libelle, valeur, onChange }: { libelle: string; valeur: string; onChange: (iso: string) => void }) {
  return (
    <View style={[s.champ, s.ligne]}>
      <Text style={[s.etiquette, { flex: 1, marginBottom: 0 }]}>{libelle}</Text>
      <DateTimePicker
        value={versDate(valeur)}
        mode="date"
        display="compact"
        locale="fr-FR"
        themeVariant="dark"
        accentColor={C.accent}
        onChange={(_, d) => d && onChange(formatLocal(d))}
      />
    </View>
  );
}

export function SelecteurCategorie({ valeur, onChange }: { valeur: string; onChange: (c: string) => void }) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <Champ libelle="Categorie">
      <Pressable onPress={() => setOuvert(true)} style={s.saisie}>
        <Text style={{ color: C.encre, fontSize: 16 }}>{libelleCategorie(valeur)}</Text>
      </Pressable>
      <Modal visible={ouvert} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOuvert(false)}>
        <View style={{ flex: 1, backgroundColor: C.brume }}>
          <View style={s.feuilleTete}>
            <Text style={[s.feuilleTitre, { flex: 1 }]}>Categorie</Text>
            <Pressable onPress={() => setOuvert(false)} hitSlop={12}>
              <Text style={s.fermer}>Fermer</Text>
            </Pressable>
          </View>
          <FlatList
            data={CATEGORIES}
            keyExtractor={(c) => c[0]}
            renderItem={({ item }) => (
              <Pressable
                style={s.ligneListe}
                onPress={() => {
                  onChange(item[0]);
                  setOuvert(false);
                }}
              >
                <Text style={{ color: item[0] === valeur ? C.accent : C.encre, fontSize: 17 }}>{item[1]}</Text>
              </Pressable>
            )}
          />
        </View>
      </Modal>
    </Champ>
  );
}

export function Carte({ children, style }: { children: ReactNode; style?: object }) {
  return <View style={[s.carte, style]}>{children}</View>;
}

export const s = StyleSheet.create({
  bouton: { minHeight: 46, paddingHorizontal: 18, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  boutonPetit: { minHeight: 36, paddingHorizontal: 12, borderRadius: 10 },
  boutonTexte: { fontSize: 16, fontWeight: "600" },
  puces: { gap: 8, paddingVertical: 6 },
  puce: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: C.filet },
  puceActive: { backgroundColor: C.accentClair, borderColor: C.accent },
  puceTexte: { color: C.encreDouce, fontSize: 15 },
  puceTexteActive: { color: C.accent, fontWeight: "600" },
  montant: { fontFamily: MONO, fontSize: 15 },
  message: { color: C.encreDouce, marginVertical: 8, fontSize: 15 },
  vide: { color: C.encreDouce, textAlign: "center", marginVertical: 24, fontSize: 15 },
  feuilleTete: {
    flexDirection: "row", alignItems: "center", padding: 20, paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.filet,
  },
  feuilleTitre: { color: C.encre, fontSize: 20, fontWeight: "700" },
  fermer: { color: C.accent, fontSize: 17, marginLeft: 12 },
  champ: { marginBottom: 14 },
  ligne: { flexDirection: "row", alignItems: "center" },
  etiquette: { color: C.encreDouce, fontSize: 14, marginBottom: 6 },
  saisie: {
    backgroundColor: C.papier, color: C.encre, fontSize: 16, borderRadius: 10,
    borderWidth: 1, borderColor: C.filet, paddingHorizontal: 12, paddingVertical: 12,
  },
  ligneListe: { paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.filet },
  carte: { backgroundColor: C.papier, borderRadius: 16, padding: 16, marginBottom: 12 },
  titrePage: { color: C.encre, fontSize: 28, fontWeight: "800", marginBottom: 4 },
  intro: { color: C.encreDouce, fontSize: 15, marginBottom: 12 },
  titreSection: { color: C.encre, fontSize: 18, fontWeight: "700", marginTop: 20, marginBottom: 8 },
  libelle: { color: C.encre, fontSize: 16 },
  detail: { color: C.encreDouce, fontSize: 13, marginTop: 2 },
});
