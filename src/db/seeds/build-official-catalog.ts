import fs from 'node:fs';
import path from 'node:path';
import {
  getBasePriceInr,
  getPriceTierFromBasePrice,
  getSetMeta,
  MAIN_SET_CODES,
  OFFICIAL_AUCTION_SETS,
} from '@/lib/auction-rules';
import { generateDeterministicAvatarConfig } from '@/lib/avatar-system';

export interface RawCatalogTuple {
  playerCode: string;
  fullName: string;
  setCode: string;
  nationality: 'Indian' | 'Overseas';
  primaryRole: 'Batter' | 'Bowler' | 'All-rounder' | 'Wicketkeeper' | 'Spinner';
  battingStyle: string;
  bowlingStyle: string | null;
  cappedStatus: 'Capped' | 'Uncapped';
  basePrice: 2.0 | 1.0 | 0.5;
  pricingReason: string;
}

export interface OfficialSeedPlayer {
  playerCode: string;
  fullName: string;
  setCode: string;
  setCategory: string;
  playerTier: 'Indian' | 'Overseas' | 'Indian A' | 'Elite Marquee';
  nationality: 'Indian' | 'Overseas';
  isOverseas: boolean;
  primaryRole: 'Batter' | 'Bowler' | 'All-rounder' | 'Wicketkeeper' | 'Spinner';
  battingStyle: string;
  bowlingStyle: string | null;
  cappedStatus: 'Capped' | 'Uncapped';
  isCapped: boolean;
  basePrice: 2.0 | 1.0 | 0.5;
  basePriceInr: number;
  priceTier: 'Premium' | 'Established' | 'Emerging';
  pricingReason: string;
  avatarId: string;
  avatarConfig: ReturnType<typeof generateDeterministicAvatarConfig>;
  isAvailable: boolean;
}

type CompactRow = [
  string, // playerCode
  string, // fullName
  string, // setCode
  'Indian' | 'Overseas', // nationality
  'Batter' | 'Bowler' | 'All-rounder' | 'Wicketkeeper' | 'Spinner', // primaryRole
  string, // battingStyle
  string | null, // bowlingStyle
  'Capped' | 'Uncapped', // cappedStatus
  2.0 | 1.0 | 0.5, // basePrice
  string // pricingReason
];

const OFFICIAL_ROWS: CompactRow[] = [
  // ================= SET A — Indian Batters (35) =================
  ['IPL-A-001', 'Virat Kohli', 'A', 'Indian', 'Batter', 'Right-hand', 'Right-arm medium', 'Capped', 2.0, 'All-time IPL run-scorer, marquee icon and global match-winner.'],
  ['IPL-A-002', 'Rohit Sharma', 'A', 'Indian', 'Batter', 'Right-hand', 'Right-arm off-break', 'Capped', 2.0, 'Multi-title IPL winning captain and elite powerplay aggressor.'],
  ['IPL-A-003', 'Shubman Gill', 'A', 'Indian', 'Batter', 'Right-hand', 'Right-arm off-break', 'Capped', 2.0, 'Franchise captain, Orange Cap winner and premier all-format top-order star.'],
  ['IPL-A-004', 'Yashasvi Jaiswal', 'A', 'Indian', 'Batter', 'Left-hand', 'Right-arm leg-break', 'Capped', 2.0, 'Explosive left-handed international opener with elite IPL strike rate.'],
  ['IPL-A-005', 'Suryakumar Yadav', 'A', 'Indian', 'Batter', 'Right-hand', 'Right-arm medium', 'Capped', 2.0, 'India T20I captain and premier 360-degree T20 match-winner.'],
  ['IPL-A-006', 'Shreyas Iyer', 'A', 'Indian', 'Batter', 'Right-hand', 'Right-arm leg-break', 'Capped', 2.0, 'Proven IPL-winning captain and premier middle-order anchor-aggressor.'],
  ['IPL-A-007', 'Ruturaj Gaikwad', 'A', 'Indian', 'Batter', 'Right-hand', 'Right-arm off-break', 'Capped', 2.0, 'Consistent Orange Cap winner and franchise captaincy leader.'],
  ['IPL-A-008', 'Rinku Singh', 'A', 'Indian', 'Batter', 'Left-hand', 'Right-arm off-break', 'Capped', 2.0, 'Premier Indian left-handed T20 finisher with rare match-winning clout.'],
  ['IPL-A-009', 'Tilak Varma', 'A', 'Indian', 'Batter', 'Left-hand', 'Right-arm off-break', 'Capped', 2.0, 'Capped Indian T20I middle-order star and consistent high-impact batter.'],
  ['IPL-A-010', 'Sai Sudharsan', 'A', 'Indian', 'Batter', 'Left-hand', 'Right-arm leg-break', 'Capped', 2.0, 'High-output IPL top-order run machine with elite consistency.'],
  ['IPL-A-011', 'Rajat Patidar', 'A', 'Indian', 'Batter', 'Right-hand', 'Right-arm off-break', 'Capped', 1.0, 'Established IPL middle-order spin-hitter and franchise leader.'],
  ['IPL-A-012', 'Devdutt Padikkal', 'A', 'Indian', 'Batter', 'Left-hand', null, 'Capped', 1.0, 'Experienced IPL left-hand top-order batter with 1500+ IPL runs.'],
  ['IPL-A-013', 'Sarfaraz Khan', 'A', 'Indian', 'Batter', 'Right-hand', 'Right-arm leg-break', 'Capped', 1.0, 'Capped Indian batter with strong domestic and franchise pedigree.'],
  ['IPL-A-014', 'Prithvi Shaw', 'A', 'Indian', 'Batter', 'Right-hand', 'Right-arm off-break', 'Capped', 1.0, 'Explosive former IPL opener with proven powerplay ceiling.'],
  ['IPL-A-015', 'Rahul Tripathi', 'A', 'Indian', 'Batter', 'Right-hand', 'Right-arm medium', 'Capped', 1.0, 'High-tempo IPL number three with extensive franchise experience.'],
  ['IPL-A-016', 'Nitish Rana', 'A', 'Indian', 'Batter', 'Left-hand', 'Right-arm off-break', 'Capped', 1.0, 'Veteran IPL middle-order left-hander and former franchise captain.'],
  ['IPL-A-017', 'Manish Pandey', 'A', 'Indian', 'Batter', 'Right-hand', 'Right-arm medium', 'Capped', 1.0, 'Long-serving IPL batter with 3800+ runs and title experience.'],
  ['IPL-A-018', 'Mayank Agarwal', 'A', 'Indian', 'Batter', 'Right-hand', null, 'Capped', 1.0, 'Established IPL opener and former franchise captain.'],
  ['IPL-A-019', 'Karun Nair', 'A', 'Indian', 'Batter', 'Right-hand', 'Right-arm off-break', 'Capped', 1.0, 'Experienced capped Indian batter in strong domestic white-ball form.'],
  ['IPL-A-020', 'Shashank Singh', 'A', 'Indian', 'Batter', 'Right-hand', 'Right-arm medium', 'Uncapped', 1.0, 'High-impact IPL finisher who proved elite match-winning value.'],
  ['IPL-A-021', 'Nehal Wadhera', 'A', 'Indian', 'Batter', 'Left-hand', 'Right-arm leg-break', 'Uncapped', 1.0, 'Established IPL left-handed middle-order starter with strong power game.'],
  ['IPL-A-022', 'Ayush Badoni', 'A', 'Indian', 'Batter', 'Right-hand', 'Right-arm off-break', 'Uncapped', 1.0, 'Proven multi-season IPL middle-order batter and finisher.'],
  ['IPL-A-023', 'Ashutosh Sharma', 'A', 'Indian', 'Batter', 'Right-hand', null, 'Uncapped', 1.0, 'Explosive IPL death-overs finisher with high auction demand.'],
  ['IPL-A-024', 'Abdul Samad', 'A', 'Indian', 'Batter', 'Right-hand', 'Right-arm leg-break', 'Uncapped', 1.0, 'Established IPL lower-order power-hitter with multi-season experience.'],
  ['IPL-A-025', 'Shahrukh Khan', 'A', 'Indian', 'Batter', 'Right-hand', 'Right-arm off-break', 'Uncapped', 1.0, 'Recognized IPL finisher and domestic white-ball standout.'],
  ['IPL-A-026', 'Angkrish Raghuvanshi', 'A', 'Indian', 'Batter', 'Right-hand', 'Slow left-arm orthodox', 'Uncapped', 1.0, 'High-upside IPL top-order batter with proven franchise starts.'],
  ['IPL-A-027', 'Abhinav Manohar', 'A', 'Indian', 'Batter', 'Right-hand', 'Right-arm leg-break', 'Uncapped', 0.5, 'Squad-depth middle-order hitter with rotational IPL appearances.'],
  ['IPL-A-028', 'Sameer Rizvi', 'A', 'Indian', 'Batter', 'Right-hand', 'Right-arm off-break', 'Uncapped', 0.5, 'Emerging domestic power-hitter still building IPL consistency.'],
  ['IPL-A-029', 'Anmolpreet Singh', 'A', 'Indian', 'Batter', 'Right-hand', 'Right-arm off-break', 'Uncapped', 0.5, 'Domestic top-order squad option with limited IPL starts.'],
  ['IPL-A-030', 'Atharva Taide', 'A', 'Indian', 'Batter', 'Left-hand', 'Slow left-arm orthodox', 'Uncapped', 0.5, 'Value left-handed domestic opener providing squad depth.'],
  ['IPL-A-031', 'Shubham Dubey', 'A', 'Indian', 'Batter', 'Left-hand', 'Right-arm off-break', 'Uncapped', 0.5, 'Emerging left-handed finisher in squad-building tier.'],
  ['IPL-A-032', 'Himmat Singh', 'A', 'Indian', 'Batter', 'Right-hand', 'Right-arm off-break', 'Uncapped', 0.5, 'Domestic middle-order batter with limited IPL game time.'],
  ['IPL-A-033', 'Sachin Baby', 'A', 'Indian', 'Batter', 'Left-hand', 'Right-arm off-break', 'Uncapped', 0.5, 'Experienced domestic batter offering budget squad depth.'],
  ['IPL-A-034', 'Priyansh Arya', 'A', 'Indian', 'Batter', 'Left-hand', 'Right-arm off-break', 'Uncapped', 0.5, 'Promising domestic left-hand opener entering early IPL auctions.'],
  ['IPL-A-035', 'Vaibhav Sooryavanshi', 'A', 'Indian', 'Batter', 'Left-hand', 'Slow left-arm orthodox', 'Uncapped', 1.0, 'High-profile breakout batting prodigy drawing strong franchise buzz.'],

  // ================= SET B — Overseas Batters (25) =================
  ['IPL-B-001', 'Travis Head', 'B', 'Overseas', 'Batter', 'Left-hand', 'Right-arm off-break', 'Capped', 2.0, 'World-class explosive opener and elite IPL powerplay match-winner.'],
  ['IPL-B-002', 'David Miller', 'B', 'Overseas', 'Batter', 'Left-hand', 'Right-arm off-break', 'Capped', 2.0, 'Premier international and IPL left-handed death-overs finisher.'],
  ['IPL-B-003', 'Tristan Stubbs', 'B', 'Overseas', 'Batter', 'Right-hand', 'Right-arm off-break', 'Capped', 2.0, 'High-demand explosive middle-order match-winner across formats.'],
  ['IPL-B-004', 'Shimron Hetmyer', 'B', 'Overseas', 'Batter', 'Left-hand', null, 'Capped', 2.0, 'Proven IPL finisher with elite boundary-hitting rate under pressure.'],
  ['IPL-B-005', 'Tim David', 'B', 'Overseas', 'Batter', 'Right-hand', 'Right-arm off-break', 'Capped', 2.0, 'Premier T20 power-hitter and specialist overseas finisher.'],
  ['IPL-B-006', 'Rovman Powell', 'B', 'Overseas', 'Batter', 'Right-hand', 'Right-arm medium-fast', 'Capped', 1.0, 'Established West Indies T20 captain and powerful middle-order hitter.'],
  ['IPL-B-007', 'Dewald Brevis', 'B', 'Overseas', 'Batter', 'Right-hand', 'Right-arm leg-break', 'Capped', 1.0, 'Dynamic young South African international batter with franchise pedigree.'],
  ['IPL-B-008', 'Aiden Markram', 'B', 'Overseas', 'Batter', 'Right-hand', 'Right-arm off-break', 'Capped', 2.0, 'South African white-ball captain and proven IPL top-order anchor.'],
  ['IPL-B-009', 'Devon Conway', 'B', 'Overseas', 'Batter', 'Left-hand', 'Right-arm medium', 'Capped', 2.0, 'IPL-winning left-handed opener with elite consistency across conditions.'],
  ['IPL-B-010', 'Harry Brook', 'B', 'Overseas', 'Batter', 'Right-hand', 'Right-arm medium', 'Capped', 2.0, 'Marquee England international batter with high-ceiling T20 strokeplay.'],
  ['IPL-B-011', 'Ben Duckett', 'B', 'Overseas', 'Batter', 'Left-hand', null, 'Capped', 1.0, 'Established England international opener with strong spin-playing game.'],
  ['IPL-B-012', 'Jake Fraser-McGurk', 'B', 'Overseas', 'Batter', 'Right-hand', 'Right-arm leg-break', 'Capped', 2.0, 'Ultra-aggressive powerplay opener with massive IPL strike-rate appeal.'],
  ['IPL-B-013', 'Pathum Nissanka', 'B', 'Overseas', 'Batter', 'Right-hand', null, 'Capped', 1.0, 'Established Sri Lanka top-order batter with strong international output.'],
  ['IPL-B-014', 'Sherfane Rutherford', 'B', 'Overseas', 'Batter', 'Left-hand', 'Right-arm fast-medium', 'Capped', 1.0, 'Proven overseas T20 finisher with IPL championship squad experience.'],
  ['IPL-B-015', 'Steve Smith', 'B', 'Overseas', 'Batter', 'Right-hand', 'Right-arm leg-break', 'Capped', 2.0, 'Iconic Australian international star and former IPL captain.'],
  ['IPL-B-016', 'Kane Williamson', 'B', 'Overseas', 'Batter', 'Right-hand', 'Right-arm off-break', 'Capped', 2.0, 'Elite international captain, Orange Cap winner and tactical anchor.'],
  ['IPL-B-017', 'Reeza Hendricks', 'B', 'Overseas', 'Batter', 'Right-hand', 'Right-arm off-break', 'Capped', 1.0, 'Established South Africa T20I opener and reliable top-order run-scorer.'],
  ['IPL-B-018', 'Rassie van der Dussen', 'B', 'Overseas', 'Batter', 'Right-hand', 'Right-arm leg-break', 'Capped', 1.0, 'Experienced South African international middle-order batter.'],
  ['IPL-B-019', 'Brandon King', 'B', 'Overseas', 'Batter', 'Right-hand', null, 'Capped', 1.0, 'Established West Indies T20I opener with franchise league experience.'],
  ['IPL-B-020', 'Evin Lewis', 'B', 'Overseas', 'Batter', 'Left-hand', null, 'Capped', 1.0, 'Proven left-handed T20 opener with prior IPL impact knocks.'],
  ['IPL-B-021', 'Ibrahim Zadran', 'B', 'Overseas', 'Batter', 'Right-hand', 'Right-arm medium-fast', 'Capped', 1.0, 'Established Afghanistan top-order international batter.'],
  ['IPL-B-022', 'Sediqullah Atal', 'B', 'Overseas', 'Batter', 'Left-hand', null, 'Capped', 0.5, 'Emerging overseas left-hand batter offering squad backup value.'],
  ['IPL-B-023', 'Matthew Breetzke', 'B', 'Overseas', 'Batter', 'Right-hand', null, 'Capped', 0.5, 'Developing South African top-order batter in IPL value bracket.'],
  ['IPL-B-024', 'Rilee Rossouw', 'B', 'Overseas', 'Batter', 'Left-hand', 'Right-arm off-break', 'Capped', 1.0, 'Experienced T20 globetrotter and proven IPL top-order hitter.'],
  ['IPL-B-025', 'Will Young', 'B', 'Overseas', 'Batter', 'Right-hand', 'Right-arm off-break', 'Capped', 0.5, 'Solid New Zealand international batter as budget overseas cover.'],

  // ================= SET C — Indian Bowlers (25) =================
  ['IPL-C-001', 'Jasprit Bumrah', 'C', 'Indian', 'Bowler', 'Right-hand', 'Right-arm fast', 'Capped', 2.0, 'Generational all-phase pace spearhead and premier IPL match-winner.'],
  ['IPL-C-002', 'Arshdeep Singh', 'C', 'Indian', 'Bowler', 'Left-hand', 'Left-arm medium-fast', 'Capped', 2.0, 'India premier left-arm T20I pacer with elite powerplay and death skills.'],
  ['IPL-C-003', 'Mohammed Shami', 'C', 'Indian', 'Bowler', 'Right-hand', 'Right-arm fast', 'Capped', 2.0, 'Purple Cap winner and marquee Indian new-ball fast bowler.'],
  ['IPL-C-004', 'Mohammed Siraj', 'C', 'Indian', 'Bowler', 'Right-hand', 'Right-arm fast', 'Capped', 2.0, 'Established Indian international strike bowler across phases.'],
  ['IPL-C-005', 'Bhuvneshwar Kumar', 'C', 'Indian', 'Bowler', 'Right-hand', 'Right-arm medium-fast', 'Capped', 2.0, 'Two-time Purple Cap winner and elite Indian swing/death specialist.'],
  ['IPL-C-006', 'Prasidh Krishna', 'C', 'Indian', 'Bowler', 'Right-hand', 'Right-arm fast-medium', 'Capped', 1.0, 'Established Indian fast bowler with high-bounce IPL strike potential.'],
  ['IPL-C-007', 'Harshit Rana', 'C', 'Indian', 'Bowler', 'Right-hand', 'Right-arm fast-medium', 'Capped', 2.0, 'Title-winning Indian pacer with rapid international and IPL rise.'],
  ['IPL-C-008', 'Avesh Khan', 'C', 'Indian', 'Bowler', 'Right-hand', 'Right-arm fast-medium', 'Capped', 1.0, 'Reliable capped Indian pacer with strong IPL wicket-taking record.'],
  ['IPL-C-009', 'Mukesh Kumar', 'C', 'Indian', 'Bowler', 'Right-hand', 'Right-arm medium-fast', 'Capped', 1.0, 'Capped Indian death-bowling specialist with proven IPL utility.'],
  ['IPL-C-010', 'Khaleel Ahmed', 'C', 'Indian', 'Bowler', 'Right-hand', 'Left-arm fast-medium', 'Capped', 1.0, 'Valuable Indian left-arm new-ball pacer with regular IPL wickets.'],
  ['IPL-C-011', 'T Natarajan', 'C', 'Indian', 'Bowler', 'Left-hand', 'Left-arm medium', 'Capped', 2.0, 'Elite Indian left-arm death-overs yorker specialist with high scarcity.'],
  ['IPL-C-012', 'Harshal Patel', 'C', 'Indian', 'Bowler', 'Right-hand', 'Right-arm medium', 'Capped', 2.0, 'Two-time IPL Purple Cap winner and premier death-overs tactician.'],
  ['IPL-C-013', 'Deepak Chahar', 'C', 'Indian', 'Bowler', 'Right-hand', 'Right-arm medium', 'Capped', 2.0, 'Proven IPL championship powerplay swing specialist with batting utility.'],
  ['IPL-C-014', 'Akash Deep', 'C', 'Indian', 'Bowler', 'Right-hand', 'Right-arm fast-medium', 'Capped', 1.0, 'Capped Indian fast bowler with strong seam movement and IPL experience.'],
  ['IPL-C-015', 'Mayank Yadav', 'C', 'Indian', 'Bowler', 'Right-hand', 'Right-arm fast', 'Capped', 1.0, 'Express 150+ kph Indian pace weapon with rare X-factor appeal.'],
  ['IPL-C-016', 'Sandeep Sharma', 'C', 'Indian', 'Bowler', 'Right-hand', 'Right-arm medium', 'Capped', 1.0, 'Veteran IPL swing and death-overs bankable performer.'],
  ['IPL-C-017', 'Tushar Deshpande', 'C', 'Indian', 'Bowler', 'Left-hand', 'Right-arm medium', 'Capped', 1.0, 'IPL-winning Indian wicket-taker across powerplay and middle overs.'],
  ['IPL-C-018', 'Yash Dayal', 'C', 'Indian', 'Bowler', 'Left-hand', 'Left-arm fast-medium', 'Uncapped', 1.0, 'Proven left-arm IPL quick trusted in high-pressure death overs.'],
  ['IPL-C-019', 'Mohsin Khan', 'C', 'Indian', 'Bowler', 'Left-hand', 'Left-arm medium-fast', 'Uncapped', 1.0, 'Skilled left-arm IPL pacer with strong franchise economy and bounce.'],
  ['IPL-C-020', 'Vaibhav Arora', 'C', 'Indian', 'Bowler', 'Right-hand', 'Right-arm fast-medium', 'Uncapped', 1.0, 'Title-winning IPL powerplay swing bowler with consistent wickets.'],
  ['IPL-C-021', 'Shivam Mavi', 'C', 'Indian', 'Bowler', 'Right-hand', 'Right-arm fast-medium', 'Capped', 0.5, 'Capped pacer rebuilding franchise momentum after injury layoffs.'],
  ['IPL-C-022', 'Umran Malik', 'C', 'Indian', 'Bowler', 'Right-hand', 'Right-arm fast', 'Capped', 1.0, 'High-pace Indian enforcer with prior IPL breakthrough season.'],
  ['IPL-C-023', 'Chetan Sakariya', 'C', 'Indian', 'Bowler', 'Left-hand', 'Left-arm medium-fast', 'Capped', 0.5, 'Left-arm seam backup option with limited recent IPL starts.'],
  ['IPL-C-024', 'Yash Thakur', 'C', 'Indian', 'Bowler', 'Right-hand', 'Right-arm medium-fast', 'Uncapped', 0.5, 'Domestic and rotational IPL pacer offering value pace depth.'],
  ['IPL-C-025', 'Vijaykumar Vyshak', 'C', 'Indian', 'Bowler', 'Right-hand', 'Right-arm medium', 'Uncapped', 0.5, 'Emerging variations pacer suited for squad-building depth.'],

  // ================= SET D — Overseas Bowlers (25) =================
  ['IPL-D-001', 'Pat Cummins', 'D', 'Overseas', 'Bowler', 'Right-hand', 'Right-arm fast', 'Capped', 2.0, 'World-champion captain, marquee fast bowler and clutch performer.'],
  ['IPL-D-002', 'Mitchell Starc', 'D', 'Overseas', 'Bowler', 'Left-hand', 'Left-arm fast', 'Capped', 2.0, 'Marquee left-arm express strike bowler and big-match specialist.'],
  ['IPL-D-003', 'Josh Hazlewood', 'D', 'Overseas', 'Bowler', 'Left-hand', 'Right-arm fast-medium', 'Capped', 2.0, 'Elite Australian all-phase fast bowler with top IPL economy.'],
  ['IPL-D-004', 'Kagiso Rabada', 'D', 'Overseas', 'Bowler', 'Left-hand', 'Right-arm fast', 'Capped', 2.0, 'Purple Cap winner and premier South African strike pacer.'],
  ['IPL-D-005', 'Trent Boult', 'D', 'Overseas', 'Bowler', 'Right-hand', 'Left-arm fast-medium', 'Capped', 2.0, 'Best powerplay left-arm swing bowler in IPL history.'],
  ['IPL-D-006', 'Jofra Archer', 'D', 'Overseas', 'Bowler', 'Right-hand', 'Right-arm fast', 'Capped', 2.0, 'High-velocity MVP-caliber England pacer across all phases.'],
  ['IPL-D-007', 'Matheesha Pathirana', 'D', 'Overseas', 'Bowler', 'Right-hand', 'Right-arm fast', 'Capped', 2.0, 'Premier sling-action death-over wicket-taker with huge IPL value.'],
  ['IPL-D-008', 'Anrich Nortje', 'D', 'Overseas', 'Bowler', 'Right-hand', 'Right-arm fast', 'Capped', 2.0, 'Express 150+ kph South African fast bowler and proven IPL strike threat.'],
  ['IPL-D-009', 'Mustafizur Rahman', 'D', 'Overseas', 'Bowler', 'Left-hand', 'Left-arm fast-medium', 'Capped', 1.0, 'Established left-arm cutter and death-bowling specialist in IPL.'],
  ['IPL-D-010', 'Lockie Ferguson', 'D', 'Overseas', 'Bowler', 'Right-hand', 'Right-arm fast', 'Capped', 2.0, 'High-pace New Zealand strike bowler with proven IPL middle/death impact.'],
  ['IPL-D-011', 'Matt Henry', 'D', 'Overseas', 'Bowler', 'Right-hand', 'Right-arm fast-medium', 'Capped', 1.0, 'Established New Zealand new-ball international strike bowler.'],
  ['IPL-D-012', 'Nathan Ellis', 'D', 'Overseas', 'Bowler', 'Right-hand', 'Right-arm fast-medium', 'Capped', 1.0, 'Reliable Australian T20 death-bowling specialist with IPL starts.'],
  ['IPL-D-013', 'Lungi Ngidi', 'D', 'Overseas', 'Bowler', 'Right-hand', 'Right-arm fast-medium', 'Capped', 1.0, 'Experienced South African international quick with IPL pedigree.'],
  ['IPL-D-014', 'Mark Wood', 'D', 'Overseas', 'Bowler', 'Right-hand', 'Right-arm fast', 'Capped', 2.0, 'Outright 150+ kph England express match-winner.'],
  ['IPL-D-015', 'Gerald Coetzee', 'D', 'Overseas', 'Bowler', 'Right-hand', 'Right-arm fast', 'Capped', 1.0, 'Aggressive young South African fast bowler with IPL wicket impact.'],
  ['IPL-D-016', 'Alzarri Joseph', 'D', 'Overseas', 'Bowler', 'Right-hand', 'Right-arm fast', 'Capped', 1.0, 'Established West Indies strike pacer with IPL six-wicket record.'],
  ['IPL-D-017', 'Kyle Jamieson', 'D', 'Overseas', 'Bowler', 'Right-hand', 'Right-arm fast-medium', 'Capped', 1.0, 'Tall New Zealand bounce bowler with prior IPL franchise demand.'],
  ['IPL-D-018', 'Spencer Johnson', 'D', 'Overseas', 'Bowler', 'Left-hand', 'Left-arm fast', 'Capped', 1.0, 'Left-arm Australian express quick with growing T20 demand.'],
  ['IPL-D-019', 'Xavier Bartlett', 'D', 'Overseas', 'Bowler', 'Right-hand', 'Right-arm fast-medium', 'Capped', 0.5, 'Emerging Australian swing bowler in squad-depth price tier.'],
  ['IPL-D-020', 'Jacob Duffy', 'D', 'Overseas', 'Bowler', 'Right-hand', 'Right-arm fast-medium', 'Capped', 0.5, 'New Zealand international seamer suited for value squad cover.'],
  ['IPL-D-021', 'Nuwan Thushara', 'D', 'Overseas', 'Bowler', 'Right-hand', 'Right-arm medium-fast', 'Capped', 1.0, 'Sling-action Sri Lankan T20 specialist with IPL death-over upside.'],
  ['IPL-D-022', 'Dushmantha Chameera', 'D', 'Overseas', 'Bowler', 'Right-hand', 'Right-arm fast', 'Capped', 0.5, 'Experienced Sri Lankan pacer serving as budget overseas backup.'],
  ['IPL-D-023', 'Fazalhaq Farooqi', 'D', 'Overseas', 'Bowler', 'Right-hand', 'Left-arm fast-medium', 'Capped', 1.0, 'Established Afghanistan left-arm new-ball and T20 World Cup standout.'],
  ['IPL-D-024', 'Reece Topley', 'D', 'Overseas', 'Bowler', 'Right-hand', 'Left-arm fast-medium', 'Capped', 1.0, 'Tall England left-arm swing bowler with multi-season IPL experience.'],
  ['IPL-D-025', 'Adam Milne', 'D', 'Overseas', 'Bowler', 'Right-hand', 'Right-arm fast', 'Capped', 1.0, 'Experienced New Zealand express pacer across global T20 leagues.'],

  // ================= SET E — Indian All-rounders (35) =================
  ['IPL-E-001', 'Hardik Pandya', 'E', 'Indian', 'All-rounder', 'Right-hand', 'Right-arm medium-fast', 'Capped', 2.0, 'India premier pace all-rounder, IPL captain and marquee match-winner.'],
  ['IPL-E-002', 'Ravindra Jadeja', 'E', 'Indian', 'All-rounder', 'Left-hand', 'Slow left-arm orthodox', 'Capped', 2.0, 'Iconic three-dimensional Indian all-rounder and multi-time IPL winner.'],
  ['IPL-E-003', 'Axar Patel', 'E', 'Indian', 'All-rounder', 'Left-hand', 'Slow left-arm orthodox', 'Capped', 2.0, 'Elite Indian spin all-rounder, IPL captain and T20 World Cup hero.'],
  ['IPL-E-004', 'Washington Sundar', 'E', 'Indian', 'All-rounder', 'Left-hand', 'Right-arm off-break', 'Capped', 2.0, 'Versatile Indian powerplay off-spinner and top/middle-order left-hander.'],
  ['IPL-E-005', 'Shivam Dube', 'E', 'Indian', 'All-rounder', 'Left-hand', 'Right-arm medium', 'Capped', 2.0, 'Premier Indian middle-order spin-destroyer with seam-bowling utility.'],
  ['IPL-E-006', 'Nitish Kumar Reddy', 'E', 'Indian', 'All-rounder', 'Right-hand', 'Right-arm medium-fast', 'Capped', 2.0, 'Rare Indian pace-bowling all-rounder with explosive IPL and Test pedigree.'],
  ['IPL-E-007', 'Abhishek Sharma', 'E', 'Indian', 'All-rounder', 'Left-hand', 'Slow left-arm orthodox', 'Capped', 2.0, 'Explosive Indian T20I opener and part-time spin match-winner.'],
  ['IPL-E-008', 'Riyan Parag', 'E', 'Indian', 'All-rounder', 'Right-hand', 'Right-arm leg-break', 'Capped', 2.0, 'Breakout IPL top-run scorer, handy leg-spinner and franchise captain.'],
  ['IPL-E-009', 'Venkatesh Iyer', 'E', 'Indian', 'All-rounder', 'Left-hand', 'Right-arm medium', 'Capped', 2.0, 'Title-winning Indian pace-bowling all-rounder and big-match batter.'],
  ['IPL-E-010', 'Krunal Pandya', 'E', 'Indian', 'All-rounder', 'Left-hand', 'Slow left-arm orthodox', 'Capped', 1.0, 'Veteran IPL championship all-rounder offering economical spin and runs.'],
  ['IPL-E-011', 'Shardul Thakur', 'E', 'Indian', 'All-rounder', 'Right-hand', 'Right-arm medium-fast', 'Capped', 1.0, 'Experienced Indian seam-bowling all-rounder with knack for breakthroughs.'],
  ['IPL-E-012', 'Rahul Tewatia', 'E', 'Indian', 'All-rounder', 'Left-hand', 'Right-arm leg-break', 'Uncapped', 1.0, 'Renowned IPL clutch finisher and leg-spin option despite uncapped tag.'],
  ['IPL-E-013', 'Shahbaz Ahmed', 'E', 'Indian', 'All-rounder', 'Left-hand', 'Slow left-arm orthodox', 'Capped', 1.0, 'Established IPL left-arm spin all-rounder with playoff contributions.'],
  ['IPL-E-014', 'Ramandeep Singh', 'E', 'Indian', 'All-rounder', 'Right-hand', 'Right-arm medium', 'Capped', 1.0, 'Capped Indian finisher and agile fielder from title-winning setup.'],
  ['IPL-E-015', 'Deepak Hooda', 'E', 'Indian', 'All-rounder', 'Right-hand', 'Right-arm off-break', 'Capped', 1.0, 'Experienced Indian middle-order batter with off-spin utility.'],
  ['IPL-E-016', 'Vijay Shankar', 'E', 'Indian', 'All-rounder', 'Right-hand', 'Right-arm medium', 'Capped', 1.0, 'Veteran IPL Indian all-rounder with 1000+ runs and title pedigree.'],
  ['IPL-E-017', 'Harpreet Brar', 'E', 'Indian', 'All-rounder', 'Left-hand', 'Slow left-arm orthodox', 'Uncapped', 1.0, 'Consistent IPL left-arm orthodox spinner and handy lower-order batter.'],
  ['IPL-E-018', 'Naman Dhir', 'E', 'Indian', 'All-rounder', 'Right-hand', 'Right-arm off-break', 'Uncapped', 1.0, 'Promising IPL top/middle-order striker with off-spin balance.'],
  ['IPL-E-019', 'Anshul Kamboj', 'E', 'Indian', 'All-rounder', 'Right-hand', 'Right-arm medium-fast', 'Capped', 1.0, 'Capped seam-bowling all-rounder with strong domestic and IPL rise.'],
  ['IPL-E-020', 'Swapnil Singh', 'E', 'Indian', 'All-rounder', 'Right-hand', 'Slow left-arm orthodox', 'Uncapped', 0.5, 'Value IPL powerplay spinner and lower-order contributor.'],
  ['IPL-E-021', 'Mahipal Lomror', 'E', 'Indian', 'All-rounder', 'Left-hand', 'Slow left-arm orthodox', 'Uncapped', 1.0, 'Established IPL left-handed middle-order hitter with spin option.'],
  ['IPL-E-022', 'Anukul Roy', 'E', 'Indian', 'All-rounder', 'Left-hand', 'Slow left-arm orthodox', 'Uncapped', 0.5, 'Squad-depth left-arm spin all-rounder and elite fielder.'],
  ['IPL-E-023', 'Nishant Sindhu', 'E', 'Indian', 'All-rounder', 'Left-hand', 'Slow left-arm orthodox', 'Uncapped', 0.5, 'Emerging domestic spin all-rounder in value bracket.'],
  ['IPL-E-024', 'Lalit Yadav', 'E', 'Indian', 'All-rounder', 'Right-hand', 'Right-arm off-break', 'Uncapped', 0.5, 'Rotational IPL utility all-rounder providing budget cover.'],
  ['IPL-E-025', 'Tanush Kotian', 'E', 'Indian', 'All-rounder', 'Right-hand', 'Right-arm off-break', 'Uncapped', 0.5, 'Strong domestic off-spin all-rounder entering IPL squad tier.'],
  ['IPL-E-026', 'Shams Mulani', 'E', 'Indian', 'All-rounder', 'Left-hand', 'Slow left-arm orthodox', 'Uncapped', 0.5, 'Proven Mumbai domestic all-rounder at base value tier.'],
  ['IPL-E-027', 'Jalaj Saxena', 'E', 'Indian', 'All-rounder', 'Right-hand', 'Right-arm off-break', 'Uncapped', 0.5, 'Veteran domestic all-rounder providing experienced squad depth.'],
  ['IPL-E-028', 'Arshad Khan', 'E', 'Indian', 'All-rounder', 'Left-hand', 'Left-arm medium', 'Uncapped', 0.5, 'Left-arm pace all-rounder with emerging IPL power-hitting flashes.'],
  ['IPL-E-029', 'Arjun Tendulkar', 'E', 'Indian', 'All-rounder', 'Left-hand', 'Left-arm medium-fast', 'Uncapped', 0.5, 'Left-arm swing bowler and lower-order batter in squad-building tier.'],
  ['IPL-E-030', 'Rajvardhan Hangargekar', 'E', 'Indian', 'All-rounder', 'Right-hand', 'Right-arm fast-medium', 'Uncapped', 0.5, 'Young pace-bowling all-rounder developing IPL readiness.'],
  ['IPL-E-031', 'Rishi Dhawan', 'E', 'Indian', 'All-rounder', 'Right-hand', 'Right-arm medium-fast', 'Capped', 0.5, 'Veteran domestic pace all-rounder in budget squad-filler tier.'],
  ['IPL-E-032', 'Sanvir Singh', 'E', 'Indian', 'All-rounder', 'Right-hand', 'Right-arm medium', 'Uncapped', 0.5, 'Emerging Punjab pace-all-rounder offering squad depth.'],
  ['IPL-E-033', 'Aman Khan', 'E', 'Indian', 'All-rounder', 'Right-hand', 'Right-arm fast-medium', 'Uncapped', 0.5, 'Lower-order hitter and medium-pacer in ₹50 L tier.'],
  ['IPL-E-034', 'Manoj Bhandage', 'E', 'Indian', 'All-rounder', 'Left-hand', 'Right-arm medium', 'Uncapped', 0.5, 'Domestic left-handed pace all-rounder in squad-building tier.'],
  ['IPL-E-035', 'Ajay Mandal', 'E', 'Indian', 'All-rounder', 'Left-hand', 'Slow left-arm orthodox', 'Uncapped', 0.5, 'Domestic spin all-rounder providing economical squad depth.'],

  // ================= SET F — Overseas All-rounders (25) =================
  ['IPL-F-001', 'Cameron Green', 'F', 'Overseas', 'All-rounder', 'Right-hand', 'Right-arm fast-medium', 'Capped', 2.0, 'Marquee Australian pace-bowling all-rounder with IPL century pedigree.'],
  ['IPL-F-002', 'Ben Stokes', 'F', 'Overseas', 'All-rounder', 'Left-hand', 'Right-arm fast-medium', 'Capped', 2.0, 'Premier global all-rounder, England captain and IPL MVP winner.'],
  ['IPL-F-003', 'Sam Curran', 'F', 'Overseas', 'All-rounder', 'Left-hand', 'Left-arm medium-fast', 'Capped', 2.0, 'T20 World Cup Player of the Tournament and left-arm death-bowling AR.'],
  ['IPL-F-004', 'Liam Livingstone', 'F', 'Overseas', 'All-rounder', 'Right-hand', 'Right-arm leg-break / off-break', 'Capped', 2.0, 'Explosive England power-hitter with dual-spin bowling flexibility.'],
  ['IPL-F-005', 'Marcus Stoinis', 'F', 'Overseas', 'All-rounder', 'Right-hand', 'Right-arm medium', 'Capped', 2.0, 'High-impact Australian pace all-rounder and proven IPL match-winner.'],
  ['IPL-F-006', 'Mitchell Marsh', 'F', 'Overseas', 'All-rounder', 'Right-hand', 'Right-arm medium', 'Capped', 2.0, 'Australia T20I captain and destructive top-order pace all-rounder.'],
  ['IPL-F-007', 'Marco Jansen', 'F', 'Overseas', 'All-rounder', 'Right-hand', 'Left-arm fast', 'Capped', 2.0, 'Rare 6ft8 left-arm new-ball strike pacer with genuine lower-order power.'],
  ['IPL-F-008', 'Jason Holder', 'F', 'Overseas', 'All-rounder', 'Right-hand', 'Right-arm medium-fast', 'Capped', 1.0, 'Experienced West Indies seam all-rounder with strong IPL wicket record.'],
  ['IPL-F-009', 'Mitchell Santner', 'F', 'Overseas', 'All-rounder', 'Left-hand', 'Slow left-arm orthodox', 'Capped', 1.0, 'New Zealand white-ball captain and economical left-arm spin all-rounder.'],
  ['IPL-F-010', 'Rachin Ravindra', 'F', 'Overseas', 'All-rounder', 'Left-hand', 'Slow left-arm orthodox', 'Capped', 2.0, 'Elite young New Zealand top-order star and multi-format match-winner.'],
  ['IPL-F-011', 'Glenn Phillips', 'F', 'Overseas', 'All-rounder', 'Right-hand', 'Right-arm off-break', 'Capped', 2.0, 'Explosive middle-order finisher, off-spinner and world-class fielder.'],
  ['IPL-F-012', 'Will Jacks', 'F', 'Overseas', 'All-rounder', 'Right-hand', 'Right-arm off-break', 'Capped', 2.0, 'Dynamic IPL centurion top-order striker with vital off-spin overs.'],
  ['IPL-F-013', 'Romario Shepherd', 'F', 'Overseas', 'All-rounder', 'Right-hand', 'Right-arm fast-medium', 'Capped', 1.0, 'Powerful West Indies death-overs finisher and seam option.'],
  ['IPL-F-014', 'Azmatullah Omarzai', 'F', 'Overseas', 'All-rounder', 'Right-hand', 'Right-arm medium-fast', 'Capped', 1.0, 'ICC ODI Player of the Year and rising Afghanistan pace all-rounder.'],
  ['IPL-F-015', 'Daryl Mitchell', 'F', 'Overseas', 'All-rounder', 'Right-hand', 'Right-arm medium', 'Capped', 1.0, 'Established New Zealand middle-order match-winner against spin and pace.'],
  ['IPL-F-016', 'Sikandar Raza', 'F', 'Overseas', 'All-rounder', 'Right-hand', 'Right-arm off-break', 'Capped', 1.0, 'Veteran T20I match-winner with mystery off-spin and clutch batting.'],
  ['IPL-F-017', 'Jamie Overton', 'F', 'Overseas', 'All-rounder', 'Right-hand', 'Right-arm fast', 'Capped', 1.0, 'Express England fast-bowling all-rounder with lower-order hitting.'],
  ['IPL-F-018', 'Jacob Bethell', 'F', 'Overseas', 'All-rounder', 'Left-hand', 'Slow left-arm orthodox', 'Capped', 1.0, 'High-ceiling young England international all-rounder with IPL buzz.'],
  ['IPL-F-019', 'Matthew Short', 'F', 'Overseas', 'All-rounder', 'Right-hand', 'Right-arm off-break', 'Capped', 0.5, 'Big Bash standout opener and part-time spinner in value overseas tier.'],
  ['IPL-F-020', 'Cooper Connolly', 'F', 'Overseas', 'All-rounder', 'Left-hand', 'Slow left-arm orthodox', 'Capped', 0.5, 'Emerging Australian spin-batting all-rounder for squad depth.'],
  ['IPL-F-021', 'Jack Edwards', 'F', 'Overseas', 'All-rounder', 'Right-hand', 'Right-arm medium', 'Capped', 0.5, 'Developing Australian seam all-rounder in ₹50 L tier.'],
  ['IPL-F-022', 'Wiaan Mulder', 'F', 'Overseas', 'All-rounder', 'Right-hand', 'Right-arm medium', 'Capped', 0.5, 'South African utility seam all-rounder as overseas squad backup.'],
  ['IPL-F-023', 'Michael Bracewell', 'F', 'Overseas', 'All-rounder', 'Left-hand', 'Right-arm off-break', 'Capped', 1.0, 'Established New Zealand spin all-rounder with prior IPL impact.'],
  ['IPL-F-024', 'Dasun Shanaka', 'F', 'Overseas', 'All-rounder', 'Right-hand', 'Right-arm medium', 'Capped', 0.5, 'Former Sri Lanka captain offering experienced backup all-round cover.'],
  ['IPL-F-025', 'Mohammad Nabi', 'F', 'Overseas', 'All-rounder', 'Right-hand', 'Right-arm off-break', 'Capped', 1.0, 'Veteran Afghanistan T20 star with 200+ international appearances.'],

  // ================= SET G — Indian Wicketkeepers (10) =================
  ['IPL-G-001', 'Rishabh Pant', 'G', 'Indian', 'Wicketkeeper', 'Left-hand', null, 'Capped', 2.0, 'Marquee Indian wicketkeeper-captain and generational T20 match-winner.'],
  ['IPL-G-002', 'KL Rahul', 'G', 'Indian', 'Wicketkeeper', 'Right-hand', null, 'Capped', 2.0, 'Premier Indian wicketkeeper-batter, multi-season 600+ run scorer and leader.'],
  ['IPL-G-003', 'Sanju Samson', 'G', 'Indian', 'Wicketkeeper', 'Right-hand', null, 'Capped', 2.0, 'IPL captain, explosive India T20I keeper-opener and marquee draw.'],
  ['IPL-G-004', 'Ishan Kishan', 'G', 'Indian', 'Wicketkeeper', 'Left-hand', null, 'Capped', 2.0, 'Explosive left-handed Indian wicketkeeper-opener with strong IPL pedigree.'],
  ['IPL-G-005', 'Dhruv Jurel', 'G', 'Indian', 'Wicketkeeper', 'Right-hand', null, 'Capped', 1.0, 'Established India wicketkeeper and clutch IPL middle-order finisher.'],
  ['IPL-G-006', 'Jitesh Sharma', 'G', 'Indian', 'Wicketkeeper', 'Right-hand', null, 'Capped', 1.0, 'Capped Indian T20I keeper-finisher with high strike rate in death overs.'],
  ['IPL-G-007', 'Prabhsimran Singh', 'G', 'Indian', 'Wicketkeeper', 'Right-hand', null, 'Uncapped', 1.0, 'Proven IPL centurion opener-keeper with consistent powerplay impact.'],
  ['IPL-G-008', 'Abishek Porel', 'G', 'Indian', 'Wicketkeeper', 'Left-hand', null, 'Uncapped', 1.0, 'Established IPL left-handed keeper-batter with top-order flexibility.'],
  ['IPL-G-009', 'KS Bharat', 'G', 'Indian', 'Wicketkeeper', 'Right-hand', null, 'Capped', 0.5, 'Capped Test keeper offering reliable budget wicketkeeping backup.'],
  ['IPL-G-010', 'Anuj Rawat', 'G', 'Indian', 'Wicketkeeper', 'Left-hand', null, 'Uncapped', 0.5, 'Backup left-handed Indian wicketkeeper-batter in value tier.'],

  // ================= SET H — Overseas Wicketkeepers (10) =================
  ['IPL-H-001', 'Jos Buttler', 'H', 'Overseas', 'Wicketkeeper', 'Right-hand', null, 'Capped', 2.0, 'All-time great IPL wicketkeeper-opener, Orange Cap winner and England icon.'],
  ['IPL-H-002', 'Heinrich Klaasen', 'H', 'Overseas', 'Wicketkeeper', 'Right-hand', null, 'Capped', 2.0, 'Most destructive spin-hitting wicketkeeper-batter in world T20 cricket.'],
  ['IPL-H-003', 'Nicholas Pooran', 'H', 'Overseas', 'Wicketkeeper', 'Left-hand', null, 'Capped', 2.0, 'Premier left-handed overseas keeper-finisher and six-hitting powerhouse.'],
  ['IPL-H-004', 'Quinton de Kock', 'H', 'Overseas', 'Wicketkeeper', 'Left-hand', null, 'Capped', 2.0, 'Two-time IPL winner and proven 3000+ run left-handed keeper-opener.'],
  ['IPL-H-005', 'Phil Salt', 'H', 'Overseas', 'Wicketkeeper', 'Right-hand', null, 'Capped', 2.0, 'Championship-winning explosive England powerplay wicketkeeper-opener.'],
  ['IPL-H-006', 'Josh Inglis', 'H', 'Overseas', 'Wicketkeeper', 'Right-hand', null, 'Capped', 1.0, 'Established Australia white-ball wicketkeeper with T20I century pedigree.'],
  ['IPL-H-007', 'Ryan Rickelton', 'H', 'Overseas', 'Wicketkeeper', 'Left-hand', null, 'Capped', 1.0, 'In-form South African left-handed keeper-opener with high IPL appeal.'],
  ['IPL-H-008', 'Rahmanullah Gurbaz', 'H', 'Overseas', 'Wicketkeeper', 'Right-hand', null, 'Capped', 1.0, 'Title-winning IPL keeper-opener and Afghanistan white-ball star.'],
  ['IPL-H-009', 'Finn Allen', 'H', 'Overseas', 'Wicketkeeper', 'Right-hand', null, 'Capped', 1.0, 'Ultra-aggressive New Zealand T20I powerplay keeper-batter.'],
  ['IPL-H-010', 'Tim Seifert', 'H', 'Overseas', 'Wicketkeeper', 'Right-hand', null, 'Capped', 0.5, 'Experienced New Zealand T20 keeper serving as value overseas cover.'],

  // ================= SET I — Indian Spinners (30) =================
  ['IPL-I-001', 'Kuldeep Yadav', 'I', 'Indian', 'Spinner', 'Left-hand', 'Left-arm wrist-spin', 'Capped', 2.0, 'India premier left-arm wrist-spinner and rare middle-over wicket-taker.'],
  ['IPL-I-002', 'Varun Chakaravarthy', 'I', 'Indian', 'Spinner', 'Right-hand', 'Right-arm leg-break', 'Capped', 2.0, 'Elite IPL mystery spinner, championship winner and India T20I spearhead.'],
  ['IPL-I-003', 'Yuzvendra Chahal', 'I', 'Indian', 'Spinner', 'Right-hand', 'Right-arm leg-break', 'Capped', 2.0, 'All-time highest IPL wicket-taker and marquee leg-spin match-winner.'],
  ['IPL-I-004', 'Ravi Bishnoi', 'I', 'Indian', 'Spinner', 'Right-hand', 'Right-arm leg-break', 'Capped', 2.0, 'Top-ranked Indian T20I leg-spinner with proven IPL consistency.'],
  ['IPL-I-005', 'Rahul Chahar', 'I', 'Indian', 'Spinner', 'Right-hand', 'Right-arm leg-break', 'Capped', 1.0, 'Two-time IPL champion leg-spinner with strong middle-overs experience.'],
  ['IPL-I-006', 'R Sai Kishore', 'I', 'Indian', 'Spinner', 'Left-hand', 'Slow left-arm orthodox', 'Capped', 1.0, 'Capped Indian left-arm spinner and domestic white-ball leader.'],
  ['IPL-I-007', 'Suyash Sharma', 'I', 'Indian', 'Spinner', 'Right-hand', 'Right-arm leg-break', 'Uncapped', 1.0, 'High-impact uncapped IPL wrist-spinner with proven franchise wickets.'],
  ['IPL-I-008', 'Digvesh Rathi', 'I', 'Indian', 'Spinner', 'Right-hand', 'Right-arm leg-break', 'Uncapped', 1.0, 'Standout breakout Indian wrist-spinner generating strong auction demand.'],
  ['IPL-I-009', 'Mayank Markande', 'I', 'Indian', 'Spinner', 'Right-hand', 'Right-arm leg-break', 'Capped', 1.0, 'Experienced IPL leg-spinner with established franchise track record.'],
  ['IPL-I-010', 'Shreyas Gopal', 'I', 'Indian', 'Spinner', 'Right-hand', 'Right-arm leg-break', 'Uncapped', 1.0, 'Proven IPL hat-trick leg-spinner with strong domestic all-round numbers.'],
  ['IPL-I-011', 'Karn Sharma', 'I', 'Indian', 'Spinner', 'Left-hand', 'Right-arm leg-break', 'Capped', 1.0, 'Veteran multi-title IPL leg-spinner with big-match experience.'],
  ['IPL-I-012', 'Jayant Yadav', 'I', 'Indian', 'Spinner', 'Right-hand', 'Right-arm off-break', 'Capped', 0.5, 'Capped off-spinner serving primarily as experienced squad cover.'],
  ['IPL-I-013', 'Manimaran Siddharth', 'I', 'Indian', 'Spinner', 'Right-hand', 'Slow left-arm orthodox', 'Uncapped', 0.5, 'Emerging powerplay left-arm spinner in squad-depth bracket.'],
  ['IPL-I-014', 'Kumar Kartikeya', 'I', 'Indian', 'Spinner', 'Right-hand', 'Slow left-arm orthodox', 'Uncapped', 0.5, 'Utility IPL left-arm spinner offering economical backup depth.'],
  ['IPL-I-015', 'Mayank Dagar', 'I', 'Indian', 'Spinner', 'Right-hand', 'Slow left-arm orthodox', 'Uncapped', 0.5, 'Domestic left-arm spinner with rotational IPL experience.'],
  ['IPL-I-016', 'Murugan Ashwin', 'I', 'Indian', 'Spinner', 'Right-hand', 'Right-arm leg-break', 'Uncapped', 0.5, 'Experienced domestic leg-spinner in budget squad-building tier.'],
  ['IPL-I-017', 'Prashant Solanki', 'I', 'Indian', 'Spinner', 'Right-hand', 'Right-arm leg-break', 'Uncapped', 0.5, 'Mumbai leg-spinner with limited IPL outings.'],
  ['IPL-I-018', 'Pravin Dubey', 'I', 'Indian', 'Spinner', 'Right-hand', 'Right-arm leg-break', 'Uncapped', 0.5, 'Domestic leg-spinner offering budget spin depth.'],
  ['IPL-I-019', 'Manav Suthar', 'I', 'Indian', 'Spinner', 'Left-hand', 'Slow left-arm orthodox', 'Uncapped', 0.5, 'Emerging Rajasthan left-arm spinner in squad-building tier.'],
  ['IPL-I-020', 'Saurabh Kumar', 'I', 'Indian', 'Spinner', 'Left-hand', 'Slow left-arm orthodox', 'Uncapped', 0.5, 'Domestic left-arm orthodox spinner at ₹50 L value tier.'],
  ['IPL-I-021', 'Zeeshan Ansari', 'I', 'Indian', 'Spinner', 'Right-hand', 'Right-arm leg-break', 'Uncapped', 0.5, 'Young Uttar Pradesh leg-spinner entering IPL pool.'],
  ['IPL-I-022', 'Vipraj Nigam', 'I', 'Indian', 'Spinner', 'Right-hand', 'Right-arm leg-break', 'Uncapped', 0.5, 'Emerging leg-spinner with handy lower-order batting in ₹50 L tier.'],
  ['IPL-I-023', 'Harsh Dubey', 'I', 'Indian', 'Spinner', 'Left-hand', 'Slow left-arm orthodox', 'Uncapped', 0.5, 'Record domestic wicket-taker entering early IPL auction pool.'],
  ['IPL-I-024', 'Hrithik Shokeen', 'I', 'Indian', 'Spinner', 'Right-hand', 'Right-arm off-break', 'Uncapped', 0.5, 'Domestic off-spinner with prior rotational IPL appearances.'],
  ['IPL-I-025', 'KC Cariappa', 'I', 'Indian', 'Spinner', 'Right-hand', 'Right-arm leg-break', 'Uncapped', 0.5, 'Mystery domestic spinner providing budget squad variety.'],
  ['IPL-I-026', 'Raghu Sharma', 'I', 'Indian', 'Spinner', 'Right-hand', 'Right-arm leg-break', 'Uncapped', 0.5, 'Domestic leg-spinner in squad-building tier.'],
  ['IPL-I-027', 'Tanay Thyagarajan', 'I', 'Indian', 'Spinner', 'Left-hand', 'Slow left-arm orthodox', 'Uncapped', 0.5, 'Hyderabad left-arm spinner offering domestic squad depth.'],
  ['IPL-I-028', 'Dharmendrasinh Jadeja', 'I', 'Indian', 'Spinner', 'Left-hand', 'Slow left-arm orthodox', 'Uncapped', 0.5, 'Veteran Saurashtra left-arm spinner in value tier.'],
  ['IPL-I-029', 'Pulkit Narang', 'I', 'Indian', 'Spinner', 'Right-hand', 'Right-arm off-break', 'Uncapped', 0.5, 'Domestic off-spinner providing budget roster cover.'],
  ['IPL-I-030', 'Aditya Sarwate', 'I', 'Indian', 'Spinner', 'Right-hand', 'Slow left-arm orthodox', 'Uncapped', 0.5, 'Experienced domestic left-arm spinner in ₹50 L tier.'],

  // ================= SET J — Overseas Spinners (20) =================
  ['IPL-J-001', 'Rashid Khan', 'J', 'Overseas', 'Spinner', 'Right-hand', 'Right-arm leg-break', 'Capped', 2.0, 'Premier T20 spinner on the planet and generational IPL match-winner.'],
  ['IPL-J-002', 'Sunil Narine', 'J', 'Overseas', 'Spinner', 'Left-hand', 'Right-arm off-break', 'Capped', 2.0, 'Multi-time IPL MVP, mystery spin icon and explosive opener.'],
  ['IPL-J-003', 'Noor Ahmad', 'J', 'Overseas', 'Spinner', 'Right-hand', 'Left-arm wrist-spin', 'Capped', 2.0, 'Elite young left-arm wrist-spinner with huge IPL wicket-taking appeal.'],
  ['IPL-J-004', 'Wanindu Hasaranga', 'J', 'Overseas', 'Spinner', 'Right-hand', 'Right-arm leg-break', 'Capped', 2.0, '26-wicket IPL season star and world-class T20 leg-spinner.'],
  ['IPL-J-005', 'Adam Zampa', 'J', 'Overseas', 'Spinner', 'Right-hand', 'Right-arm leg-break', 'Capped', 2.0, 'Australia premier white-ball leg-spinner and proven IPL strike bowler.'],
  ['IPL-J-006', 'Adil Rashid', 'J', 'Overseas', 'Spinner', 'Right-hand', 'Right-arm leg-break', 'Capped', 1.0, 'World-champion England leg-spinner with vast T20I pedigree.'],
  ['IPL-J-007', 'Maheesh Theekshana', 'J', 'Overseas', 'Spinner', 'Right-hand', 'Right-arm off-break', 'Capped', 2.0, 'Title-winning IPL powerplay mystery spinner with elite economy.'],
  ['IPL-J-008', 'Akeal Hosein', 'J', 'Overseas', 'Spinner', 'Left-hand', 'Slow left-arm orthodox', 'Capped', 1.0, 'Established West Indies powerplay left-arm spinner across T20 leagues.'],
  ['IPL-J-009', 'Allah Ghazanfar', 'J', 'Overseas', 'Spinner', 'Right-hand', 'Right-arm off-break', 'Capped', 1.0, 'High-demand young Afghanistan mystery spinner with strong IPL interest.'],
  ['IPL-J-010', 'Mujeeb Ur Rahman', 'J', 'Overseas', 'Spinner', 'Right-hand', 'Right-arm off-break', 'Capped', 1.0, 'Established Afghanistan powerplay mystery spinner with IPL pedigree.'],
  ['IPL-J-011', 'Keshav Maharaj', 'J', 'Overseas', 'Spinner', 'Right-hand', 'Slow left-arm orthodox', 'Capped', 1.0, 'South Africa premier international left-arm spinner with IPL experience.'],
  ['IPL-J-012', 'Tabraiz Shamsi', 'J', 'Overseas', 'Spinner', 'Right-hand', 'Left-arm wrist-spin', 'Capped', 1.0, 'Established South Africa left-arm wrist-spinner and T20I wicket-taker.'],
  ['IPL-J-013', 'Gudakesh Motie', 'J', 'Overseas', 'Spinner', 'Left-hand', 'Slow left-arm orthodox', 'Capped', 1.0, 'West Indies frontline white-ball left-arm spinner.'],
  ['IPL-J-014', 'Ish Sodhi', 'J', 'Overseas', 'Spinner', 'Right-hand', 'Right-arm leg-break', 'Capped', 1.0, 'Experienced New Zealand T20I leg-spinner with prior IPL stints.'],
  ['IPL-J-015', 'Rehan Ahmed', 'J', 'Overseas', 'Spinner', 'Right-hand', 'Right-arm leg-break', 'Capped', 0.5, 'Young England leg-spinner developing T20 franchise profile.'],
  ['IPL-J-016', 'Rishad Hossain', 'J', 'Overseas', 'Spinner', 'Right-hand', 'Right-arm leg-break', 'Capped', 0.5, 'Emerging Bangladesh T20I leg-spinner in value tier.'],
  ['IPL-J-017', 'Vijayakanth Viyaskanth', 'J', 'Overseas', 'Spinner', 'Right-hand', 'Right-arm leg-break', 'Capped', 0.5, 'Sri Lankan leg-spinner providing budget overseas spin cover.'],
  ['IPL-J-018', 'Waqar Salamkheil', 'J', 'Overseas', 'Spinner', 'Right-hand', 'Left-arm wrist-spin', 'Capped', 0.5, 'T20 league wrist-spinner suited as value overseas depth.'],
  ['IPL-J-019', 'Jeffrey Vandersay', 'J', 'Overseas', 'Spinner', 'Right-hand', 'Right-arm leg-break', 'Capped', 0.5, 'Sri Lankan international leg-spinner in ₹50 L tier.'],
  ['IPL-J-020', 'Dunith Wellalage', 'J', 'Overseas', 'Spinner', 'Left-hand', 'Slow left-arm orthodox', 'Capped', 1.0, 'Talented Sri Lankan left-arm spinner with strong international impact.'],

  // ================= SET K — Indian A Batters (20) =================
  ['IPL-K-001', 'Ayush Mhatre', 'K', 'Indian', 'Batter', 'Right-hand', 'Right-arm off-break', 'Uncapped', 1.0, 'High-profile young India U19/Mumbai opener with strong IPL breakthrough appeal.'],
  ['IPL-K-002', 'Musheer Khan', 'K', 'Indian', 'Batter', 'Right-hand', 'Slow left-arm orthodox', 'Uncapped', 1.0, 'High-recognition domestic & U19 World Cup star batter with spin utility.'],
  ['IPL-K-003', 'Yash Dhull', 'K', 'Indian', 'Batter', 'Right-hand', 'Right-arm off-break', 'Uncapped', 0.5, 'U19 World Cup-winning captain rebuilding franchise value in emerging tier.'],
  ['IPL-K-004', 'Shaik Rasheed', 'K', 'Indian', 'Batter', 'Right-hand', 'Right-arm leg-break', 'Uncapped', 0.5, 'Emerging Andhra top-order prospect in squad-building tier.'],
  ['IPL-K-005', 'Swastik Chikara', 'K', 'Indian', 'Batter', 'Right-hand', 'Right-arm off-break', 'Uncapped', 0.5, 'Aggressive UP T20 top-order prospect in ₹50 L tier.'],
  ['IPL-K-006', 'Aniket Verma', 'K', 'Indian', 'Batter', 'Right-hand', null, 'Uncapped', 1.0, 'Explosive breakout IPL middle-order six-hitter earning ₹1 Cr recognition.'],
  ['IPL-K-007', 'Andre Siddarth', 'K', 'Indian', 'Batter', 'Right-hand', 'Right-arm off-break', 'Uncapped', 0.5, 'Promising Tamil Nadu young batter in emerging Indian A tier.'],
  ['IPL-K-008', 'Harnoor Singh', 'K', 'Indian', 'Batter', 'Left-hand', null, 'Uncapped', 0.5, 'Left-handed domestic top-order batter for squad depth.'],
  ['IPL-K-009', 'Smaran Ravichandran', 'K', 'Indian', 'Batter', 'Left-hand', null, 'Uncapped', 0.5, 'In-form Karnataka left-hand middle-order prospect at ₹50 L base.'],
  ['IPL-K-010', 'Danish Malewar', 'K', 'Indian', 'Batter', 'Right-hand', 'Right-arm leg-break', 'Uncapped', 0.5, 'Emerging Vidarbha top-order batter in ₹50 L tier.'],
  ['IPL-K-011', 'Akshat Raghuwanshi', 'K', 'Indian', 'Batter', 'Right-hand', null, 'Uncapped', 0.5, 'Developing Madhya Pradesh batter in emerging squad tier.'],
  ['IPL-K-012', 'Sarthak Ranjan', 'K', 'Indian', 'Batter', 'Right-hand', null, 'Uncapped', 0.5, 'Domestic top-order squad option at ₹50 L base price.'],
  ['IPL-K-013', 'Aman Rao Perala', 'K', 'Indian', 'Batter', 'Right-hand', null, 'Uncapped', 0.5, 'Emerging domestic batter in ₹50 L developmental tier.'],
  ['IPL-K-014', 'Sahil Parakh', 'K', 'Indian', 'Batter', 'Left-hand', null, 'Uncapped', 0.5, 'Young Maharashtra left-handed batting prospect at ₹50 L.'],
  ['IPL-K-015', 'Pyla Avinash', 'K', 'Indian', 'Batter', 'Right-hand', null, 'Uncapped', 0.5, 'Emerging Andhra power-hitter in squad-building tier.'],
  ['IPL-K-016', 'Aarya Desai', 'K', 'Indian', 'Batter', 'Left-hand', 'Right-arm off-break', 'Uncapped', 0.5, 'Gujarat left-handed top-order prospect at ₹50 L base.'],
  ['IPL-K-017', 'Salman Nizar', 'K', 'Indian', 'Batter', 'Left-hand', 'Right-arm off-break', 'Uncapped', 0.5, 'Kerala middle-order left-hand batter in value tier.'],
  ['IPL-K-018', 'Vihaan Malhotra', 'K', 'Indian', 'Batter', 'Left-hand', 'Right-arm off-break', 'Uncapped', 0.5, 'Young India U19 left-handed batting prospect at ₹50 L.'],
  ['IPL-K-019', 'Rohan Kunnummal', 'K', 'Indian', 'Batter', 'Right-hand', null, 'Uncapped', 0.5, 'Aggressive Kerala domestic opener in ₹50 L tier.'],
  ['IPL-K-020', 'Yash Rathod', 'K', 'Indian', 'Batter', 'Left-hand', 'Right-arm off-break', 'Uncapped', 0.5, 'Consistent Vidarbha left-hand batter in value squad tier.'],

  // ================= SET L — Indian A Bowlers (10) =================
  ['IPL-L-001', 'Mukesh Choudhary', 'L', 'Indian', 'Bowler', 'Left-hand', 'Left-arm medium', 'Uncapped', 1.0, 'Proven IPL powerplay left-arm swing bowler with 16-wicket debut season.'],
  ['IPL-L-002', 'Rasikh Salam', 'L', 'Indian', 'Bowler', 'Right-hand', 'Right-arm medium-fast', 'Uncapped', 1.0, 'Established IPL death-overs specialist attracting strong franchise demand.'],
  ['IPL-L-003', 'Auqib Nabi', 'L', 'Indian', 'Bowler', 'Right-hand', 'Right-arm medium-fast', 'Uncapped', 0.5, 'Emerging Jammu & Kashmir domestic seam spearhead at ₹50 L.'],
  ['IPL-L-004', 'Gurjapneet Singh', 'L', 'Indian', 'Bowler', 'Right-hand', 'Left-arm medium-fast', 'Uncapped', 0.5, 'Tall Tamil Nadu left-arm seamer in emerging ₹50 L tier.'],
  ['IPL-L-005', 'Kartik Tyagi', 'L', 'Indian', 'Bowler', 'Right-hand', 'Right-arm fast', 'Uncapped', 1.0, 'High-pace IPL death-bowling talent with memorable last-over heroics.'],
  ['IPL-L-006', 'Prince Yadav', 'L', 'Indian', 'Bowler', 'Right-hand', 'Right-arm medium-fast', 'Uncapped', 0.5, 'Emerging Delhi domestic fast bowler in ₹50 L tier.'],
  ['IPL-L-007', 'Naman Tiwari', 'L', 'Indian', 'Bowler', 'Right-hand', 'Left-arm medium-fast', 'Uncapped', 0.5, 'U19 World Cup left-arm pace prospect at ₹50 L base.'],
  ['IPL-L-008', 'Ashok Sharma', 'L', 'Indian', 'Bowler', 'Right-hand', 'Right-arm medium-fast', 'Uncapped', 0.5, 'Young Rajasthan fast bowler offering squad pace depth.'],
  ['IPL-L-009', 'Sushant Mishra', 'L', 'Indian', 'Bowler', 'Left-hand', 'Left-arm medium-fast', 'Uncapped', 0.5, 'Left-arm pace prospect from Jharkhand in ₹50 L tier.'],
  ['IPL-L-010', 'Mangesh Yadav', 'L', 'Indian', 'Bowler', 'Left-hand', 'Left-arm medium-fast', 'Uncapped', 0.5, 'Developing left-arm seamer in emerging Indian A tier.'],

  // ================= SET M — Indian A Spinners (10) =================
  ['IPL-M-001', 'Vignesh Puthur', 'M', 'Indian', 'Spinner', 'Right-hand', 'Left-arm wrist-spin', 'Uncapped', 1.0, 'High-profile breakout IPL left-arm wrist-spinner with rare bowling profile.'],
  ['IPL-M-002', 'Vicky Ostwal', 'M', 'Indian', 'Spinner', 'Right-hand', 'Slow left-arm orthodox', 'Uncapped', 0.5, 'U19 World Cup standout left-arm spinner in emerging ₹50 L tier.'],
  ['IPL-M-003', 'Mohit Rathee', 'M', 'Indian', 'Spinner', 'Right-hand', 'Right-arm leg-break', 'Uncapped', 0.5, 'Domestic leg-spinner with squad-building depth utility.'],
  ['IPL-M-004', 'Himanshu Sharma', 'M', 'Indian', 'Spinner', 'Right-hand', 'Right-arm leg-break', 'Uncapped', 0.5, 'Emerging wrist-spinner providing budget spin depth.'],
  ['IPL-M-005', 'Krains Fuletra', 'M', 'Indian', 'Spinner', 'Right-hand', 'Left-arm wrist-spin', 'Uncapped', 0.5, 'Developing Saurashtra left-arm wrist-spinner at ₹50 L.'],
  ['IPL-M-006', 'Yash Raj Punja', 'M', 'Indian', 'Spinner', 'Right-hand', 'Right-arm leg-break', 'Uncapped', 0.5, 'Young domestic leg-spin prospect in ₹50 L tier.'],
  ['IPL-M-007', 'Amit Kumar', 'M', 'Indian', 'Spinner', '—', 'Right-arm leg-break', 'Uncapped', 0.5, 'Emerging leg-spin squad option in ₹50 L tier (source batting style: —).'],
  ['IPL-M-008', 'Vishal Nishad', 'M', 'Indian', 'Spinner', 'Right-hand', 'Right-arm leg-break', 'Uncapped', 0.5, 'Developing domestic leg-spinner in ₹50 L value bracket.'],
  ['IPL-M-009', 'Satvik Deswal', 'M', 'Indian', 'Spinner', 'Right-hand', 'Right-arm off-break', 'Uncapped', 0.5, 'Emerging off-spin prospect in Indian A value tier.'],
  ['IPL-M-010', 'Izaz Sawariya', 'M', 'Indian', 'Spinner', '—', 'Right-arm leg-break', 'Uncapped', 0.5, 'Developing Rajasthan leg-spinner in ₹50 L tier (source batting style: —).'],

  // ================= SET N — Indian A All-rounders (10) =================
  ['IPL-N-001', 'Prashant Veer', 'N', 'Indian', 'All-rounder', 'Left-hand', 'Slow left-arm orthodox', 'Uncapped', 0.5, 'Emerging UP spin all-rounder in ₹50 L squad-building tier.'],
  ['IPL-N-002', 'Suryansh Shedge', 'N', 'Indian', 'All-rounder', 'Right-hand', 'Right-arm medium-fast', 'Uncapped', 1.0, 'Explosive SMAT-winning Mumbai pace-bowling all-rounder with high IPL buzz.'],
  ['IPL-N-003', 'Arshin Kulkarni', 'N', 'Indian', 'All-rounder', 'Right-hand', 'Right-arm medium', 'Uncapped', 1.0, 'High-profile U19 pace-bowling all-rounder with top-order power.'],
  ['IPL-N-004', 'Kanishk Chouhan', 'N', 'Indian', 'All-rounder', 'Right-hand', 'Right-arm off-break', 'Uncapped', 0.5, 'Emerging spin all-rounder in ₹50 L tier.'],
  ['IPL-N-005', 'Atharva Ankolekar', 'N', 'Indian', 'All-rounder', 'Left-hand', 'Slow left-arm orthodox', 'Uncapped', 0.5, 'Mumbai left-arm spin all-rounder in budget squad tier.'],
  ['IPL-N-006', 'Madhav Tiwari', 'N', 'Indian', 'All-rounder', 'Right-hand', 'Right-arm medium', 'Uncapped', 0.5, 'Developing MP pace-all-rounder at ₹50 L base.'],
  ['IPL-N-007', 'Ramakrishna Ghosh', 'N', 'Indian', 'All-rounder', 'Right-hand', 'Right-arm medium-fast', 'Uncapped', 0.5, 'Maharashtra seam-bowling all-rounder in ₹50 L tier.'],
  ['IPL-N-008', 'Shivang Kumar', 'N', 'Indian', 'All-rounder', 'Left-hand', 'Left-arm wrist-spin', 'Uncapped', 0.5, 'Left-arm wrist-spin all-rounder offering rare squad depth at ₹50 L.'],
  ['IPL-N-009', 'Mayank Rawat', 'N', 'Indian', 'All-rounder', 'Right-hand', 'Right-arm off-break', 'Uncapped', 0.5, 'Delhi domestic all-rounder in ₹50 L value tier.'],
  ['IPL-N-010', 'Tripurana Vijay', 'N', 'Indian', 'All-rounder', 'Right-hand', 'Right-arm off-break', 'Uncapped', 0.5, 'Andhra off-spin all-rounder in ₹50 L emerging tier.'],

  // ================= SET P — Indian A Wicketkeepers (10) =================
  ['IPL-P-001', 'Kartik Sharma', 'P', 'Indian', 'Wicketkeeper', 'Right-hand', null, 'Uncapped', 0.5, 'Young Rajasthan wicketkeeper-batter in ₹50 L developmental tier.'],
  ['IPL-P-002', 'Mukul Choudhary', 'P', 'Indian', 'Wicketkeeper', 'Right-hand', null, 'Uncapped', 0.5, 'Emerging domestic wicketkeeper-batter at ₹50 L base.'],
  ['IPL-P-003', 'Kumar Kushagra', 'P', 'Indian', 'Wicketkeeper', 'Right-hand', null, 'Uncapped', 1.0, 'High-profile young Jharkhand wicketkeeper with strong IPL franchise interest.'],
  ['IPL-P-004', 'Urvil Patel', 'P', 'Indian', 'Wicketkeeper', 'Right-hand', null, 'Uncapped', 1.0, 'Record-breaking domestic T20 centurion wicketkeeper-opener with IPL impact.'],
  ['IPL-P-005', 'Robin Minz', 'P', 'Indian', 'Wicketkeeper', 'Left-hand', null, 'Uncapped', 1.0, 'Explosive left-handed Jharkhand keeper-finisher with notable auction appeal.'],
  ['IPL-P-006', 'Tejasvi Dahiya', 'P', 'Indian', 'Wicketkeeper', 'Right-hand', null, 'Uncapped', 0.5, 'Emerging Delhi wicketkeeper-batter in ₹50 L squad tier.'],
  ['IPL-P-007', 'Salil Arora', 'P', 'Indian', 'Wicketkeeper', 'Right-hand', null, 'Uncapped', 0.5, 'Domestic wicketkeeper-batter offering value squad cover.'],
  ['IPL-P-008', 'Vansh Bedi', 'P', 'Indian', 'Wicketkeeper', 'Right-hand', null, 'Uncapped', 0.5, 'Delhi T20 power-hitting keeper prospect in ₹50 L tier.'],
  ['IPL-P-009', 'Luvnith Sisodia', 'P', 'Indian', 'Wicketkeeper', 'Left-hand', null, 'Uncapped', 0.5, 'Left-handed Karnataka keeper-batter in ₹50 L value tier.'],
  ['IPL-P-010', 'Vishnu Vinod', 'P', 'Indian', 'Wicketkeeper', 'Right-hand', null, 'Uncapped', 0.5, 'Experienced domestic white-ball keeper-hitter as budget backup.'],
];

export function buildOfficialCatalog(): OfficialSeedPlayer[] {
  const seenCodes = new Set<string>();
  const seenNames = new Set<string>();
  const setCounts: Record<string, number> = {};

  const result: OfficialSeedPlayer[] = OFFICIAL_ROWS.map((row) => {
    const [
      playerCode,
      fullName,
      setCode,
      nationality,
      primaryRole,
      battingStyle,
      bowlingStyle,
      cappedStatus,
      basePrice,
      pricingReason,
    ] = row;

    if (seenCodes.has(playerCode)) {
      throw new Error(`Duplicate playerCode detected: ${playerCode}`);
    }
    seenCodes.add(playerCode);

    const normName = fullName.trim().toLowerCase().replace(/\s+/g, ' ');
    if (seenNames.has(normName)) {
      throw new Error(`Duplicate fullName detected: ${fullName}`);
    }
    seenNames.add(normName);

    const setMeta = getSetMeta(setCode);
    if (!setMeta || setMeta.playerTier === 'Dynamic') {
      throw new Error(`Invalid main-pool setCode "${setCode}" for ${playerCode}`);
    }
    if (setMeta.primaryRole !== primaryRole) {
      throw new Error(
        `Role mismatch for ${playerCode} (${fullName}): expected ${setMeta.primaryRole}, got ${primaryRole}`
      );
    }

    setCounts[setCode] = (setCounts[setCode] ?? 0) + 1;

    const playerTier = setMeta.playerTier;
    const isOverseas = nationality === 'Overseas';
    const isCapped = cappedStatus === 'Capped';
    const avatarConfig = generateDeterministicAvatarConfig({
      playerCode,
      fullName,
      primaryRole,
      playerTier,
      isOverseas,
      cappedStatus,
    });

    return {
      playerCode,
      fullName,
      setCode,
      setCategory: setMeta.category,
      playerTier,
      nationality,
      isOverseas,
      primaryRole,
      battingStyle,
      bowlingStyle,
      cappedStatus,
      isCapped,
      basePrice,
      basePriceInr: getBasePriceInr(basePrice),
      priceTier: getPriceTierFromBasePrice(basePrice),
      pricingReason,
      avatarId: avatarConfig.avatarId,
      avatarConfig,
      isAvailable: true,
    };
  });

  if (result.length !== 300) {
    throw new Error(`Expected exactly 300 main-pool players, got ${result.length}`);
  }

  for (const code of MAIN_SET_CODES) {
    const meta = getSetMeta(code)!;
    const actual = setCounts[code] ?? 0;
    if (actual !== meta.requiredCount) {
      throw new Error(
        `Set ${code} (${meta.category}) count mismatch: expected ${meta.requiredCount}, got ${actual}`
      );
    }
  }

  // Ensure Set O has 0 players
  if ((setCounts['O'] ?? 0) !== 0) {
    throw new Error('Set O must have 0 initial players.');
  }

  // Ensure Set M only Indian A Spinners and Set P only Indian A Wicketkeepers
  const setMInvalid = result.filter(
    (p) => p.setCode === 'M' && (p.playerTier !== 'Indian A' || p.primaryRole !== 'Spinner')
  );
  if (setMInvalid.length > 0) {
    throw new Error('Set M contains non-Indian A Spinner players.');
  }

  const setPInvalid = result.filter(
    (p) => p.setCode === 'P' && (p.playerTier !== 'Indian A' || p.primaryRole !== 'Wicketkeeper')
  );
  if (setPInvalid.length > 0) {
    throw new Error('Set P contains non-Indian A Wicketkeeper players.');
  }

  return result;
}

const isDirectRun =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.includes('build-official-catalog');

if (isDirectRun) {
  const catalog = buildOfficialCatalog();
  const outPath = path.resolve(process.cwd(), 'src/db/seeds/players.seed.json');
  fs.writeFileSync(outPath, JSON.stringify(catalog, null, 2) + '\n', 'utf8');

  const countsBySet: Record<string, number> = {};
  const countsByPrice: Record<string, number> = {};
  for (const p of catalog) {
    countsBySet[p.setCode] = (countsBySet[p.setCode] ?? 0) + 1;
    countsByPrice[`₹${p.basePrice} Cr`] = (countsByPrice[`₹${p.basePrice} Cr`] ?? 0) + 1;
  }

  console.log('Built official 300-player catalog ->', outPath);
  console.log('Set counts:', countsBySet);
  console.log('Price distribution:', countsByPrice);
  console.log('Sets verified:', OFFICIAL_AUCTION_SETS.map((s) => `${s.code}:${countsBySet[s.code] ?? 0}/${s.requiredCount}`).join(', '));
}
