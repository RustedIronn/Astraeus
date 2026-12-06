import fs from "fs";
import readline from "readline";

const files = [
  "gaia.csv"
];

for (const file of files) {
  const outFile = `${file}_clean.csv`;
  const out = fs.createWriteStream(outFile);

  const rl = readline.createInterface({
    input: fs.createReadStream(file),
    crlfDelay: Infinity,
  });

  rl.on("line", (line) => {
    if (!line.startsWith("#")) {
      out.write(line + "\n");   // WRITE WITHOUT STORING
    }
  });

  rl.on("close", () => {
    out.end();
    console.log(`✔ cleaned → ${outFile}`);
  });
}
