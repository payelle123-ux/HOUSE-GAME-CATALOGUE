import { TournamentScheduleDay } from "../types";

export interface DisciplineSchedulePreset {
  key: "tekken" | "fc27" | "sf6" | "naruto_ds";
  label: string;
  daySlot: string;
  badge: string;
  accent: string;
  summaryDate: string;
  defaultTime: string;
  rounds: TournamentScheduleDay[];
}

export const TEKKEN_8_SCHEDULE: TournamentScheduleDay[] = [
  { round: "2° Journée", date: "05 Décembre 2026", timeOrPlace: "10 H", isoDate: "2026-12-05" },
  { round: "3° Journée", date: "09 Janvier 2027", timeOrPlace: "10 H", isoDate: "2027-01-09" },
  { round: "4° Journée", date: "06 Février 2027", timeOrPlace: "AIGAME EXPO", isoDate: "2027-02-06" },
  { round: "5° Journée", date: "06 Mars 2027", timeOrPlace: "10 H", isoDate: "2027-03-06" },
  { round: "6° Journée", date: "03 AVRIL 2027", timeOrPlace: "10 h", isoDate: "2027-04-03" },
  { round: "7° Journée", date: "01 MAI 2027", timeOrPlace: "10 H", isoDate: "2027-05-01" },
];

export const FC_27_SCHEDULE: TournamentScheduleDay[] = [
  { round: "2° Journée", date: "12 Décembre 2026", timeOrPlace: "10 H", isoDate: "2026-12-12" },
  { round: "3° Journée", date: "16 Janvier 2027", timeOrPlace: "10 H", isoDate: "2027-01-16" },
  { round: "4° Journée", date: "06 Février 2027", timeOrPlace: "AIGAME EXPO", isoDate: "2027-02-06" },
  { round: "5° Journée", date: "13 Mars 2027", timeOrPlace: "10 H", isoDate: "2027-03-13" },
  { round: "6° Journée", date: "10 AVRIL 2027", timeOrPlace: "10 h", isoDate: "2027-04-10" },
  { round: "7° Journée", date: "08 MAI 2027", timeOrPlace: "10 H", isoDate: "2027-05-08" },
];

export const STREET_FIGHTER_6_SCHEDULE: TournamentScheduleDay[] = [
  { round: "2° Journée", date: "19 Décembre 2026", timeOrPlace: "10 H", isoDate: "2026-12-19" },
  { round: "3° Journée", date: "23 Janvier 2027", timeOrPlace: "10 H", isoDate: "2027-01-23" },
  { round: "4° Journée", date: "07 Février 2027", timeOrPlace: "AIGAME EXPO", isoDate: "2027-02-07" },
  { round: "5° Journée", date: "20 Mars 2027", timeOrPlace: "10 H", isoDate: "2027-03-20" },
  { round: "6° Journée", date: "17 AVRIL 2027", timeOrPlace: "10 h", isoDate: "2027-04-17" },
  { round: "7° Journée", date: "15 MAI 2027", timeOrPlace: "10 H", isoDate: "2027-05-15" },
];

export const NARUTO_DEMON_SLAYER_SCHEDULE: TournamentScheduleDay[] = [
  { round: "2° Journée", date: "26 Décembre 2026", timeOrPlace: "10 H", isoDate: "2026-12-26" },
  { round: "3° Journée", date: "30 Janvier 2027", timeOrPlace: "10 H", isoDate: "2027-01-30" },
  { round: "4° Journée", date: "07 Février 2027", timeOrPlace: "AIGAME EXPO", isoDate: "2027-02-07" },
  { round: "5° Journée", date: "27 Mars 2027", timeOrPlace: "10 H", isoDate: "2027-03-27" },
  { round: "6° Journée", date: "24 AVRIL 2027", timeOrPlace: "10 h", isoDate: "2027-04-24" },
  { round: "7° Journée", date: "22 MAI 2027", timeOrPlace: "10 H", isoDate: "2027-05-22" },
];

export const OFFICIAL_DISCIPLINE_SCHEDULES: DisciplineSchedulePreset[] = [
  {
    key: "tekken",
    label: "TEKKEN 8",
    daySlot: "Premier samedi",
    badge: "COMBAT 3D",
    accent: "border-rose-500/35 bg-rose-500/10 text-rose-300",
    summaryDate: "05 Déc 2026 – 01 Mai 2027",
    defaultTime: "10 H",
    rounds: TEKKEN_8_SCHEDULE,
  },
  {
    key: "fc27",
    label: "EA SPORTS FC 27",
    daySlot: "Deuxième samedi",
    badge: "FOOTBALL",
    accent: "border-emerald-500/35 bg-emerald-500/10 text-[#00FF88]",
    summaryDate: "12 Déc 2026 – 08 Mai 2027",
    defaultTime: "10 H",
    rounds: FC_27_SCHEDULE,
  },
  {
    key: "sf6",
    label: "STREET FIGHTER 6",
    daySlot: "Troisième samedi",
    badge: "VERSUS FIGHTING",
    accent: "border-[#3E9BFF]/35 bg-[#3E9BFF]/10 text-[#3E9BFF]",
    summaryDate: "19 Déc 2026 – 15 Mai 2027",
    defaultTime: "10 H",
    rounds: STREET_FIGHTER_6_SCHEDULE,
  },
  {
    key: "naruto_ds",
    label: "NARUTO STORM & DEMON SLAYER",
    daySlot: "Quatrième samedi",
    badge: "ANIME ARENA",
    accent: "border-amber-500/35 bg-amber-500/10 text-amber-300",
    summaryDate: "26 Déc 2026 – 22 Mai 2027",
    defaultTime: "10 H",
    rounds: NARUTO_DEMON_SLAYER_SCHEDULE,
  },
];

export function matchDisciplineSchedulePreset(
  game?: string,
  title?: string
): DisciplineSchedulePreset | undefined {
  const haystack = `${game || ""} ${title || ""}`.toLowerCase();
  if (!haystack.trim()) return undefined;
  if (haystack.includes("tekken")) return OFFICIAL_DISCIPLINE_SCHEDULES[0];
  if (haystack.includes("fc 27") || haystack.includes("fc27") || haystack.includes("ea sports fc")) {
    return OFFICIAL_DISCIPLINE_SCHEDULES[1];
  }
  if (haystack.includes("street fighter")) return OFFICIAL_DISCIPLINE_SCHEDULES[2];
  if (
    haystack.includes("naruto") ||
    haystack.includes("storm") ||
    haystack.includes("demon slayer") ||
    haystack.includes("hinokami")
  ) {
    return OFFICIAL_DISCIPLINE_SCHEDULES[3];
  }
  return undefined;
}

export function formatScheduleLine(day: TournamentScheduleDay): string {
  const round = (day.round || "").trim();
  const date = (day.date || "").trim();
  const timeOrPlace = (day.timeOrPlace || "").trim();
  if (!timeOrPlace) return `${round} le ${date}`.trim();
  return `${round} le ${date} à ${timeOrPlace}`.trim();
}

export function parseScheduleText(text: string): TournamentScheduleDay[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      // Expected format: "2° Journée le 05 Décembre 2026 à 10 H" (also supports ":" or "|")
      const fullMatch = line.match(/^(.+?)\s+le\s+(.+?)\s+[àa]\s+(.+)$/i);
      if (fullMatch) {
        return {
          round: fullMatch[1].trim(),
          date: fullMatch[2].trim(),
          timeOrPlace: fullMatch[3].trim(),
        };
      }
      const colonMatch = line.match(/^(.+?)\s*:\s*(.+)$/);
      if (colonMatch) {
        const rhs = colonMatch[2].trim();
        const rhsAt = rhs.match(/^(.+?)\s+[àa]\s+(.+)$/i);
        if (rhsAt) {
          return {
            round: colonMatch[1].trim(),
            date: rhsAt[1].trim(),
            timeOrPlace: rhsAt[2].trim(),
          };
        }
        return {
          round: colonMatch[1].trim(),
          date: rhs,
          timeOrPlace: "",
        };
      }
      return {
        round: "",
        date: line,
        timeOrPlace: "",
      };
    });
}

export function getNextRoundIsoIndex(rounds: TournamentScheduleDay[]): number {
  if (!rounds || rounds.length === 0) return -1;
  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;
  const idx = rounds.findIndex((r) => r.isoDate && r.isoDate >= todayIso);
  return idx !== -1 ? idx : -1;
}
