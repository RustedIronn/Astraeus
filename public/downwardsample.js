// node >= 16 recommended
import fs from "fs";
import readline from "readline";
import path from "path";

const INPUT = "gaia_merged.csv";       // change if your merged file has a different name
const KEEP = 500000;                   // target number of stars
const OUT_BIN = "gaia_500k.bin";       // binary output (Float32 x,y,z,mag)
const OUT_CSV = "gaia_500k.csv";       // optional CSV (human readable)
const WRITE_CSV = false;               // set to true if you want a CSV copy too

async function countLines(file) {
  let n = 0;
  const rl = readline.createInterface({
    input: fs.createReadStream(file),
    crlfDelay: Infinity
  });
  for await (const _ of rl) n++;
  rl.close();
  return n;
}

function floatToBuffer(f) {
  const buf = Buffer.allocUnsafe(4);
  buf.writeFloatLE(f, 0);
  return buf;
}

(async () => {
  if (!fs.existsSync(INPUT)) {
    console.error("Input not found:", INPUT);
    process.exit(1);
  }

  console.log("Counting lines in", INPUT, "— this may take a moment.");
  const totalLines = await countLines(INPUT);
  console.log("Total lines:", totalLines);

  // Determine header presence and sampling step
  // If file has header line (ra,dec,...), we include it in count; we'll skip it when sampling content.
  // We want KEEP stars (excluding header). Compute step:
  const dataLines = totalLines - 1; // assume 1 header
  const step = Math.max(1, Math.floor(dataLines / KEEP));
  console.log(`Sampling 1 every ${step} lines → approx ${Math.floor(dataLines / step)} stars`);

  // Prepare write streams
  const binFd = fs.openSync(OUT_BIN, "w");
  // We'll write a small header (uint32 = count placeholder) then the float data.
  // Reserve 8 bytes for header: 4 bytes magic + 4 bytes count (we'll overwrite count later)
  const magic = Buffer.from("GDBF"); // Gaia Data Binary Format (custom)
  fs.writeSync(binFd, magic); // 4 bytes
  const zeroCount = Buffer.allocUnsafe(4); zeroCount.writeUInt32LE(0, 0);
  fs.writeSync(binFd, zeroCount); // placeholder for count (will override later)

  const csvOut = WRITE_CSV ? fs.createWriteStream(OUT_CSV) : null;
  if (csvOut) csvOut.write("ra,dec,dist,x,y,z,mag\n");

  // Stream input and pick lines
  const rl = readline.createInterface({
    input: fs.createReadStream(INPUT),
    crlfDelay: Infinity
  });

  let idx = 0;
  let kept = 0;
  let headerParsed = false;
  let headerCols = null;

  console.log("Streaming and packing...");

  for await (const line of rl) {
    if (!headerParsed) {
      // Parse header to find column positions (robust)
      headerCols = line.split(",").map(h => h.trim().toLowerCase());
      headerParsed = true;
      idx++; // header counted
      continue;
    }

    // sample every `step` lines (this is deterministic and fast)
    if ((idx - 1) % step !== 0) { idx++; continue; } // -1 because header consumed

    // parse CSV row (simple split — gaia merged lines don't have quotes)
    const parts = line.split(",");
    // find columns we need
    const ra = parseFloat(parts[headerCols.indexOf("ra")]);
    const dec = parseFloat(parts[headerCols.indexOf("dec")]);
    const dist = parseFloat(parts[headerCols.indexOf("dist")]);
    const x = parseFloat(parts[headerCols.indexOf("x")]);
    const y = parseFloat(parts[headerCols.indexOf("y")]);
    const z = parseFloat(parts[headerCols.indexOf("z")]);
    const mag = parseFloat(parts[headerCols.indexOf("mag")]);

    // validity checks
    if (![x,y,z].every(v => Number.isFinite(v))) { idx++; continue; }
    if (!Number.isFinite(mag)) { idx++; continue; }

    // optional scaling to keep values in useful range for your scene:
    // We do NOT scale here. You can scale in the renderer or modify these multipliers:
    const sx = x; 
    const sy = y;
    const sz = z;
    const sm = mag;

    // write floats LE
    fs.writeSync(binFd, floatToBuffer(sx));
    fs.writeSync(binFd, floatToBuffer(sy));
    fs.writeSync(binFd, floatToBuffer(sz));
    fs.writeSync(binFd, floatToBuffer(sm));

    if (csvOut) csvOut.write(`${ra},${dec},${dist},${sx},${sy},${sz},${sm}\n`);

    kept++;
    if (kept % 10000 === 0) process.stdout.write(`\rPacked ${kept} stars...`);
    idx++;
  }

  // finalize
  // overwrite count at byte offset 4
  const countBuf = Buffer.allocUnsafe(4);
  countBuf.writeUInt32LE(kept, 0);
  fs.writeSync(binFd, countBuf, 0, 4, 4); // position 4

  fs.closeSync(binFd);
  if (csvOut) csvOut.end();

  console.log(`\n✔ Done. Packed ${kept} stars → ${OUT_BIN}`);
  if (csvOut) console.log(`Also saved CSV sample → ${OUT_CSV}`);
})();
