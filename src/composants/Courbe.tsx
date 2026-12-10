import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import Svg, { Circle, Line, Path } from "react-native-svg";
import { dateFr, euros, formatLocal, versDate, type Mouvement, type PointPasse } from "../api";
import { C, MONO } from "../theme";

type Point = { date: string; solde: number; passe: boolean };

const H = 180;
const MARGE = 14;

const lendemain = (iso: string) => {
  const d = versDate(iso);
  d.setDate(d.getDate() + 1);
  return formatLocal(d);
};

/** Passe constate (trait plein gris) + futur projete (pointille). Glisser le doigt pour lire un jour. */
export default function Courbe({ soldeReel, dateMaj, dateProjection, mouvements, historique }: {
  soldeReel: number;
  dateMaj: string;
  dateProjection: string;
  mouvements: Mouvement[];
  historique: PointPasse[];
}) {
  const [largeur, setLargeur] = useState(0);
  const [touche, setTouche] = useState<number | null>(null);

  const points = useMemo(() => {
    const parJour = new Map<string, number>();
    for (const m of mouvements) {
      const v = m.type === "CREDIT" ? Number(m.montant) : -Number(m.montant);
      parJour.set(m.date, (parJour.get(m.date) ?? 0) + v);
    }
    const resultat: Point[] = [];
    for (const h of historique) {
      if (h.date < dateMaj) resultat.push({ date: h.date, solde: Number(h.soldeReel), passe: true });
    }
    let solde = Number(soldeReel);
    resultat.push({ date: dateMaj, solde, passe: false });
    let jour = lendemain(dateMaj);
    let garde = 0;
    while (jour <= dateProjection && garde < 800) {
      solde += parJour.get(jour) ?? 0;
      resultat.push({ date: jour, solde, passe: false });
      jour = lendemain(jour);
      garde++;
    }
    return resultat;
  }, [soldeReel, dateMaj, dateProjection, mouvements, historique]);

  if (points.length < 2) return null;

  const soldes = points.map((p) => p.solde);
  let bas = Math.min(...soldes, 0);
  let haut = Math.max(...soldes, 0);
  if (haut === bas) haut = bas + 1;
  const marge = (haut - bas) * 0.1;
  bas -= marge;
  haut += marge;

  const x = (i: number) => MARGE + (i / (points.length - 1)) * (largeur - 2 * MARGE);
  const y = (v: number) => MARGE + ((haut - v) / (haut - bas)) * (H - 2 * MARGE);

  const trace = (filtre: (p: Point, i: number) => boolean) => {
    let d = "";
    points.forEach((p, i) => {
      if (filtre(p, i)) d += (d ? "L" : "M") + x(i).toFixed(1) + "," + y(p.solde).toFixed(1);
    });
    return d;
  };
  const indexBascule = points.findIndex((p) => !p.passe);
  const passe = trace((p, i) => p.passe || i === indexBascule);
  const futur = trace((p) => !p.passe);

  let indexMin = indexBascule;
  for (let i = indexBascule; i < points.length; i++) if (points[i].solde < points[indexMin].solde) indexMin = i;
  const choisi = touche !== null ? points[touche] : points[indexMin];
  const indexChoisi = touche ?? indexMin;

  const lire = (px: number) => {
    if (largeur === 0) return;
    const i = Math.round(((px - MARGE) / (largeur - 2 * MARGE)) * (points.length - 1));
    setTouche(Math.max(0, Math.min(points.length - 1, i)));
  };

  return (
    <View
      onLayout={(e) => setLargeur(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => lire(e.nativeEvent.locationX)}
      onResponderMove={(e) => lire(e.nativeEvent.locationX)}
      onResponderRelease={() => setTouche(null)}
      style={{ marginTop: 16 }}
    >
      <Text style={{ color: C.encreDouce, fontSize: 13, marginBottom: 4 }}>
        {touche === null ? "Point le plus bas · " : ""}
        {dateFr(choisi.date)} :{" "}
        <Text style={{ color: choisi.solde < 0 ? C.debit : C.encre, fontFamily: MONO }}>{euros(choisi.solde)}</Text>
      </Text>
      {largeur > 0 && (
        <Svg width={largeur} height={H}>
          {bas < 0 && haut > 0 && (
            <Line x1={MARGE} x2={largeur - MARGE} y1={y(0)} y2={y(0)} stroke={C.debit} strokeWidth={1} strokeOpacity={0.4} />
          )}
          {passe.includes("L") && <Path d={passe} stroke={C.encreDouce} strokeWidth={2} fill="none" />}
          <Path d={futur} stroke={C.accent} strokeWidth={2.2} strokeDasharray="6,5" fill="none" />
          <Line x1={x(indexChoisi)} x2={x(indexChoisi)} y1={MARGE} y2={H - MARGE} stroke={C.filet} strokeWidth={1} />
          <Circle cx={x(indexChoisi)} cy={y(choisi.solde)} r={5} fill={choisi.solde < 0 ? C.debit : C.accent} />
        </Svg>
      )}
    </View>
  );
}
