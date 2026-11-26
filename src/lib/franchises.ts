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
  accentColor: string;
  starPlayers: string[];
}

/**
 * Canonical 10 IPL Bid Wars franchises available in multiplayer lobbies.
 * Kept free of mock player claims or simulated purse balances.
 */
export const FRANCHISE_CATALOG: FranchiseMetadata[] = [
  {
    id: 'blr-titans',
    name: 'Bangalore Titans',
    shortName: 'BLR',
    city: 'Bengaluru',
    motto: 'Play Bold, Conquer All',
    homeGround: 'Garden City Arena',
    primaryColor: '#DC2626',
    secondaryColor: '#171717',
    textColor: '#FFFFFF',
    accentColor: '#CCFF00',
    starPlayers: ['Virat Kohli', 'Faf du Plessis'],
  },
  {
    id: 'mum-strikers',
    name: 'Mumbai Strikers',
    shortName: 'MUM',
    city: 'Mumbai',
    motto: 'Unleash The Blue Surge',
    homeGround: 'Marine Drive Colosseum',
    primaryColor: '#2563EB',
    secondaryColor: '#0F172A',
    textColor: '#FFFFFF',
    accentColor: '#38BDF8',
    starPlayers: ['Jasprit Bumrah', 'Suryakumar Yadav'],
  },
  {
    id: 'che-royals',
    name: 'Chennai Royals',
    shortName: 'CHE',
    city: 'Chennai',
    motto: 'Sovereign Pride & Passion',
    homeGround: 'Marina Coast Ground',
    primaryColor: '#EAB308',
    secondaryColor: '#1E293B',
    textColor: '#0F172A',
    accentColor: '#F59E0B',
    starPlayers: ['Ruturaj Gaikwad', 'Ravindra Jadeja'],
  },
  {
    id: 'kol-knights',
    name: 'Kolkata Knights',
    shortName: 'KOL',
    city: 'Kolkata',
    motto: 'Courage in the Crucible',
    homeGround: 'Victoria Oval',
    primaryColor: '#7C3AED',
    secondaryColor: '#F59E0B',
    textColor: '#FFFFFF',
    accentColor: '#A78BFA',
    starPlayers: ['Rinku Singh', 'Andre Russell'],
  },
  {
    id: 'del-vortex',
    name: 'Delhi Vortex',
    shortName: 'DEL',
    city: 'Delhi',
    motto: 'Roar With Ambition',
    homeGround: 'Capital Fortress',
    primaryColor: '#0284C7',
    secondaryColor: '#DC2626',
    textColor: '#FFFFFF',
    accentColor: '#38BDF8',
    starPlayers: ['Axar Patel', 'Kuldeep Yadav'],
  },
  {
    id: 'guj-gladiators',
    name: 'Gujarat Gladiators',
    shortName: 'GUJ',
    city: 'Ahmedabad',
    motto: 'Unbroken Spirit & Might',
    homeGround: 'Sabarmati Colosseum',
    primaryColor: '#0D9488',
    secondaryColor: '#1E293B',
    textColor: '#FFFFFF',
    accentColor: '#2DD4BF',
    starPlayers: ['Shubman Gill', 'Rashid Khan'],
  },
  {
    id: 'pun-pride',
    name: 'Punjab Pride',
    shortName: 'PUN',
    city: 'Mohali',
    motto: 'Live Lionhearted',
    homeGround: 'Mohali Arena',
    primaryColor: '#E11D48',
    secondaryColor: '#94A3B8',
    textColor: '#FFFFFF',
    accentColor: '#FB7185',
    starPlayers: ['Arshdeep Singh', 'Shashank Singh'],
  },
  {
    id: 'raj-desperados',
    name: 'Rajasthan Desperados',
    shortName: 'RAJ',
    city: 'Jaipur',
    motto: 'Desert Grit & Royal Fire',
    homeGround: 'Pink City Citadel',
    primaryColor: '#DB2777',
    secondaryColor: '#1E3A8A',
    textColor: '#FFFFFF',
    accentColor: '#F472B6',
    starPlayers: ['Sanju Samson', 'Yashasvi Jaiswal'],
  },
  {
    id: 'hyd-hawks',
    name: 'Hyderabad Hawks',
    shortName: 'HYD',
    city: 'Hyderabad',
    motto: 'Rise Above All',
    homeGround: 'Deccan Oval',
    primaryColor: '#EA580C',
    secondaryColor: '#18181B',
    textColor: '#FFFFFF',
    accentColor: '#FB923C',
    starPlayers: ['Heinrich Klaasen', 'Pat Cummins'],
  },
  {
    id: 'luk-leopards',
    name: 'Lucknow Leopards',
    shortName: 'LUK',
    city: 'Lucknow',
    motto: 'Adab Se Jeetenge',
    homeGround: 'Gomti Stadium',
    primaryColor: '#06B6D4',
    secondaryColor: '#D97706',
    textColor: '#FFFFFF',
    accentColor: '#67E8F9',
    starPlayers: ['Nicholas Pooran', 'Mayank Yadav'],
  },
];

export const VALID_FRANCHISE_IDS = new Set(FRANCHISE_CATALOG.map((f) => f.id));

export function getFranchiseById(id: string | null | undefined): FranchiseMetadata | undefined {
  if (!id) return undefined;
  return FRANCHISE_CATALOG.find((f) => f.id === id);
}
