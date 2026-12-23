import { allGames } from "../shared/selection.js";

/** The covers of each row of the moving wall. */
export const WALL = [
  [
    "The Last of Us Part II",
    "Tekken 7 Ultimate Edition",
    "Crash Bandicoot N Sane Trilogy",
    "Horizon Forbidden West",
    "Naruto Shippuden Ultimate Ninja Storm 4",
    "Cyberpunk 2077",
    "Minecraft PlayStation 4 Edition",
    "Ghost of Tsushima Directors Cut"
  ],
  [
    "Elden Ring Shadow of The Erdtree Edition",
    "Gran Turismo 7",
    "Dragon Ball Z Kakarot",
    "Resident Evil 4 Remake Deluxe Edition",
    "Hogwarts Legacy",
    "Street Fighter 6",
    "Uncharted 4 A Thiefs End",
    "One Piece Pirate Warriors 4 Ultimate Edition"
  ],
  [
    "Bloodborne Game of the Year Edition",
    "Marvels Spider Man",
    "The Witcher 3 Game of the Year Edition",
    "EA Sports FC 26",
    "God of War Ragnarok Valhalla",
    "(GTA 5)Grand Theft Auto V",
    "It Takes Two",
    "Red Dead Redemption 2"
  ]
];

/** The games with these names. Leaves out those that the admin renamed or deleted. */
export function findGames(names) {
  const games = new Map(allGames().map((game) => [game.name, game]));
  return names.map((name) => games.get(name)).filter(Boolean);
}
