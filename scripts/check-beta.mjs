// Run in a clean checkout. No remote Firebase credentials or deployments required.
import { spawnSync } from "node:child_process";

const env = {
  ...process.env,
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: "demo-planlyyy",
  FIREBASE_ADMIN_PROJECT_ID: "demo-planlyyy",
  NEXT_PUBLIC_FIREBASE_API_KEY: "demo",
  NEXT_PUBLIC_FIREBASE_APP_ID: "demo",
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "localhost",
  NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY: "",
  NEXT_PUBLIC_SENTRY_DSN: "",
  NEXT_PUBLIC_METRICS: "off",
  APP_CHECK_MODE: "off",
  V2_GROUPS: "on",
};
if (env.VERCEL_ENV) throw Error("Run locally or in isolated CI.");
function run(...args) {
  const result = spawnSync(process.execPath, args, { env, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
const npm = (...args) => run(process.env.npm_execpath, ...args);
env.NEXT_PUBLIC_PLANLY_V2 = env.V2_DISCOVERY = "off";
npm("run", "lint");
npm("run", "typecheck");
for (const flag of ["off", "on"]) {
  console.log(flag === "off" ? "Checking v1" : "Checking v2 pilot");
  env.NEXT_PUBLIC_PLANLY_V2 = env.V2_DISCOVERY = flag;
  npm("run", "build");
  run("scripts/budget.mjs");
  npm("run", flag === "off" ? "test" : "test:pilot");
}
console.log("Local checks passed. Follow docs/BETA.md before inviting testers.");
