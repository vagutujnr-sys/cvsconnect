import { createClient } from "@supabase/supabase-js";

function getServiceClient() {
  const url = process.env["SUPABASE_URL"];
  const serviceRoleKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!url || !serviceRoleKey) {
    throw new Error("Standalone admin login is not configured.");
  }
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function signInWithAdminPin(pin: string) {
  if (!/^\d{6}$/.test(pin)) throw new Error("The admin PIN must contain exactly six digits.");

  const configuredPin = process.env["ADMIN_PORTAL_PIN"];
  if (!configuredPin) throw new Error("The standalone admin PIN is not configured.");
  if (pin !== configuredPin) throw new Error("Invalid admin PIN.");

  const email = process.env["ADMIN_PORTAL_EMAIL"] ?? "registrar@cvsz.org";
  const supabase = getServiceClient();

  const { data: users, error: listError } = await supabase.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });
  if (listError) throw new Error("Unable to prepare the admin portal account.");

  let user = users.users.find((item) => item.email?.toLowerCase() === email.toLowerCase());
  if (!user) {
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password: pin,
      email_confirm: true,
      user_metadata: { full_name: "CVSZ Registrar" },
    });
    if (error) throw new Error("Unable to create the standalone admin login.");
    user = data.user;
  } else {
    const { error } = await supabase.auth.admin.updateUserById(user.id, {
      password: pin,
      email_confirm: true,
      user_metadata: { full_name: "CVSZ Registrar" },
    });
    if (error) throw new Error("Unable to prepare the standalone admin login.");
  }
  if (!user) throw new Error("Unable to prepare the standalone admin login.");

  const { error: profileError } = await supabase.from("user_profiles").upsert({
    id: user.id,
    role: "admin",
    display_name: "CVSZ Registrar",
  });
  if (profileError) throw new Error("Unable to authorize the standalone admin login.");

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password: pin,
  });
  if (error || !data.session) throw new Error("Invalid admin PIN.");

  return {
    accessToken: data.session.access_token,
    refreshToken: data.session.refresh_token,
  };
}
