import dotenv from "dotenv";
import path from "node:path";

let loaded = false;

export function loadEnv() {
  if (loaded) {
    return;
  }

  dotenv.config({ path: path.resolve(process.cwd(), "../../.env") });
  dotenv.config();
  loaded = true;
}
