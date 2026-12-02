import { createClient } from "npm:@supabase/supabase-js@2.76.1";
import { createClassroomTestsHandler } from "./handler.ts";

Deno.serve(
  createClassroomTestsHandler({
    createAdmin: (url, key) => {
      const client = createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      return {
        getUser: (jwt) => client.auth.getUser(jwt),
        createUser: (input) => client.auth.admin.createUser(input),
        updateUserById: (id, input) => client.auth.admin.updateUserById(id, input),
        getProfile: async (id) => {
          const { data, error } = await client
            .from("kmove_profiles")
            .select("role")
            .eq("id", id)
            .maybeSingle();
          return { data, error };
        },
        rpc: async (name, input) => {
          const { data, error } = await client.rpc(name, input);
          return { data, error };
        },
      };
    },
    getEnv: (name) => Deno.env.get(name),
    sha256: async (value) => {
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
      return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join(
        "",
      );
    },
  }),
);
