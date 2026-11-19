import fs from "fs";
import readline from "readline";

const files = [
  "gaia_ready.csv",
  "gaia2_ready.csv",
  "gaia3_ready.csv",
  "gaia4_ready.csv",
  "gaia5_ready.csv",
  "gaia6_ready.csv",
  "gaia7_ready.csv",
  "gaia8_ready.csv",
  "gaia9_ready.csv",
  "gaia10_ready.csv",
];

const out = fs.createWriteStream("gaia_merged.csv");

// Write header ONCE
let wroteHeader = false;

async function streamFile(file, index) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: fs.createReadStream(file),
      crlfDelay: Infinity,
    });

    rl.on("line", (line) => {
      if (!wroteHeader) {
        // first file: write header normally
        out.write(line + "\n");
        wroteHeader = true;
      } else {
        // skip header on all other files
        if (line.startsWith("ra,")) return;
        if (line.trim() === "") return;
        out.write(line + "\n");
      }
    });

    rl.on("close", () => {
      console.log(`✔ merged: ${file}`);
      resolve();
    });
  });
}

(async () => {
  for (let i = 0; i < files.length; i++) {
    await streamFile(files[i], i);
  }
  out.end();
  console.log("🔥 FINISHED → gaia_merged.csv");
})();
