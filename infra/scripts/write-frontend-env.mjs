import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const currentDirectory = dirname(fileURLToPath(import.meta.url));
const repositoryRoot = resolve(currentDirectory, "../..");
const frontendEnvPath = resolve(
  repositoryRoot,
  "apps/frontend/.env.production.local",
);
const stage = process.argv[2] ?? "prod";
const region = process.env.AWS_REGION ?? process.env.AWS_DEFAULT_REGION ?? "ap-northeast-1";

function getStackOutput(stackName, outputKey) {
  return execFileSync(
    "aws",
    [
      "cloudformation",
      "describe-stacks",
      "--stack-name",
      stackName,
      "--region",
      region,
      "--query",
      `Stacks[0].Outputs[?OutputKey=='${outputKey}'].OutputValue | [0]`,
      "--output",
      "text",
    ],
    {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "inherit"],
    },
  ).trim();
}

const apiUrl = getStackOutput(`${stage}-SakeAppApi`, "ApiUrl");
const userPoolId = getStackOutput(`${stage}-SakeAppAuth`, "UserPoolId");
const clientId = getStackOutput(`${stage}-SakeAppAuth`, "UserPoolClientId");

const envFile = [
  `VITE_API_BASE_URL=${apiUrl}`,
  `VITE_COGNITO_USER_POOL_ID=${userPoolId}`,
  `VITE_COGNITO_CLIENT_ID=${clientId}`,
  `VITE_COGNITO_REGION=${region}`,
  "",
].join("\n");

mkdirSync(dirname(frontendEnvPath), { recursive: true });
writeFileSync(frontendEnvPath, envFile);

console.log(`Wrote ${frontendEnvPath}`);
console.log(`VITE_API_BASE_URL=${apiUrl}`);
console.log(`VITE_COGNITO_USER_POOL_ID=${userPoolId}`);
console.log(`VITE_COGNITO_CLIENT_ID=${clientId}`);
console.log(`VITE_COGNITO_REGION=${region}`);
