import { createClient } from "npm:@supabase/supabase-js@2.76.1";
import { createInviteStudentHandler } from "./handler.ts";

Deno.serve(
  createInviteStudentHandler({
    createClient: (url, key, options) => {
      const client = createClient(url, key, options);
      return {
        auth: client.auth,
        getProfile: (userId) =>
          client.from("kmove_profiles").select("role").eq("id", userId).maybeSingle(),
        rpc: (name, args) => client.rpc(name, args),
      };
    },
    getEnv: (name) => Deno.env.get(name),
  }),
);
