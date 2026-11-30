// Derlemeden sonra çalışır (npm run build).
// dist içindeki sayfalarda bulunan satır içi <script> bloklarının SHA-256 özetlerini hesaplar
// ve dist/_headers dosyasındaki yer tutucunun yerine yazar. Böylece Content-Security-Policy
// yalnızca bu sitenin kendi script'lerine izin verir. Bir script değişince (örneğin link
// sayfasındaki CONFIG) özet bir sonraki derlemede kendiliğinden güncellenir.
import { readFile, writeFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const DIST = fileURLToPath(new URL("../dist/", import.meta.url));
const BASLIKLAR = join(DIST, "_headers");
const YER_TUTUCU = "__CSP_SCRIPT_OZETLERI__";

// Tarayıcının çalıştırdığı türler. Diğerleri (application/ld+json gibi) veri bloğudur, CSP'ye girmez.
const CALISAN_TURLER = new Set(["", "module", "text/javascript", "application/javascript"]);

const ozetler = new Set();
const dosyalar = (await readdir(DIST, { recursive: true })).filter((d) => d.endsWith(".html"));

for (const dosya of dosyalar) {
  const html = await readFile(join(DIST, dosya), "utf8");
  for (const [, oznitelikler, icerik] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    if (/\bsrc\s*=/i.test(oznitelikler)) continue;
    const tur = (oznitelikler.match(/\btype\s*=\s*["']?([^"'\s>]+)/i)?.[1] ?? "").toLowerCase();
    if (!CALISAN_TURLER.has(tur) || !icerik) continue;
    // Tarayıcı satır sonlarını LF'ye çevirip özet alır.
    const metin = icerik.replace(/\r\n?/g, "\n");
    ozetler.add(`'sha256-${createHash("sha256").update(metin, "utf8").digest("base64")}'`);
  }
}

const basliklar = await readFile(BASLIKLAR, "utf8");
if (!basliklar.includes(YER_TUTUCU)) {
  throw new Error(`dist/_headers içinde ${YER_TUTUCU} yok: Content-Security-Policy satırı değişmiş olabilir.`);
}
await writeFile(BASLIKLAR, basliklar.replaceAll(YER_TUTUCU, [...ozetler].sort().join(" ")));
console.log(`CSP: ${dosyalar.length} sayfada ${ozetler.size} satır içi script özeti dist/_headers dosyasına yazıldı.`);
