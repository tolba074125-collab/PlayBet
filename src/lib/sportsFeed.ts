import type { BetSlipLeg, SportLeague, SportMatch } from '../types';

const OPENFOOTBALL_BASE =
  'https://raw.githubusercontent.com/openfootball/football.json/master/2026-27';

interface LeagueDef {
  file: string;
  name: SportLeague;
  nameAr: string;
  short: string;
  avgGoals: number;
  maxUpcoming: number;
}

const LEAGUES: LeagueDef[] = [
  { file: 'en.1.json', name: 'Premier League', nameAr: 'الدوري الإنجليزي الممتاز', short: 'EPL', avgGoals: 2.86, maxUpcoming: 18 },
  { file: 'es.1.json', name: 'La Liga', nameAr: 'الدوري الإسباني', short: 'LAL', avgGoals: 2.55, maxUpcoming: 14 },
  { file: 'it.1.json', name: 'Serie A', nameAr: 'الدوري الإيطالي', short: 'SER', avgGoals: 2.52, maxUpcoming: 14 },
  { file: 'de.1.json', name: 'Bundesliga', nameAr: 'الدوري الألماني', short: 'BUN', avgGoals: 3.12, maxUpcoming: 12 },
  { file: 'fr.1.json', name: 'Ligue 1', nameAr: 'الدوري الفرنسي', short: 'L1', avgGoals: 2.68, maxUpcoming: 12 },
];

interface RawOpenFootballMatch {
  round?: string;
  date?: string;
  time?: string;
  team1?: string;
  team2?: string;
  score?: {
    ht?: [number, number];
    ft?: [number, number];
  };
}

interface RawOpenFootballLeague {
  name?: string;
  matches?: RawOpenFootballMatch[];
}

export interface RealFixturesResult {
  matches: SportMatch[];
  source: 'live' | 'fallback';
  fetchedAt: string;
  leaguesLoaded: number;
}

const TEAM_RATINGS: Record<string, number> = {
  // Premier League
  'manchester city': 92,
  arsenal: 90,
  liverpool: 90,
  chelsea: 83,
  'aston villa': 81,
  'newcastle united': 82,
  'tottenham hotspur': 81,
  'manchester united': 80,
  brighton: 77,
  'brighton & hove albion': 77,
  'nottingham forest': 77,
  brentford: 75,
  fulham: 76,
  bournemouth: 76,
  'afc bournemouth': 76,
  'crystal palace': 75,
  'west ham united': 74,
  everton: 73,
  'wolverhampton wanderers': 72,
  leeds: 71,
  'leeds united': 71,
  sunderland: 70,
  'ipswich town': 70,
  'hull city': 68,
  'coventry city': 68,
  // La Liga
  'real madrid': 93,
  barcelona: 91,
  'atletico madrid': 85,
  'atlético madrid': 85,
  'athletic club': 80,
  villarreal: 79,
  'real sociedad': 79,
  'real betis': 78,
  sevilla: 75,
  valencia: 74,
  girona: 77,
  'celta vigo': 74,
  osasuna: 74,
  getafe: 73,
  levante: 70,
  mallorca: 73,
  // Serie A
  inter: 90,
  'internazionale milano': 90,
  'ac milan': 85,
  milan: 85,
  juventus: 85,
  napoli: 86,
  atalanta: 84,
  roma: 81,
  'as roma': 81,
  lazio: 80,
  fiorentina: 79,
  bologna: 78,
  torino: 74,
  udinese: 73,
  como: 72,
  lecce: 70,
  frosinone: 69,
  // Bundesliga
  'bayern münchen': 91,
  'bayern munich': 91,
  'bayer leverkusen': 87,
  'bayer 04 leverkusen': 87,
  'borussia dortmund': 84,
  'rb leipzig': 83,
  'vfb stuttgart': 81,
  'eintracht frankfurt': 80,
  'sc freiburg': 77,
  'vfl wolfsburg': 75,
  'fc augsburg': 73,
  'borussia mönchengladbach': 74,
  'werder bremen': 74,
  '1. fc köln': 72,
  'hamburger sv': 72,
  // Ligue 1
  'paris saint-germain': 91,
  'as monaco': 81,
  'olympique de marseille': 82,
  marseille: 82,
  'olympique lyonnais': 80,
  lyon: 80,
  lille: 80,
  'losc lille': 80,
  nice: 77,
  lens: 77,
  'stade rennais': 76,
  'stade brestois': 75,
  strasbourg: 73,
  'le mans': 67,
  troyes: 68,
};

const TEAM_COLORS: Record<string, string> = {
  arsenal: '#EF0107',
  liverpool: '#C8102E',
  'manchester city': '#6CABDD',
  'manchester united': '#DA291C',
  chelsea: '#034694',
  tottenham: '#132257',
  'aston villa': '#670E36',
  'newcastle united': '#334155',
  brighton: '#0057B8',
  fulham: '#475569',
  brentford: '#E30613',
  everton: '#003399',
  bournemouth: '#DA291C',
  'crystal palace': '#1B458F',
  'nottingham forest': '#DD0000',
  'west ham': '#7A263A',
  wolves: '#FDB913',
  leeds: '#3B82F6',
  sunderland: '#EB172B',
  'ipswich town': '#0044A9',
  'hull city': '#F59E0B',
  'coventry city': '#38BDF8',
  'real madrid': '#E2E8F0',
  barcelona: '#A50044',
  atletico: '#CB3524',
  'real sociedad': '#0067B1',
  valencia: '#F97316',
  sevilla: '#D9222A',
  villarreal: '#FACC15',
  betis: '#16A34A',
  bilbao: '#EE2523',
  getafe: '#2563EB',
  osasuna: '#B91C1C',
  levante: '#1D4ED8',
  inter: '#010E80',
  milan: '#FB090B',
  juventus: '#475569',
  napoli: '#0082C8',
  roma: '#8E1F2F',
  lazio: '#87D8F7',
  atalanta: '#1D4ED8',
  fiorentina: '#6B21A8',
  bologna: '#1E3A8A',
  udinese: '#64748B',
  como: '#0284C7',
  lecce: '#EAB308',
  frosinone: '#F59E0B',
  bayern: '#DC052D',
  leverkusen: '#E32221',
  dortmund: '#FDE100',
  leipzig: '#DD0741',
  stuttgart: '#E32219',
  frankfurt: '#E1000F',
  freiburg: '#334155',
  augsburg: '#BA3733',
  köln: '#DC2626',
  hamburger: '#005CA9',
  paris: '#004170',
  marseille: '#2FAEE0',
  lyon: '#DA001A',
  monaco: '#E30613',
  lille: '#E01E13',
  rennes: '#DC2626',
  brestois: '#E11D48',
  nice: '#1E293B',
  lens: '#EAB308',
  strasbourg: '#0284C7',
};

const FALLBACK_COLORS = [
  '#10B981',
  '#3B82F6',
  '#6366F1',
  '#0EA5E9',
  '#F59E0B',
  '#EC4899',
  '#14B8A6',
  '#F97316',
];

export function cleanTeamName(raw: string): string {
  return raw
    .replace(/\b(AFC|FC|CF|UD|SD|CD|CA|RC|RCD|BC|US|AC|AS|SS|SSC|OGC|LOSC|ES|SC|SV|TSG|VfL|VfB|RB|FSV)\b/gi, '')
    .replace(/\b(18\d{2}|19\d{2}|20\d{2})\b/g, '')
    .replace(/\s+/g, ' ')
    .replace(/de Fútbol/gi, '')
    .replace(/Calcio/gi, '')
    .replace(/& Hove Albion/gi, '')
    .replace(/Hotspur/gi, '')
    .replace(/Wanderers/gi, '')
    .replace(/de Marseille/gi, '')
    .replace(/Lyonnais/gi, '')
    .replace(/Saint-Germain/gi, 'SG')
    .replace(/\s+04$/g, '')
    .trim();
}

export function normalizeLookupKey(raw: string): string {
  return cleanTeamName(raw)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function getTeamRating(rawName: string): number {
  const lower = rawName.toLowerCase().trim();
  if (TEAM_RATINGS[lower]) return TEAM_RATINGS[lower];
  const cleaned = cleanTeamName(rawName).toLowerCase();
  if (TEAM_RATINGS[cleaned]) return TEAM_RATINGS[cleaned];
  for (const [k, v] of Object.entries(TEAM_RATINGS)) {
    if (lower.includes(k) || cleaned.includes(k)) return v;
  }
  // Deterministic mid-table rating between 69 and 76
  return 69 + (hashString(cleaned || lower) % 8);
}

export function getTeamColor(rawName: string): string {
  const lower = rawName.toLowerCase();
  for (const [k, c] of Object.entries(TEAM_COLORS)) {
    if (lower.includes(k)) return c;
  }
  return FALLBACK_COLORS[hashString(lower) % FALLBACK_COLORS.length];
}

export function getTeamShort(cleanName: string): string {
  const words = cleanName.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    const a = words[0].replace(/[^A-Za-z]/g, '');
    const b = words[1].replace(/[^A-Za-z]/g, '');
    if (a && b) return `${a.slice(0, 2)}${b.slice(0, 1)}`.toUpperCase();
  }
  return cleanName.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'FC';
}

function factorial(n: number): number {
  let res = 1;
  for (let i = 2; i <= n; i++) res *= i;
  return res;
}

function poissonProb(lambda: number, k: number): number {
  return (Math.pow(lambda, k) * Math.exp(-lambda)) / factorial(k);
}

function toOdds(prob: number, margin = 1.06, min = 1.08, max = 14.5): number {
  const clamped = Math.max(0.03, Math.min(0.95, prob * margin));
  const raw = 1 / clamped;
  return Math.round(Math.max(min, Math.min(max, raw)) * 100) / 100;
}

function computePoissonOdds(homeRaw: string, awayRaw: string, leagueAvgGoals: number) {
  const homeRating = getTeamRating(homeRaw);
  const awayRating = getTeamRating(awayRaw);
  const diff = (homeRating - awayRating) / 16; // ~[-1.5, +1.5]
  const baseHalf = leagueAvgGoals / 2;

  const homeExp = Math.max(0.55, Math.min(3.1, baseHalf * (1.14 + diff * 0.42)));
  const awayExp = Math.max(0.45, Math.min(2.6, baseHalf * (0.91 - diff * 0.36)));

  let pHome = 0;
  let pDraw = 0;
  let pAway = 0;
  let pUnder15 = 0;
  let pUnder25 = 0;
  let pUnder35 = 0;
  let pBttsYes = 0;

  for (let h = 0; h <= 7; h++) {
    const ph = poissonProb(homeExp, h);
    for (let a = 0; a <= 7; a++) {
      const p = ph * poissonProb(awayExp, a);
      if (h > a) pHome += p;
      else if (h === a) pDraw += p;
      else pAway += p;
      const total = h + a;
      if (total <= 1) pUnder15 += p;
      if (total <= 2) pUnder25 += p;
      if (total <= 3) pUnder35 += p;
      if (h >= 1 && a >= 1) pBttsYes += p;
    }
  }

  const totalP = pHome + pDraw + pAway || 1;
  pHome /= totalP;
  pDraw /= totalP;
  pAway /= totalP;

  const pOver15 = Math.max(0.05, 1 - pUnder15);
  const pOver25 = Math.max(0.05, 1 - pUnder25);
  const pOver35 = Math.max(0.05, 1 - pUnder35);
  const pBttsNo = Math.max(0.05, 1 - pBttsYes);

  return {
    home: toOdds(pHome, 1.06, 1.12, 13.5),
    draw: toOdds(pDraw, 1.06, 2.75, 8.5),
    away: toOdds(pAway, 1.06, 1.18, 15.0),
    over25: toOdds(pOver25, 1.05, 1.25, 3.8),
    under25: toOdds(pUnder25, 1.05, 1.25, 4.1),
    bttsYes: toOdds(pBttsYes, 1.05, 1.28, 3.4),
    bttsNo: toOdds(pBttsNo, 1.05, 1.32, 3.6),
    over15: toOdds(pOver15, 1.04, 1.08, 2.1),
    under15: toOdds(pUnder15, 1.05, 2.15, 8.0),
    over35: toOdds(pOver35, 1.05, 1.72, 5.8),
    under35: toOdds(pUnder35, 1.04, 1.12, 2.45),
    doubleChance: {
      homeDraw: toOdds(pHome + pDraw, 1.05, 1.06, 4.6),
      homeAway: toOdds(pHome + pAway, 1.05, 1.1, 1.55),
      drawAway: toOdds(pDraw + pAway, 1.05, 1.08, 5.2),
    },
  };
}

function buildMatchId(leagueShort: string, date: string, team1: string, team2: string): string {
  const h = normalizeLookupKey(team1).slice(0, 6);
  const a = normalizeLookupKey(team2).slice(0, 6);
  return `of-${leagueShort.toLowerCase()}-${date}-${h}-${a}`;
}

function formatRound(round?: string): string | undefined {
  if (!round) return undefined;
  const numMatch = /\d+/.exec(round);
  if (numMatch) return `MD ${numMatch[0]}`;
  return round.slice(0, 14);
}

export function formatKickoffShort(kickoffIso?: string, hasExactTime?: boolean): string {
  if (!kickoffIso) return 'TBD';
  const dt = new Date(kickoffIso);
  if (Number.isNaN(dt.getTime())) return 'TBD';
  const datePart = dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  if (!hasExactTime) return `${datePart} · TBD`;
  const timePart = dt.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  return `${datePart} · ${timePart}`;
}

export function formatDateHeading(dateKey: string, lang: 'en' | 'ar'): string {
  const dt = new Date(`${dateKey}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return dateKey;
  const now = new Date();
  const todayKey = now.toISOString().slice(0, 10);
  const tomorrow = new Date(now.getTime() + 86_400_000).toISOString().slice(0, 10);

  const locale = lang === 'ar' ? 'ar-EG' : 'en-GB';
  const formatted = dt.toLocaleDateString(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  if (dateKey === todayKey) return lang === 'ar' ? `اليوم · ${formatted}` : `Today · ${formatted}`;
  if (dateKey === tomorrow) return lang === 'ar' ? `غداً · ${formatted}` : `Tomorrow · ${formatted}`;
  return formatted;
}

export function formatCountdownShort(
  kickoffIso?: string,
  hasExactTime?: boolean,
  nowMs: number = Date.now(),
  lang: 'en' | 'ar' = 'en'
): { text: string; urgent: boolean } {
  if (!kickoffIso) return { text: lang === 'ar' ? 'قريباً' : 'Upcoming', urgent: false };
  const targetMs = new Date(kickoffIso).getTime();
  if (Number.isNaN(targetMs)) return { text: lang === 'ar' ? 'قريباً' : 'Upcoming', urgent: false };
  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) {
    return { text: lang === 'ar' ? 'يبدأ الآن' : 'Kickoff', urgent: true };
  }
  if (!hasExactTime) {
    const days = Math.max(1, Math.ceil(diffMs / 86_400_000));
    return {
      text: lang === 'ar' ? `بعد ${days} يوم` : `In ${days}d`,
      urgent: days <= 1,
    };
  }
  const totalSec = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  if (days >= 1) {
    return {
      text: lang === 'ar' ? `بعد ${days}ي ${hrs}س` : `In ${days}d ${hrs}h`,
      urgent: false,
    };
  }
  if (hrs >= 1) {
    return {
      text:
        lang === 'ar'
          ? `بعد ${hrs}س ${String(mins).padStart(2, '0')}د`
          : `In ${hrs}h ${String(mins).padStart(2, '0')}m`,
      urgent: hrs < 6,
    };
  }
  return {
    text:
      lang === 'ar'
        ? `بعد ${mins}د ${String(secs).padStart(2, '0')}ث`
        : `In ${mins}m ${String(secs).padStart(2, '0')}s`,
    urgent: true,
  };
}

export function isMatchPreMatchOpen(match: Pick<SportMatch, 'kickoffIso' | 'hasExactTime'>): boolean {
  if (!match.kickoffIso) return true;
  const dt = new Date(match.kickoffIso);
  if (Number.isNaN(dt.getTime())) return true;
  // For TBD time fixtures, keep pre-match open until end of that UTC match date
  const cutoff = match.hasExactTime ? dt.getTime() : dt.getTime() + 23 * 3600_000;
  return cutoff > Date.now();
}

export function getFallbackRealMatches(): SportMatch[] {
  // Verified real 2026-27 Premier League Matchday 17-18 fixtures from OpenFootball
  const raw: Array<{ date: string; time: string; round: string; home: string; away: string }> = [
    { date: '2026-12-26', time: '12:30', round: 'Matchday 17', home: 'Aston Villa FC', away: 'Leeds United FC' },
    { date: '2026-12-26', time: '15:00', round: 'Matchday 17', home: 'Everton FC', away: 'Sunderland AFC' },
    { date: '2026-12-26', time: '15:00', round: 'Matchday 17', home: 'Fulham FC', away: 'Brighton & Hove Albion FC' },
    { date: '2026-12-26', time: '15:00', round: 'Matchday 17', home: 'Tottenham Hotspur FC', away: 'AFC Bournemouth' },
    { date: '2026-12-26', time: '15:00', round: 'Matchday 17', home: 'Ipswich Town FC', away: 'Brentford FC' },
    { date: '2026-12-26', time: '17:30', round: 'Matchday 17', home: 'Hull City AFC', away: 'Liverpool FC' },
    { date: '2026-12-26', time: '20:00', round: 'Matchday 17', home: 'Newcastle United FC', away: 'Manchester City FC' },
    { date: '2026-12-27', time: '14:00', round: 'Matchday 17', home: 'Coventry City FC', away: 'Chelsea FC' },
    { date: '2026-12-27', time: '16:30', round: 'Matchday 17', home: 'Manchester United FC', away: 'Nottingham Forest FC' },
    { date: '2026-12-27', time: '19:00', round: 'Matchday 17', home: 'Crystal Palace FC', away: 'Arsenal FC' },
  ];

  const nowMs = Date.now();
  const pl = LEAGUES[0];
  const mapped = raw.map((item) => {
    const homeTeam = cleanTeamName(item.home);
    const awayTeam = cleanTeamName(item.away);
    const kickoffIso = `${item.date}T${item.time}:00Z`;
    return {
      id: buildMatchId(pl.short, item.date, item.home, item.away),
      league: pl.name,
      leagueAr: pl.nameAr,
      leagueFile: pl.file,
      round: formatRound(item.round),
      homeTeam,
      awayTeam,
      homeShort: getTeamShort(homeTeam),
      awayShort: getTeamShort(awayTeam),
      homeColor: getTeamColor(item.home),
      awayColor: getTeamColor(item.away),
      isLive: false,
      homeScore: 0,
      awayScore: 0,
      kickoff: formatKickoffShort(kickoffIso, true),
      kickoffIso,
      dateKey: item.date,
      hasExactTime: true,
      feedSource: 'fallback' as const,
      odds: computePoissonOdds(item.home, item.away, pl.avgGoals),
    };
  });

  const upcomingOnly = mapped.filter((m) => new Date(m.kickoffIso).getTime() > nowMs);
  return upcomingOnly.length > 0 ? upcomingOnly : mapped;
}

const cachedLeagueJson = new Map<string, { at: number; data: RawOpenFootballLeague }>();
const CACHE_TTL_MS = 1000 * 60 * 5; // 5 minutes in-memory

async function fetchLeagueJson(file: string, forceRefresh = false): Promise<RawOpenFootballLeague> {
  const cached = cachedLeagueJson.get(file);
  if (!forceRefresh && cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return cached.data;
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 9000);
  try {
    const url = `${OPENFOOTBALL_BASE}/${file}`;
    const res = await fetch(url, { signal: controller.signal, cache: forceRefresh ? 'no-cache' : 'default' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as RawOpenFootballLeague;
    cachedLeagueJson.set(file, { at: Date.now(), data });
    return data;
  } finally {
    window.clearTimeout(timeout);
  }
}

export async function fetchRealPreMatchFixtures(forceRefresh = false): Promise<RealFixturesResult> {
  const nowMs = Date.now();
  const results = await Promise.allSettled(
    LEAGUES.map(async (def) => {
      const json = await fetchLeagueJson(def.file, forceRefresh);
      const rawMatches = Array.isArray(json.matches) ? json.matches : [];
      const upcoming: SportMatch[] = [];

      for (const m of rawMatches) {
        if (!m.date || !m.team1 || !m.team2) continue;
        // Skip finished matches that already have a full-time score
        if (m.score?.ft && m.score.ft.length === 2) continue;

        const hasExactTime = typeof m.time === 'string' && /^\d{2}:\d{2}/.test(m.time);
        const kickoffIso = hasExactTime
          ? `${m.date}T${m.time!.slice(0, 5)}:00Z`
          : `${m.date}T12:00:00Z`;
        const kickoffMs = new Date(kickoffIso).getTime();
        if (Number.isNaN(kickoffMs)) continue;

        // Pre-match strictly: exclude started matches
        const cutoffMs = hasExactTime
          ? kickoffMs
          : new Date(`${m.date}T23:59:59Z`).getTime();
        if (cutoffMs <= nowMs) continue;

        const homeTeam = cleanTeamName(m.team1);
        const awayTeam = cleanTeamName(m.team2);

        upcoming.push({
          id: buildMatchId(def.short, m.date, m.team1, m.team2),
          league: def.name,
          leagueAr: def.nameAr,
          leagueFile: def.file,
          round: formatRound(m.round),
          homeTeam,
          awayTeam,
          homeShort: getTeamShort(homeTeam),
          awayShort: getTeamShort(awayTeam),
          homeColor: getTeamColor(m.team1),
          awayColor: getTeamColor(m.team2),
          isLive: false,
          homeScore: 0,
          awayScore: 0,
          kickoff: formatKickoffShort(kickoffIso, hasExactTime),
          kickoffIso,
          dateKey: m.date,
          hasExactTime,
          feedSource: 'live',
          odds: computePoissonOdds(m.team1, m.team2, def.avgGoals),
        });
      }

      upcoming.sort((a, b) => {
        const ta = new Date(a.kickoffIso || 0).getTime();
        const tb = new Date(b.kickoffIso || 0).getTime();
        if (ta !== tb) return ta - tb;
        return Number(Boolean(b.hasExactTime)) - Number(Boolean(a.hasExactTime));
      });
      return upcoming.slice(0, def.maxUpcoming);
    })
  );

  const combined: SportMatch[] = [];
  let leaguesLoaded = 0;
  for (const res of results) {
    if (res.status === 'fulfilled' && res.value.length > 0) {
      leaguesLoaded += 1;
      combined.push(...res.value);
    }
  }

  if (combined.length === 0) {
    return {
      matches: getFallbackRealMatches(),
      source: 'fallback',
      fetchedAt: new Date().toISOString(),
      leaguesLoaded: 0,
    };
  }

  combined.sort((a, b) => {
    const ta = new Date(a.kickoffIso || 0).getTime();
    const tb = new Date(b.kickoffIso || 0).getTime();
    if (ta !== tb) return ta - tb;
    if (a.hasExactTime !== b.hasExactTime) return a.hasExactTime ? -1 : 1;
    return (a.dateKey || '').localeCompare(b.dateKey || '');
  });

  return {
    matches: combined,
    source: 'live',
    fetchedAt: new Date().toISOString(),
    leaguesLoaded,
  };
}

export function evaluateLegAgainstScore(
  market: BetSlipLeg['market'],
  selection: string,
  ftHome: number,
  ftAway: number
): boolean {
  const total = ftHome + ftAway;
  if (market === '1X2') {
    if (selection === 'Home') return ftHome > ftAway;
    if (selection === 'Draw') return ftHome === ftAway;
    if (selection === 'Away') return ftHome < ftAway;
  } else if (market === 'O/U 2.5') {
    if (selection === 'Over 2.5') return total > 2;
    if (selection === 'Under 2.5') return total <= 2;
  } else if (market === 'O/U 1.5') {
    if (selection === 'Over 1.5') return total > 1;
    if (selection === 'Under 1.5') return total <= 1;
  } else if (market === 'O/U 3.5') {
    if (selection === 'Over 3.5') return total > 3;
    if (selection === 'Under 3.5') return total <= 3;
  } else if (market === 'BTTS') {
    if (selection === 'Yes') return ftHome > 0 && ftAway > 0;
    if (selection === 'No') return ftHome === 0 || ftAway === 0;
  } else if (market === 'DC') {
    if (selection === '1X') return ftHome >= ftAway;
    if (selection === '12') return ftHome !== ftAway;
    if (selection === 'X2') return ftAway >= ftHome;
  }
  return false;
}

export interface RealSlipCheckOutcome {
  allFinished: boolean;
  allWon: boolean;
  updatedLegs: BetSlipLeg[];
  pendingMatchLabel?: string;
  pendingKickoff?: string;
}

export async function checkRealSlipResults(legs: BetSlipLeg[]): Promise<RealSlipCheckOutcome> {
  const neededFiles = new Set<string>();
  for (const leg of legs) {
    if (leg.leagueFile) {
      neededFiles.add(leg.leagueFile);
    } else {
      const def = LEAGUES.find((l) => l.name === leg.league);
      if (def) neededFiles.add(def.file);
    }
  }

  if (neededFiles.size === 0) {
    // Legacy cloud ticket without stored fixture metadata
    return {
      allFinished: false,
      allWon: false,
      updatedLegs: legs,
      pendingMatchLabel: legs[0]?.matchLabel || 'Match',
      pendingKickoff: legs[0]?.kickoff,
    };
  }

  const leagueDataMap = new Map<string, RawOpenFootballMatch[]>();
  await Promise.all(
    Array.from(neededFiles).map(async (file) => {
      try {
        const json = await fetchLeagueJson(file, true);
        leagueDataMap.set(file, Array.isArray(json.matches) ? json.matches : []);
      } catch {
        leagueDataMap.set(file, []);
      }
    })
  );

  let allFinished = true;
  let allWon = true;
  let pendingMatchLabel: string | undefined;
  let pendingKickoff: string | undefined;

  const updatedLegs: BetSlipLeg[] = legs.map((leg) => {
    const def = LEAGUES.find((l) => l.file === leg.leagueFile || l.name === leg.league);
    const list = def ? leagueDataMap.get(def.file) || [] : [];
    const [rawHome = '', rawAway = ''] = leg.matchLabel.split(' vs ');
    const legHomeKey = normalizeLookupKey(rawHome);
    const legAwayKey = normalizeLookupKey(rawAway);
    const legDate = leg.kickoffIso ? leg.kickoffIso.slice(0, 10) : '';

    const found = list.find((m) => {
      if (!m.team1 || !m.team2 || !m.date) return false;
      if (def && buildMatchId(def.short, m.date, m.team1, m.team2) === leg.matchId) return true;
      const mh = normalizeLookupKey(m.team1);
      const ma = normalizeLookupKey(m.team2);
      return mh === legHomeKey && ma === legAwayKey && (!legDate || m.date === legDate);
    });

    if (!found || !found.score?.ft || found.score.ft.length < 2) {
      allFinished = false;
      allWon = false;
      if (!pendingMatchLabel) {
        pendingMatchLabel = leg.matchLabel;
        pendingKickoff = leg.kickoff;
      }
      return { ...leg, legResult: 'pending' as const };
    }

    const [ftH, ftA] = found.score.ft;
    const won = evaluateLegAgainstScore(leg.market, leg.selection, ftH, ftA);
    if (!won) allWon = false;
    return {
      ...leg,
      realScore: `${ftH} - ${ftA}`,
      legResult: won ? ('won' as const) : ('lost' as const),
    };
  });

  return { allFinished, allWon, updatedLegs, pendingMatchLabel, pendingKickoff };
}

export function leagueFileForName(name: string): string | undefined {
  return LEAGUES.find((l) => l.name === name)?.file;
}
