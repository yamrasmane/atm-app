/** Libellés français des classes de l'ontologie (médecine traditionnelle africaine). */
const CLASS_LABELS: Record<string, string> = {
  AdverseEffect: 'Effets indésirables',
  Appellation: 'Appellations locales',
  ChemicalConstituent: 'Constituants chimiques',
  ClinicData: 'Données cliniques',
  Contraindication: 'Contre-indications',
  Decoction: 'Décoctions',
  Dosage: 'Posologies',
  Family: 'Familles botaniques',
  Formulas: 'Formules (recettes)',
  IdentityPurityTest: "Tests d'identité / pureté",
  Ingredient: 'Ingrédients',
  Plant: 'Plantes',
  SecurityData: 'Données de sécurité',
  Species: 'Espèces',
  Specimen: 'Spécimens',
  Symptom: 'Symptômes',
  TeaInfusion: 'Infusions',
  TherapeuticAction: 'Actions thérapeutiques',
  TherapeuticIndication: 'Indications thérapeutiques',
  Tincture: 'Teintures',
  UsedPart: 'Parties utilisées',
};

const CLASS_ICONS: Record<string, string> = {
  Plant: '🌿', Species: '🧬', Family: '🌳', Formulas: '⚗️', Ingredient: '🧂',
  TherapeuticIndication: '🩺', TherapeuticAction: '💊', Symptom: '🤒', Contraindication: '⛔',
  AdverseEffect: '⚠️', Appellation: '🗣️', ChemicalConstituent: '🧪', UsedPart: '🍃',
  Dosage: '📏', Decoction: '🫖', TeaInfusion: '🍵', Tincture: '🧴', ClinicData: '📋',
  SecurityData: '🛡️', Specimen: '🏷️', IdentityPurityTest: '🔬',
};

export function classLabel(name: string): string {
  return CLASS_LABELS[name] ?? humanize(name);
}

export function classIcon(name: string): string {
  return CLASS_ICONS[name] ?? '•';
}

/** "plantBotanicalName" -> "Plant botanical name" */
export function humanize(name: string): string {
  const s = name.replace(/_/g, ' ').replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}
