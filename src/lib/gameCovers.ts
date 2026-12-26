import type { GameKey } from '../types';

import heroStadiumBanner from '../assets/images/hero_stadium_banner_1798107792291.jpg';

import gameBaccaratTable from '../assets/images/game_baccarat_table_1798222258320.jpg';
import gameBlackjackTable from '../assets/images/game_blackjack_table_1798110206103.jpg';
import gameBrickHouseSlot from '../assets/images/game_brick_house_slot_1798110203638.jpg';
import gameCrashJet from '../assets/images/game_crash_jet_1798107792923.jpg';
import gameDiceEmerald from '../assets/images/game_dice_emerald_1798110204210.jpg';
import gameHiloCards from '../assets/images/game_hilo_cards_1798222257537.jpg';
import gameKenoSpheres from '../assets/images/game_keno_spheres_1798222258440.jpg';
import gameLimboRocket from '../assets/images/game_limbo_rocket_1798110203031.jpg';
import gameMinesGem from '../assets/images/game_mines_gem_1798107794600.jpg';
import gamePlinkoBoard from '../assets/images/game_plinko_board_1798110204059.jpg';
import gameRouletteWheel from '../assets/images/game_roulette_wheel_1798110204582.jpg';
import gameScratchGold from '../assets/images/game_scratch_gold_1798222259781.jpg';
import gameTowerDragon from '../assets/images/game_tower_dragon_1798222256690.jpg';
import gameVideopokerRoyal from '../assets/images/game_videopoker_royal_1798222258818.jpg';
import gameWheelCoin from '../assets/images/game_wheel_coin_1798107794799.jpg';

import slotAztecGold from '../assets/images/slot_aztec_gold_1798227057697.jpg';
import slotCrystalRush from '../assets/images/slot_crystal_rush_1798227056006.jpg';
import slotCyberNeon from '../assets/images/slot_cyber_neon_1798227058400.jpg';
import slotKrakenRiches from '../assets/images/slot_kraken_riches_1798227056989.jpg';
import slotSpartanValor from '../assets/images/slot_spartan_valor_1798227057369.jpg';
import slotWolfHowl from '../assets/images/slot_wolf_howl_1798227057321.jpg';

import coverBalloonPop from '../assets/images/cover_balloon_pop_1798289421279.jpg';
import coverBullseyeDarts from '../assets/images/cover_bullseye_darts_1798289388075.jpg';
import coverChickenRoad from '../assets/images/cover_chicken_road_1798289438341.jpg';
import coverCoinStack from '../assets/images/cover_coin_stack_1798289387515.jpg';
import coverCyberLock from '../assets/images/cover_cyber_lock_1798289420226.jpg';
import coverDerbySprint from '../assets/images/cover_derby_sprint_1798289387070.jpg';
import coverDiamondsFive from '../assets/images/cover_diamonds_five_1798289454415.jpg';
import coverDragonGold from '../assets/images/cover_dragon_gold_1798290177668.jpg';
import coverEmeraldOlympus from '../assets/images/cover_emerald_olympus_1798290177818.jpg';
import coverGoldBars from '../assets/images/cover_gold_bars_1798289453223.jpg';
import coverGoldMine from '../assets/images/cover_gold_mine_1798289387728.jpg';
import coverMegaWheel from '../assets/images/cover_mega_wheel_1798289454428.jpg';
import coverMeteorDrop from '../assets/images/cover_meteor_drop_1798289388835.jpg';
import coverNeonBowling from '../assets/images/cover_neon_bowling_1798289386323.jpg';
import coverNeonFruits from '../assets/images/cover_neon_fruits_1798290179571.jpg';
import coverOrbitLadder from '../assets/images/cover_orbit_ladder_1798289421501.jpg';
import coverPenaltyShootout from '../assets/images/cover_penalty_shootout_1798289439711.jpg';
import coverPharaohTomb from '../assets/images/cover_pharaoh_tomb_1798290177764.jpg';
import coverPirateChests from '../assets/images/cover_pirate_chests_1798289421856.jpg';
import coverPrismSpin from '../assets/images/cover_prism_spin_1798289421465.jpg';
import coverPumpBalloon from '../assets/images/cover_pump_balloon_1798289439151.jpg';
import coverRoyalFlip from '../assets/images/cover_royal_flip_1798289438055.jpg';
import coverRoyalWheel from '../assets/images/cover_royal_wheel_1798289423618.jpg';
import coverRpsArena from '../assets/images/cover_rps_arena_1798290179808.jpg';
import coverShellCups from '../assets/images/cover_shell_cups_1798289439513.jpg';
import coverSlideReel from '../assets/images/cover_slide_reel_1798289454453.jpg';
import coverSugarRush from '../assets/images/cover_sugar_rush_1798290178847.jpg';
import coverTripleCrystalDice from '../assets/images/cover_triple_crystal_dice_1798289439713.jpg';
import coverTurboCoinflip from '../assets/images/cover_turbo_coinflip_1798289455101.jpg';
import coverVaultCases from '../assets/images/cover_vault_cases_1798289452298.jpg';

export const HERO_STADIUM_BANNER = heroStadiumBanner;

export const GAME_COVERS: Record<GameKey, string> = {
  brickhouse: gameBrickHouseSlot,
  cases: coverVaultCases,
  dragonspin: coverDragonGold,
  gemslot: coverEmeraldOlympus,
  pharaoh: coverPharaohTomb,
  sweetbomb: coverSugarRush,
  bars: coverGoldBars,
  neonfruits: coverNeonFruits,
  limbo: gameLimboRocket,
  plinko: gamePlinkoBoard,
  pump: coverPumpBalloon,
  chicken: coverChickenRoad,
  coinflip: coverTurboCoinflip,
  keno: gameKenoSpheres,
  videopoker: gameVideopokerRoyal,
  tower: gameTowerDragon,
  mines: gameMinesGem,
  sicbo: coverTripleCrystalDice,
  slide: coverSlideReel,
  scratch: gameScratchGold,
  crash: gameCrashJet,
  diamonds: coverDiamondsFive,
  jackpotwheel: coverMegaWheel,
  threecard: gameVideopokerRoyal,
  roulette: gameRouletteWheel,
  penalty: coverPenaltyShootout,
  dice: gameDiceEmerald,
  hilo: gameHiloCards,
  dragontiger: gameBaccaratTable,
  war: coverRoyalFlip,
  baccarat: gameBaccaratTable,
  cups: coverShellCups,
  blackjack: gameBlackjackTable,
  wheel: gameWheelCoin,
  rockpaper: coverRpsArena,
  wheelofgold: coverRoyalWheel,
  crystalrush: slotCrystalRush,
  aztecgold: slotAztecGold,
  pirateslot: slotKrakenRiches,
  spartans: slotSpartanValor,
  wolfhowl: slotWolfHowl,
  cyberneon: slotCyberNeon,
  rocketladder: coverOrbitLadder,
  goldmine: coverGoldMine,
  numberguess: coverCyberLock,
  balloonpop: coverBalloonPop,
  darts: coverBullseyeDarts,
  coincascade: coverCoinStack,
  luckyseven: coverTripleCrystalDice,
  bowling: coverNeonBowling,
  treasurechest: coverPirateChests,
  colorwheel: coverPrismSpin,
  spacecrash: coverMeteorDrop,
  flipcard: coverRoyalFlip,
  horserace: coverDerbySprint,
};

// Subtle framing & lighting accents so table-family covers look distinct in the grid
export const GAME_COVER_CLASS: Partial<Record<GameKey, string>> = {
  sicbo: 'hue-rotate-[-45deg] saturate-150 scale-110 object-top',
  threecard: 'hue-rotate-[110deg] saturate-125 scale-110 object-right',
  dragontiger: 'hue-rotate-[-130deg] saturate-150 contrast-110 scale-110 object-left',
  war: 'hue-rotate-[165deg] saturate-125 scale-110 object-bottom',
};
