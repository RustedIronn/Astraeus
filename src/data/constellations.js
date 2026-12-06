// IAU constellation abbreviation -> [name, genitive]
export const CONSTELLATIONS = {
  And: ["Andromeda", "Andromedae"], Ant: ["Antlia", "Antliae"], Aps: ["Apus", "Apodis"],
  Aqr: ["Aquarius", "Aquarii"], Aql: ["Aquila", "Aquilae"], Ara: ["Ara", "Arae"],
  Ari: ["Aries", "Arietis"], Aur: ["Auriga", "Aurigae"], Boo: ["Boötes", "Boötis"],
  Cae: ["Caelum", "Caeli"], Cam: ["Camelopardalis", "Camelopardalis"], Cnc: ["Cancer", "Cancri"],
  CVn: ["Canes Venatici", "Canum Venaticorum"], CMa: ["Canis Major", "Canis Majoris"],
  CMi: ["Canis Minor", "Canis Minoris"], Cap: ["Capricornus", "Capricorni"], Car: ["Carina", "Carinae"],
  Cas: ["Cassiopeia", "Cassiopeiae"], Cen: ["Centaurus", "Centauri"], Cep: ["Cepheus", "Cephei"],
  Cet: ["Cetus", "Ceti"], Cha: ["Chamaeleon", "Chamaeleontis"], Cir: ["Circinus", "Circini"],
  Col: ["Columba", "Columbae"], Com: ["Coma Berenices", "Comae Berenices"],
  CrA: ["Corona Australis", "Coronae Australis"], CrB: ["Corona Borealis", "Coronae Borealis"],
  Crv: ["Corvus", "Corvi"], Crt: ["Crater", "Crateris"], Cru: ["Crux", "Crucis"],
  Cyg: ["Cygnus", "Cygni"], Del: ["Delphinus", "Delphini"], Dor: ["Dorado", "Doradus"],
  Dra: ["Draco", "Draconis"], Equ: ["Equuleus", "Equulei"], Eri: ["Eridanus", "Eridani"],
  For: ["Fornax", "Fornacis"], Gem: ["Gemini", "Geminorum"], Gru: ["Grus", "Gruis"],
  Her: ["Hercules", "Herculis"], Hor: ["Horologium", "Horologii"], Hya: ["Hydra", "Hydrae"],
  Hyi: ["Hydrus", "Hydri"], Ind: ["Indus", "Indi"], Lac: ["Lacerta", "Lacertae"],
  Leo: ["Leo", "Leonis"], LMi: ["Leo Minor", "Leonis Minoris"], Lep: ["Lepus", "Leporis"],
  Lib: ["Libra", "Librae"], Lup: ["Lupus", "Lupi"], Lyn: ["Lynx", "Lyncis"], Lyr: ["Lyra", "Lyrae"],
  Men: ["Mensa", "Mensae"], Mic: ["Microscopium", "Microscopii"], Mon: ["Monoceros", "Monocerotis"],
  Mus: ["Musca", "Muscae"], Nor: ["Norma", "Normae"], Oct: ["Octans", "Octantis"],
  Oph: ["Ophiuchus", "Ophiuchi"], Ori: ["Orion", "Orionis"], Pav: ["Pavo", "Pavonis"],
  Peg: ["Pegasus", "Pegasi"], Per: ["Perseus", "Persei"], Phe: ["Phoenix", "Phoenicis"],
  Pic: ["Pictor", "Pictoris"], Psc: ["Pisces", "Piscium"], PsA: ["Piscis Austrinus", "Piscis Austrini"],
  Pup: ["Puppis", "Puppis"], Pyx: ["Pyxis", "Pyxidis"], Ret: ["Reticulum", "Reticuli"],
  Sge: ["Sagitta", "Sagittae"], Sgr: ["Sagittarius", "Sagittarii"], Sco: ["Scorpius", "Scorpii"],
  Scl: ["Sculptor", "Sculptoris"], Sct: ["Scutum", "Scuti"], Ser: ["Serpens", "Serpentis"],
  Sex: ["Sextans", "Sextantis"], Tau: ["Taurus", "Tauri"], Tel: ["Telescopium", "Telescopii"],
  Tri: ["Triangulum", "Trianguli"], TrA: ["Triangulum Australe", "Trianguli Australis"],
  Tuc: ["Tucana", "Tucanae"], UMa: ["Ursa Major", "Ursae Majoris"], UMi: ["Ursa Minor", "Ursae Minoris"],
  Vel: ["Vela", "Velorum"], Vir: ["Virgo", "Virginis"], Vol: ["Volans", "Volantis"],
  Vul: ["Vulpecula", "Vulpeculae"],
};

const GREEK = {
  Alp: "α", Bet: "β", Gam: "γ", Del: "δ", Eps: "ε", Zet: "ζ", Eta: "η", The: "θ",
  Iot: "ι", Kap: "κ", Lam: "λ", Mu: "μ", Nu: "ν", Xi: "ξ", Omi: "ο", Pi: "π",
  Rho: "ρ", Sig: "σ", Tau: "τ", Ups: "υ", Phi: "φ", Chi: "χ", Psi: "ψ", Ome: "ω",
};
const SUP = { 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };

/** "Kap-1" -> "κ¹"; returns null for unknown abbreviations */
export function bayerToGreek(bayer) {
  const [base, n] = bayer.split("-");
  const g = GREEK[base];
  if (!g) return null;
  return g + (n ? SUP[n] ?? n : "");
}

export const constellationName = (abbr) => CONSTELLATIONS[abbr]?.[0] ?? abbr ?? "";
export const constellationGenitive = (abbr) => CONSTELLATIONS[abbr]?.[1] ?? abbr ?? "";
