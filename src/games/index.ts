// Registry of every supported game. The first entry is the default.
import type { GameDefinition } from "../core/types";
import { silverPalace } from "./silverPalace";
import { wuwa } from "./wuwa";

export const GAMES: readonly GameDefinition[] = [wuwa, silverPalace];
