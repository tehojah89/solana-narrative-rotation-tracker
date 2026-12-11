// Curated Solana ecosystem coin list, grouped into narrative sectors.
// IDs are CoinGecko coin IDs, verified against the live API on 2026-12-11.
// Stablecoins and wrapped/bridged assets are deliberately excluded:
// the goal is to track *narrative* rotation between Solana-native sectors,
// not the (dominant, flat) stablecoin float inside the "solana-ecosystem"
// CoinGecko category.
export const SECTORS = [
  {
    id: "l1",
    name: "Solana (L1)",
    blurb: "The base asset itself — the yardstick every sector rotates against.",
    coins: [{ id: "solana", symbol: "SOL", name: "Solana" }],
  },
  {
    id: "defi",
    name: "DeFi",
    blurb: "DEXs, liquid staking, lending and perps built on Solana.",
    coins: [
      { id: "jupiter-exchange-solana", symbol: "JUP", name: "Jupiter" },
      { id: "raydium", symbol: "RAY", name: "Raydium" },
      { id: "orca", symbol: "ORCA", name: "Orca" },
      { id: "jito-governance-token", symbol: "JTO", name: "Jito" },
      { id: "kamino", symbol: "KMNO", name: "Kamino" },
      { id: "drift-protocol", symbol: "DRIFT", name: "Drift" },
      { id: "meteora", symbol: "MET", name: "Meteora" },
      { id: "sanctum", symbol: "CLOUD", name: "Sanctum" },
    ],
  },
  {
    id: "meme",
    name: "Meme",
    blurb: "Community memecoins — the fastest-rotating corner of Solana.",
    coins: [
      { id: "dogwifcoin", symbol: "WIF", name: "dogwifhat" },
      { id: "bonk", symbol: "BONK", name: "Bonk" },
      { id: "popcat", symbol: "POPCAT", name: "Popcat" },
      { id: "gigachad-2", symbol: "GIGA", name: "Gigachad" },
      { id: "ponke", symbol: "PONKE", name: "Ponke" },
      { id: "book-of-meme", symbol: "BOME", name: "Book of Meme" },
    ],
  },
  {
    id: "ai-agents",
    name: "AI Agents",
    blurb: "Agent frameworks and agent-launched tokens on Solana.",
    coins: [
      { id: "elizaos", symbol: "ELIZAOS", name: "ElizaOS" },
      { id: "zerebro", symbol: "ZEREBRO", name: "Zerebro" },
      { id: "griffain", symbol: "GRIFFAIN", name: "Griffain" },
      { id: "goatseus-maximus", symbol: "GOAT", name: "Goatseus Maximus" },
    ],
  },
  {
    id: "depin",
    name: "DePIN",
    blurb: "Decentralised physical infrastructure: compute, storage, wireless.",
    coins: [
      { id: "render-token", symbol: "RENDER", name: "Render" },
      { id: "helium", symbol: "HNT", name: "Helium" },
      { id: "grass", symbol: "GRASS", name: "Grass" },
      { id: "io", symbol: "IO", name: "io.net" },
      { id: "nosana", symbol: "NOS", name: "Nosana" },
    ],
  },
  {
    id: "gaming",
    name: "Gaming",
    blurb: "Games and gaming infrastructure on Solana.",
    coins: [
      { id: "star-atlas", symbol: "ATLAS", name: "Star Atlas" },
      { id: "aurory", symbol: "AURY", name: "Aurory" },
      { id: "stepn", symbol: "GMT", name: "STEPN" },
    ],
  },
  {
    id: "rwa",
    name: "RWA",
    blurb: "Tokenised real-world assets with a Solana presence.",
    coins: [{ id: "ondo-finance", symbol: "ONDO", name: "Ondo Finance" }],
  },
];

export const ALL_COIN_IDS = SECTORS.flatMap((s) => s.coins.map((c) => c.id));
export const COIN_BY_ID = Object.fromEntries(
  SECTORS.flatMap((s) => s.coins.map((c) => [c.id, { ...c, sector: s.id, sectorName: s.name }]))
);
