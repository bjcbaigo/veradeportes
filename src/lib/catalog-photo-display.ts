import grandCourtWhite from "@/assets/catalog-new-1qmF7W5ZNp2jamhxCh17lUj22gEx7TGaO.webp.asset.json";
import grandCourtBlack from "@/assets/catalog-new-1kV5bRKtZi1r2NINfsWnTWFlYA7vhj11m.webp.asset.json";
import duramoSl from "@/assets/catalog-new-12mVDf3nH7Yd_1EH7Hfs4_hlp2Q4eLNI8.webp.asset.json";
import park from "@/assets/catalog-new-1TD2bjWplKIRpi_IXtlup51APW9wYCKbZ.webp.asset.json";
import nbWhite from "@/assets/catalog-new-1YIEZLFZZxzlY3DPKEgEK1W5UDHKSj-Ap.webp.asset.json";
import nbCore from "@/assets/catalog-new-1k77guIrO76pdwRLjt2qg3h2GE81sYcFX.webp.asset.json";
import duramoRc from "@/assets/catalog-new-1NdRVPwNakyszR3L7i2Pm686WoK44slX8.webp.asset.json";
import pacewave from "@/assets/catalog-new-1B4nLwQ-oQ8PNsd6wK-NDp1SXUTpE49dV.webp.asset.json";
import maxRun from "@/assets/catalog-new-10Cw3q8zC1YGb9Z6yVdinZBx5NyE4rT0f.webp.asset.json";
import bobs from "@/assets/catalog-new-1h3ztaHEsN2n0xj0jFvD4VbGvjiwBUwHQ.webp.asset.json";

// Presentation copies only: exact source matching prevents overriding replacement uploads.
const copies = new Map<string, string>([
  ["https://lh3.googleusercontent.com/d/1qmF7W5ZNp2jamhxCh17lUj22gEx7TGaO", grandCourtWhite.url],
  ["https://lh3.googleusercontent.com/d/1kV5bRKtZi1r2NINfsWnTWFlYA7vhj11m", grandCourtBlack.url],
  ["https://lh3.googleusercontent.com/d/12mVDf3nH7Yd_1EH7Hfs4_hlp2Q4eLNI8", duramoSl.url],
  ["https://lh3.googleusercontent.com/d/1TD2bjWplKIRpi_IXtlup51APW9wYCKbZ", park.url],
  ["https://lh3.googleusercontent.com/d/1YIEZLFZZxzlY3DPKEgEK1W5UDHKSj-Ap", nbWhite.url],
  ["https://lh3.googleusercontent.com/d/1k77guIrO76pdwRLjt2qg3h2GE81sYcFX", nbCore.url],
  ["https://lh3.googleusercontent.com/d/1NdRVPwNakyszR3L7i2Pm686WoK44slX8", duramoRc.url],
  ["https://lh3.googleusercontent.com/d/1B4nLwQ-oQ8PNsd6wK-NDp1SXUTpE49dV", pacewave.url],
  ["https://lh3.googleusercontent.com/d/10Cw3q8zC1YGb9Z6yVdinZBx5NyE4rT0f", maxRun.url],
  ["https://lh3.googleusercontent.com/d/1h3ztaHEsN2n0xj0jFvD4VbGvjiwBUwHQ", bobs.url],
]);

export function catalogPhotoDisplay(source: string, isNew: boolean): string {
  return isNew ? copies.get(source) ?? source : source;
}