export type CrestPattern = 'solid' | 'stripes' | 'halves' | 'sash' | 'hoops' | 'quarters';
export type CrestShape = 'shield' | 'circle' | 'classic';

export interface ClubVisual {
  primary: string;
  secondary: string;
  trim: string;
  text: string;
  pattern: CrestPattern;
  shape: CrestShape;
  stars?: number;
  searchQuery: string;
}

const TEAM_ALIASES: Record<string, string> = {
  // Premier League
  arsenal: 'Arsenal',
  'aston villa': 'Aston Villa',
  bournemouth: 'AFC Bournemouth',
  'afc bournemouth': 'AFC Bournemouth',
  brentford: 'Brentford',
  brighton: 'Brighton',
  'brighton hove albion': 'Brighton',
  burnley: 'Burnley',
  chelsea: 'Chelsea',
  'crystal palace': 'Crystal Palace',
  everton: 'Everton',
  fulham: 'Fulham',
  ipswich: 'Ipswich Town',
  'ipswich town': 'Ipswich Town',
  leeds: 'Leeds United',
  'leeds united': 'Leeds United',
  leicester: 'Leicester City',
  'leicester city': 'Leicester City',
  liverpool: 'Liverpool',
  'man city': 'Manchester City',
  'manchester city': 'Manchester City',
  'man utd': 'Manchester United',
  'man united': 'Manchester United',
  'manchester united': 'Manchester United',
  newcastle: 'Newcastle United',
  'newcastle united': 'Newcastle United',
  'nott m forest': 'Nottingham Forest',
  'nottm forest': 'Nottingham Forest',
  'nottingham forest': 'Nottingham Forest',
  southampton: 'Southampton',
  sunderland: 'Sunderland',
  tottenham: 'Tottenham Hotspur',
  'tottenham hotspur': 'Tottenham Hotspur',
  spurs: 'Tottenham Hotspur',
  'west ham': 'West Ham United',
  'west ham united': 'West Ham United',
  wolves: 'Wolverhampton Wanderers',
  'wolverhampton wanderers': 'Wolverhampton Wanderers',

  // La Liga
  alaves: 'Deportivo Alaves',
  'deportivo alaves': 'Deportivo Alaves',
  athletic: 'Athletic Bilbao',
  'athletic club': 'Athletic Bilbao',
  'athletic bilbao': 'Athletic Bilbao',
  atletico: 'Atletico Madrid',
  'atletico madrid': 'Atletico Madrid',
  barcelona: 'Barcelona',
  'fc barcelona': 'Barcelona',
  betis: 'Real Betis',
  'real betis': 'Real Betis',
  celta: 'Celta Vigo',
  'celta vigo': 'Celta Vigo',
  elche: 'Elche',
  espanyol: 'Espanyol',
  getafe: 'Getafe',
  girona: 'Girona',
  'las palmas': 'Las Palmas',
  leganes: 'Leganes',
  levante: 'Levante',
  mallorca: 'Mallorca',
  osasuna: 'Osasuna',
  oviedo: 'Real Oviedo',
  'real oviedo': 'Real Oviedo',
  'rayo vallecano': 'Rayo Vallecano',
  'real madrid': 'Real Madrid',
  'real sociedad': 'Real Sociedad',
  sevilla: 'Sevilla',
  valencia: 'Valencia',
  valladolid: 'Real Valladolid',
  villarreal: 'Villarreal',

  // Serie A
  atalanta: 'Atalanta',
  bologna: 'Bologna',
  cagliari: 'Cagliari',
  como: 'Como',
  cremonese: 'Cremonese',
  empoli: 'Empoli',
  fiorentina: 'Fiorentina',
  genoa: 'Genoa',
  inter: 'Inter Milan',
  'inter milan': 'Inter Milan',
  internazionale: 'Inter Milan',
  juventus: 'Juventus',
  lazio: 'Lazio',
  lecce: 'Lecce',
  milan: 'AC Milan',
  'ac milan': 'AC Milan',
  monza: 'Monza',
  napoli: 'Napoli',
  parma: 'Parma',
  pisa: 'Pisa',
  roma: 'AS Roma',
  'as roma': 'AS Roma',
  sassuolo: 'Sassuolo',
  torino: 'Torino',
  udinese: 'Udinese',
  venezia: 'Venezia',
  verona: 'Hellas Verona',
  'hellas verona': 'Hellas Verona',

  // Bundesliga
  augsburg: 'FC Augsburg',
  'bayern munchen': 'Bayern Munich',
  'bayern munich': 'Bayern Munich',
  bayern: 'Bayern Munich',
  bochum: 'VfL Bochum',
  bremen: 'Werder Bremen',
  'werder bremen': 'Werder Bremen',
  dortmund: 'Borussia Dortmund',
  'borussia dortmund': 'Borussia Dortmund',
  frankfurt: 'Eintracht Frankfurt',
  'eintracht frankfurt': 'Eintracht Frankfurt',
  freiburg: 'SC Freiburg',
  gladbach: 'Borussia Monchengladbach',
  'borussia m gladbach': 'Borussia Monchengladbach',
  'borussia monchengladbach': 'Borussia Monchengladbach',
  hamburger: 'Hamburger SV',
  'hamburger sv': 'Hamburger SV',
  heidenheim: 'Heidenheim',
  hoffenheim: 'TSG Hoffenheim',
  kiel: 'Holstein Kiel',
  koln: 'FC Koln',
  'fc koln': 'FC Koln',
  leipzig: 'RB Leipzig',
  'rb leipzig': 'RB Leipzig',
  leverkusen: 'Bayer Leverkusen',
  'bayer leverkusen': 'Bayer Leverkusen',
  mainz: 'Mainz 05',
  'mainz 05': 'Mainz 05',
  'st pauli': 'St. Pauli',
  stuttgart: 'VfB Stuttgart',
  'union berlin': 'Union Berlin',
  wolfsburg: 'VfL Wolfsburg',

  // Ligue 1
  angers: 'Angers',
  auxerre: 'Auxerre',
  brest: 'Brest',
  clermont: 'Clermont',
  'le havre': 'Le Havre',
  lens: 'RC Lens',
  'rc lens': 'RC Lens',
  lille: 'Lille',
  lorient: 'Lorient',
  lyon: 'Lyon',
  marseille: 'Marseille',
  metz: 'Metz',
  monaco: 'AS Monaco',
  'as monaco': 'AS Monaco',
  montpellier: 'Montpellier',
  nantes: 'Nantes',
  nice: 'OGC Nice',
  'paris fc': 'Paris FC',
  'paris sg': 'Paris Saint-Germain',
  psg: 'Paris Saint-Germain',
  'paris saint germain': 'Paris Saint-Germain',
  reims: 'Reims',
  rennes: 'Rennes',
  'saint etienne': 'Saint-Etienne',
  'st etienne': 'Saint-Etienne',
  strasbourg: 'Strasbourg',
  toulouse: 'Toulouse',
};

const CLUB_KITS: Record<string, Partial<ClubVisual>> = {
  arsenal: { primary: '#EF0107', secondary: '#FFFFFF', trim: '#D4AF37', text: '#FFFFFF', pattern: 'halves', shape: 'shield' },
  'aston villa': { primary: '#670E36', secondary: '#95BFE5', trim: '#FEE505', text: '#FFFFFF', pattern: 'halves', shape: 'shield' },
  bournemouth: { primary: '#DA291C', secondary: '#111111', trim: '#D4AF37', text: '#FFFFFF', pattern: 'stripes', shape: 'shield' },
  brentford: { primary: '#E30613', secondary: '#FFFFFF', trim: '#FBB800', text: '#111111', pattern: 'stripes', shape: 'circle' },
  brighton: { primary: '#0057B8', secondary: '#FFFFFF', trim: '#FFCD00', text: '#FFFFFF', pattern: 'stripes', shape: 'circle' },
  burnley: { primary: '#6C1D45', secondary: '#99D6EA', trim: '#F5C400', text: '#FFFFFF', pattern: 'halves', shape: 'shield' },
  chelsea: { primary: '#034694', secondary: '#FFFFFF', trim: '#DBA111', text: '#FFFFFF', pattern: 'solid', shape: 'circle', stars: 2 },
  'crystal palace': { primary: '#1B458F', secondary: '#C4122E', trim: '#A7A5A6', text: '#FFFFFF', pattern: 'stripes', shape: 'shield' },
  everton: { primary: '#003399', secondary: '#FFFFFF', trim: '#FFD700', text: '#FFFFFF', pattern: 'solid', shape: 'shield' },
  fulham: { primary: '#111111', secondary: '#FFFFFF', trim: '#CC0000', text: '#FFFFFF', pattern: 'halves', shape: 'shield' },
  leeds: { primary: '#FFFFFF', secondary: '#1D428A', trim: '#FFCD00', text: '#1D428A', pattern: 'solid', shape: 'shield' },
  leicester: { primary: '#003090', secondary: '#FDBE11', trim: '#FFFFFF', text: '#FFFFFF', pattern: 'solid', shape: 'circle' },
  liverpool: { primary: '#C8102E', secondary: '#00B2A9', trim: '#F6EB61', text: '#FFFFFF', pattern: 'solid', shape: 'shield', stars: 1 },
  'manchester city': { primary: '#6CABDD', secondary: '#1C2C5B', trim: '#FFC659', text: '#1C2C5B', pattern: 'solid', shape: 'circle' },
  'manchester united': { primary: '#DA291C', secondary: '#FBE122', trim: '#111111', text: '#FFFFFF', pattern: 'solid', shape: 'shield' },
  newcastle: { primary: '#111111', secondary: '#FFFFFF', trim: '#D4AF37', text: '#FFFFFF', pattern: 'stripes', shape: 'shield' },
  'nottingham forest': { primary: '#DD0000', secondary: '#FFFFFF', trim: '#FFD700', text: '#FFFFFF', pattern: 'solid', shape: 'classic', stars: 2 },
  southampton: { primary: '#D71920', secondary: '#FFFFFF', trim: '#130C0E', text: '#FFFFFF', pattern: 'stripes', shape: 'shield' },
  sunderland: { primary: '#EB172B', secondary: '#FFFFFF', trim: '#D4AF37', text: '#111111', pattern: 'stripes', shape: 'shield' },
  tottenham: { primary: '#132257', secondary: '#FFFFFF', trim: '#CBD5E1', text: '#FFFFFF', pattern: 'solid', shape: 'classic' },
  'west ham': { primary: '#7A263A', secondary: '#1BB1E7', trim: '#F3D459', text: '#FFFFFF', pattern: 'halves', shape: 'shield' },
  wolves: { primary: '#FDB913', secondary: '#231F20', trim: '#FFFFFF', text: '#231F20', pattern: 'solid', shape: 'shield' },

  // La Liga
  'real madrid': { primary: '#FFFFFF', secondary: '#FEBE10', trim: '#00529F', text: '#00529F', pattern: 'sash', shape: 'circle', stars: 3 },
  barcelona: { primary: '#004D98', secondary: '#A50044', trim: '#EDBB00', text: '#EDBB00', pattern: 'stripes', shape: 'shield' },
  atletico: { primary: '#CB3524', secondary: '#FFFFFF', trim: '#272E61', text: '#272E61', pattern: 'stripes', shape: 'shield' },
  sevilla: { primary: '#FFFFFF', secondary: '#D4021D', trim: '#D4AF37', text: '#D4021D', pattern: 'halves', shape: 'shield' },
  valencia: { primary: '#FFFFFF', secondary: '#FF6600', trim: '#111111', text: '#111111', pattern: 'solid', shape: 'shield' },
  villarreal: { primary: '#FFE600', secondary: '#005187', trim: '#D71920', text: '#005187', pattern: 'solid', shape: 'circle' },
  betis: { primary: '#0BB363', secondary: '#FFFFFF', trim: '#D4AF37', text: '#0BB363', pattern: 'stripes', shape: 'classic' },
  'real sociedad': { primary: '#0067B1', secondary: '#FFFFFF', trim: '#D4AF37', text: '#0067B1', pattern: 'stripes', shape: 'circle' },
  athletic: { primary: '#EE2523', secondary: '#FFFFFF', trim: '#111111', text: '#111111', pattern: 'stripes', shape: 'shield' },
  girona: { primary: '#CD2534', secondary: '#FFFFFF', trim: '#D4AF37', text: '#FFFFFF', pattern: 'stripes', shape: 'circle' },
  celta: { primary: '#8AC3EE', secondary: '#E52A3A', trim: '#D4AF37', text: '#FFFFFF', pattern: 'solid', shape: 'classic' },
  osasuna: { primary: '#D91A21', secondary: '#0A346F', trim: '#F4C300', text: '#FFFFFF', pattern: 'halves', shape: 'shield' },
  mallorca: { primary: '#E20613', secondary: '#111111', trim: '#FFCD00', text: '#FFFFFF', pattern: 'solid', shape: 'shield' },
  getafe: { primary: '#005999', secondary: '#FFFFFF', trim: '#FFD700', text: '#FFFFFF', pattern: 'solid', shape: 'shield' },
  rayo: { primary: '#FFFFFF', secondary: '#E53027', trim: '#111111', text: '#E53027', pattern: 'sash', shape: 'shield' },
  espanyol: { primary: '#007FC8', secondary: '#FFFFFF', trim: '#D4AF37', text: '#007FC8', pattern: 'stripes', shape: 'circle' },

  // Serie A
  inter: { primary: '#010E80', secondary: '#111111', trim: '#D4AF37', text: '#FFFFFF', pattern: 'stripes', shape: 'circle', stars: 2 },
  'ac milan': { primary: '#FB090B', secondary: '#111111', trim: '#D4AF37', text: '#FFFFFF', pattern: 'stripes', shape: 'classic', stars: 1 },
  juventus: { primary: '#111111', secondary: '#FFFFFF', trim: '#D4AF37', text: '#FFFFFF', pattern: 'stripes', shape: 'shield', stars: 3 },
  napoli: { primary: '#008FD5', secondary: '#003C82', trim: '#FFFFFF', text: '#FFFFFF', pattern: 'solid', shape: 'circle' },
  roma: { primary: '#8E1F2F', secondary: '#F0BC42', trim: '#FFFFFF', text: '#F0BC42', pattern: 'solid', shape: 'shield' },
  lazio: { primary: '#87D8F7', secondary: '#FFFFFF', trim: '#D4AF37', text: '#112244', pattern: 'solid', shape: 'classic' },
  atalanta: { primary: '#1E71B8', secondary: '#111111', trim: '#D4AF37', text: '#FFFFFF', pattern: 'stripes', shape: 'circle' },
  fiorentina: { primary: '#482E92', secondary: '#FFFFFF', trim: '#C8102E', text: '#FFFFFF', pattern: 'solid', shape: 'classic' },
  bologna: { primary: '#1A2F48', secondary: '#A21C26', trim: '#D4AF37', text: '#FFFFFF', pattern: 'stripes', shape: 'classic' },
  torino: { primary: '#8A1E03', secondary: '#FFFFFF', trim: '#D4AF37', text: '#FFFFFF', pattern: 'solid', shape: 'shield' },
  udinese: { primary: '#111111', secondary: '#FFFFFF', trim: '#D4AF37', text: '#FFFFFF', pattern: 'stripes', shape: 'classic' },
  como: { primary: '#004B9B', secondary: '#FFFFFF', trim: '#89CFF0', text: '#FFFFFF', pattern: 'solid', shape: 'shield' },

  // Bundesliga
  bayern: { primary: '#DC052D', secondary: '#0066B2', trim: '#FFFFFF', text: '#FFFFFF', pattern: 'quarters', shape: 'circle', stars: 3 },
  dortmund: { primary: '#FDE100', secondary: '#111111', trim: '#FFFFFF', text: '#111111', pattern: 'solid', shape: 'circle', stars: 2 },
  leverkusen: { primary: '#E32221', secondary: '#111111', trim: '#FFFFFF', text: '#FFFFFF', pattern: 'halves', shape: 'shield' },
  leipzig: { primary: '#FFFFFF', secondary: '#DD0741', trim: '#001F47', text: '#DD0741', pattern: 'solid', shape: 'shield' },
  frankfurt: { primary: '#E1000F', secondary: '#111111', trim: '#FFFFFF', text: '#FFFFFF', pattern: 'solid', shape: 'circle' },
  stuttgart: { primary: '#FFFFFF', secondary: '#E32219', trim: '#111111', text: '#E32219', pattern: 'hoops', shape: 'shield' },
  freiburg: { primary: '#111111', secondary: '#E2001A', trim: '#FFFFFF', text: '#FFFFFF', pattern: 'halves', shape: 'shield' },
  wolfsburg: { primary: '#65B32E', secondary: '#FFFFFF', trim: '#111111', text: '#FFFFFF', pattern: 'solid', shape: 'circle' },
  bremen: { primary: '#1D9053', secondary: '#FFFFFF', trim: '#111111', text: '#FFFFFF', pattern: 'solid', shape: 'classic' },
  gladbach: { primary: '#111111', secondary: '#FFFFFF', trim: '#009E49', text: '#FFFFFF', pattern: 'solid', shape: 'classic' },
  mainz: { primary: '#C3141E', secondary: '#FFFFFF', trim: '#D4AF37', text: '#FFFFFF', pattern: 'solid', shape: 'circle' },
  'union berlin': { primary: '#EB1923', secondary: '#FFFFFF', trim: '#FFD700', text: '#FFFFFF', pattern: 'solid', shape: 'shield' },
  koln: { primary: '#ED1C24', secondary: '#FFFFFF', trim: '#111111', text: '#FFFFFF', pattern: 'solid', shape: 'circle' },
  hamburger: { primary: '#005CA9', secondary: '#111111', trim: '#FFFFFF', text: '#FFFFFF', pattern: 'solid', shape: 'shield' },

  // Ligue 1
  psg: { primary: '#004170', secondary: '#DA291C', trim: '#FFFFFF', text: '#FFFFFF', pattern: 'stripes', shape: 'circle' },
  marseille: { primary: '#FFFFFF', secondary: '#2FAEE0', trim: '#D4AF37', text: '#2FAEE0', pattern: 'solid', shape: 'shield', stars: 1 },
  monaco: { primary: '#E51B22', secondary: '#FFFFFF', trim: '#D4AF37', text: '#111111', pattern: 'sash', shape: 'shield' },
  lyon: { primary: '#FFFFFF', secondary: '#DA001A', trim: '#14387F', text: '#14387F', pattern: 'halves', shape: 'shield' },
  lille: { primary: '#E01E13', secondary: '#202E4F', trim: '#FFFFFF', text: '#FFFFFF', pattern: 'solid', shape: 'classic' },
  lens: { primary: '#E2001A', secondary: '#FFD600', trim: '#111111', text: '#111111', pattern: 'halves', shape: 'shield' },
  nice: { primary: '#DA291C', secondary: '#111111', trim: '#FFFFFF', text: '#FFFFFF', pattern: 'stripes', shape: 'shield' },
  rennes: { primary: '#E1000F', secondary: '#111111', trim: '#FFFFFF', text: '#FFFFFF', pattern: 'halves', shape: 'shield' },
  strasbourg: { primary: '#009FE3', secondary: '#FFFFFF', trim: '#E5232A', text: '#FFFFFF', pattern: 'solid', shape: 'classic' },
  nantes: { primary: '#FDE100', secondary: '#008C45', trim: '#FFFFFF', text: '#008C45', pattern: 'stripes', shape: 'shield' },
  toulouse: { primary: '#56297E', secondary: '#FFFFFF', trim: '#D4AF37', text: '#FFFFFF', pattern: 'solid', shape: 'shield' },
  brest: { primary: '#E2001A', secondary: '#FFFFFF', trim: '#111111', text: '#FFFFFF', pattern: 'solid', shape: 'shield' },
};

function normalizeTeamKey(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['.’`\-/]/g, ' ')
    .replace(/\b(fc|cf|afc|sc|sv|vfl|vfb|tsg|fsv|rb|ac|as|us|ss|ssc|acf|rc|rcd|ud|cd|ca|ogc|stade|olympique|deportivo|real|sporting|club)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function rawCleanKey(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['.’`\-/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function resolveClubSearchQuery(teamName: string): string {
  const full = rawCleanKey(teamName);
  if (TEAM_ALIASES[full]) return TEAM_ALIASES[full];
  const stripped = normalizeTeamKey(teamName);
  if (TEAM_ALIASES[stripped]) return TEAM_ALIASES[stripped];
  for (const [k, v] of Object.entries(TEAM_ALIASES)) {
    if (full.includes(k) || stripped.includes(k)) return v;
  }
  return teamName
    .replace(/\b(FC|AFC|CF|SC|SV|VfL|VfB|TSG|FSV|RC|RCD|UD|CD|CA|OGC)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim() || teamName;
}

export function getClubVisual(teamName: string, fallbackColor = '#10B981'): ClubVisual {
  const full = rawCleanKey(teamName);
  const stripped = normalizeTeamKey(teamName);
  const searchQuery = resolveClubSearchQuery(teamName);

  let matched: Partial<ClubVisual> | undefined;
  for (const [key, kit] of Object.entries(CLUB_KITS)) {
    if (full === key || stripped === key || full.includes(key) || stripped.includes(key)) {
      matched = kit;
      break;
    }
  }

  return {
    primary: matched?.primary || fallbackColor,
    secondary: matched?.secondary || '#0F1923',
    trim: matched?.trim || '#E2E8F0',
    text: matched?.text || '#FFFFFF',
    pattern: matched?.pattern || 'solid',
    shape: matched?.shape || 'shield',
    stars: matched?.stars,
    searchQuery,
  };
}

// ---------------------------------------------------------------------------
// Live official club crest fetcher via TheSportsDB (in-memory only, ZERO storage)
// Throttled to 4 concurrent requests to avoid API rate limits.
// ---------------------------------------------------------------------------
const badgeCache = new Map<string, string | null>();
const inflight = new Map<string, Promise<string | null>>();
let activeCount = 0;
const queue: Array<() => void> = [];

function runNext() {
  if (activeCount >= 4 || queue.length === 0) return;
  const task = queue.shift();
  if (task) task();
}

function enqueue<T>(fn: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const start = () => {
      activeCount++;
      fn()
        .then(resolve, reject)
        .finally(() => {
          activeCount--;
          runNext();
        });
    };
    if (activeCount < 4) start();
    else queue.push(start);
  });
}

export function getCachedTeamBadge(teamName: string): string | null | undefined {
  const q = resolveClubSearchQuery(teamName).toLowerCase();
  return badgeCache.has(q) ? badgeCache.get(q) : undefined;
}

export function fetchTeamBadgeUrl(teamName: string): Promise<string | null> {
  const query = resolveClubSearchQuery(teamName);
  const key = query.toLowerCase();
  if (badgeCache.has(key)) return Promise.resolve(badgeCache.get(key) ?? null);
  const existing = inflight.get(key);
  if (existing) return existing;

  const p = enqueue(async () => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5500);
      const res = await fetch(
        `https://www.thesportsdb.com/api/v1/json/3/searchteams.php?t=${encodeURIComponent(query)}`,
        { signal: controller.signal }
      );
      clearTimeout(timer);
      if (!res.ok) {
        badgeCache.set(key, null);
        return null;
      }
      const data = (await res.json()) as {
        teams?: Array<{ strTeam?: string; strSport?: string; strBadge?: string; strTeamBadge?: string }>;
      };
      const list = Array.isArray(data?.teams) ? data.teams : [];
      const soccer = list.find((item) => (item.strSport || '').toLowerCase() === 'soccer') || list[0];
      const url = soccer?.strBadge || soccer?.strTeamBadge || null;
      // Use /tiny suffix only if valid thesportsdb URL? Keep standard reliable URL (always crisp!)
      badgeCache.set(key, url);
      return url;
    } catch {
      badgeCache.set(key, null);
      return null;
    } finally {
      inflight.delete(key);
    }
  });

  inflight.set(key, p);
  return p;
}
