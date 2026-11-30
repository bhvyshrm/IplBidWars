export interface FranchiseMetadata {
  id: string;
  name: string;
  shortName: string;
  city: string;
  motto: string;
  homeGround: string;
  primaryColor: string;
  secondaryColor: string;
  textColor: string;
  secondaryTextColor: string;
  accentColor: string;
  starPlayers: string[];
}

/**
 * Canonical 10 IPL franchises with centralized primary & secondary UI palette.
 * Kept free of hardcoded participant claims or simulated purse balances.
 */
export const FRANCHISE_CATALOG: FranchiseMetadata[] = [
  {
    id: 'csk',
    name: 'Chennai Super Kings',
    shortName: 'CSK',
    city: 'Chennai',
    motto: 'Whistle Podu — Pride & Consistency',
    homeGround: 'M. A. Chidambaram Stadium',
    primaryColor: '#F9CD05',
    secondaryColor: '#1D418C',
    textColor: '#0F172A',
    secondaryTextColor: '#FFFFFF',
    accentColor: '#F9CD05',
    starPlayers: ['MS Dhoni', 'Ruturaj Gaikwad'],
  },
  {
    id: 'dc',
    name: 'Delhi Capitals',
    shortName: 'DC',
    city: 'Delhi',
    motto: 'Roar Macha — Fearless Capital',
    homeGround: 'Arun Jaitley Stadium',
    primaryColor: '#2561AE',
    secondaryColor: '#D71921',
    textColor: '#FFFFFF',
    secondaryTextColor: '#FFFFFF',
    accentColor: '#60A5FA',
    starPlayers: ['Axar Patel', 'Kuldeep Yadav'],
  },
  {
    id: 'gt',
    name: 'Gujarat Titans',
    shortName: 'GT',
    city: 'Ahmedabad',
    motto: 'Aava De — Composed Might',
    homeGround: 'Narendra Modi Stadium',
    primaryColor: '#1B2133',
    secondaryColor: '#DBBE6E',
    textColor: '#FFFFFF',
    secondaryTextColor: '#0F172A',
    accentColor: '#DBBE6E',
    starPlayers: ['Shubman Gill', 'Rashid Khan'],
  },
  {
    id: 'kkr',
    name: 'Kolkata Knight Riders',
    shortName: 'KKR',
    city: 'Kolkata',
    motto: 'Korbo Lorbo Jeetbo',
    homeGround: 'Eden Gardens',
    primaryColor: '#3A225D',
    secondaryColor: '#F7D54E',
    textColor: '#FFFFFF',
    secondaryTextColor: '#0F172A',
    accentColor: '#F7D54E',
    starPlayers: ['Sunil Narine', 'Rinku Singh'],
  },
  {
    id: 'lsg',
    name: 'Lucknow Super Giants',
    shortName: 'LSG',
    city: 'Lucknow',
    motto: 'Ab Apni Baari Hai',
    homeGround: 'Ekana Cricket Stadium',
    primaryColor: '#0057E2',
    secondaryColor: '#FECC00',
    textColor: '#FFFFFF',
    secondaryTextColor: '#0F172A',
    accentColor: '#FECC00',
    starPlayers: ['Nicholas Pooran', 'Mayank Yadav'],
  },
  {
    id: 'mi',
    name: 'Mumbai Indians',
    shortName: 'MI',
    city: 'Mumbai',
    motto: 'Duniya Hila Denge',
    homeGround: 'Wankhede Stadium',
    primaryColor: '#004B8D',
    secondaryColor: '#FFD141',
    textColor: '#FFFFFF',
    secondaryTextColor: '#0F172A',
    accentColor: '#FFD141',
    starPlayers: ['Jasprit Bumrah', 'Suryakumar Yadav'],
  },
  {
    id: 'pbks',
    name: 'Punjab Kings',
    shortName: 'PBKS',
    city: 'Mohali',
    motto: 'Sadda Punjab — Sher-e-Dil',
    homeGround: 'Mullanpur Stadium',
    primaryColor: '#DD1F2D',
    secondaryColor: '#FFFFFF',
    textColor: '#FFFFFF',
    secondaryTextColor: '#0F172A',
    accentColor: '#FFFFFF',
    starPlayers: ['Arshdeep Singh', 'Shashank Singh'],
  },
  {
    id: 'rr',
    name: 'Rajasthan Royals',
    shortName: 'RR',
    city: 'Jaipur',
    motto: 'Halla Bol — Royal Fire',
    homeGround: 'Sawai Mansingh Stadium',
    primaryColor: '#074EA2',
    secondaryColor: '#EA1A85',
    textColor: '#FFFFFF',
    secondaryTextColor: '#FFFFFF',
    accentColor: '#EA1A85',
    starPlayers: ['Sanju Samson', 'Yashasvi Jaiswal'],
  },
  {
    id: 'rcb',
    name: 'Royal Challengers Bengaluru',
    shortName: 'RCB',
    city: 'Bengaluru',
    motto: 'Play Bold',
    homeGround: 'M. Chinnaswamy Stadium',
    primaryColor: '#EC2028',
    secondaryColor: '#2B2A29',
    textColor: '#FFFFFF',
    secondaryTextColor: '#FFFFFF',
    accentColor: '#EC2028',
    starPlayers: ['Virat Kohli', 'Rajat Patidar'],
  },
  {
    id: 'srh',
    name: 'Sunrisers Hyderabad',
    shortName: 'SRH',
    city: 'Hyderabad',
    motto: 'Rise Up To Every Challenge',
    homeGround: 'Rajiv Gandhi Intl. Stadium',
    primaryColor: '#EE7429',
    secondaryColor: '#221F21',
    textColor: '#FFFFFF',
    secondaryTextColor: '#FFFFFF',
    accentColor: '#EE7429',
    starPlayers: ['Pat Cummins', 'Heinrich Klaasen'],
  },
];

export const VALID_FRANCHISE_IDS = new Set(FRANCHISE_CATALOG.map((f) => f.id));

const LEGACY_FRANCHISE_ID_MAP: Record<string, string> = {
  'che-royals': 'csk',
  'del-vortex': 'dc',
  'guj-gladiators': 'gt',
  'kol-knights': 'kkr',
  'luk-leopards': 'lsg',
  'mum-strikers': 'mi',
  'pun-pride': 'pbks',
  'raj-desperados': 'rr',
  'blr-titans': 'rcb',
  'hyd-hawks': 'srh',
};

export function normalizeFranchiseId(id: string | null | undefined): string | null {
  if (!id) return null;
  const trimmed = id.trim().toLowerCase();
  if (VALID_FRANCHISE_IDS.has(trimmed)) return trimmed;
  return LEGACY_FRANCHISE_ID_MAP[trimmed] ?? null;
}

export function getFranchiseById(id: string | null | undefined): FranchiseMetadata | undefined {
  const normalized = normalizeFranchiseId(id);
  if (!normalized) return undefined;
  return FRANCHISE_CATALOG.find((f) => f.id === normalized);
}

/**
 * Computes WCAG-friendly foreground text color (#0F172A or #FFFFFF) for a hex background.
 */
export function getReadableTextColor(hexColor: string): '#0F172A' | '#FFFFFF' {
  const clean = hexColor.replace('#', '');
  if (clean.length !== 6) return '#FFFFFF';
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const toLinear = (c: number) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  const luminance = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  return luminance > 0.45 ? '#0F172A' : '#FFFFFF';
}
