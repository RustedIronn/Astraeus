import fs from "fs";
import csv from "csv-parser";

const output = fs.createWriteStream("gaia_final.csv");
output.write("ra,dec,dist,x,y,z,mag\n");

fs.createReadStream("gaia_merged.csv")
  .pipe(csv())
  .on("data", (row) => {
    const ra = parseFloat(row.ra);
    const dec = parseFloat(row.dec);
    const par = parseFloat(row.parallax);
    const mag = parseFloat(row.phot_g_mean_mag);

    if (!ra || !dec || !par || par <= 0 || !mag) return;

    const dist = 1000 / par;
    const raRad = ra * Math.PI / 180;
    const decRad = dec * Math.PI / 180;

    const x = dist * Math.cos(decRad) * Math.cos(raRad);
    const y = dist * Math.cos(decRad) * Math.sin(raRad);
    const z = dist * Math.sin(decRad);

    output.write(`${ra},${dec},${dist},${x},${y},${z},${mag}\n`);
  })
  .on("end", () => {
    console.log("✔ XYZ converted → gaia_final.csv");
  });
