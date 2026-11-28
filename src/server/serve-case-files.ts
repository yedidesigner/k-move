import sizes from "./case-assets/manifest.json";
import { privateCaseResponse } from "./private-case-files";

// Only the SSR entry imports this module. Neither the decryption key nor the
// sealed chunks belong in the client build or the public static directory.
const chunks = import.meta.glob<string>("./case-assets/*.b64", { query: "?raw", import: "default" });

export function serveCaseFiles(request: Request) {
  return privateCaseResponse(request, {
    url: process.env["VITE_SUPABASE_URL"] ?? import.meta.env["VITE_SUPABASE_URL"],
    publishableKey: process.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ?? import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"],
    contentKey: process.env["KMOVE_CASE_ASSET_KEY"],
    files: sizes,
    readChunk: async (id, index) => {
      const read = chunks[`./case-assets/${id}-${index}.b64`];
      if (!read) throw new Error("Private material chunk missing");
      return read();
    },
  });
}
