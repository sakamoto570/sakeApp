# Sake Recommend App

Japanese sake recommendation and drink record app.

## Workspace

- `apps/frontend`: Vue 3 SPA
- `apps/backend`: Fastify API on AWS Lambda
- `apps/batch`: flavor chart sync batch
- `infra`: AWS CDK
- `packages/shared`: shared API types
- `packages/utils`: shared utilities

## Local Commands

```bash
npm install
npm run dev
npm run build
npm run test
```

## CDK Stages

The CDK app supports stage-based environments.

- default stage: `dev`
- production stage: `prod`

Resources are named with the stage prefix, for example:

- `dev-sake-master`
- `prod-sake-master`
- `dev-user-actions`
- `prod-user-actions`
- `dev-drink-images-*`
- `prod-drink-images-*`

## Deploy

Deploy development:

```bash
npm run deploy:dev
```

Deploy production:

```bash
npm run deploy:prod
```

Deploy the pipelines:

```bash
# main branch -> dev
GITHUB_CONNECTION_ARN=<CodeConnections ARN> npm run deploy:pipeline:dev

# prod branch -> prod
GITHUB_CONNECTION_ARN=<CodeConnections ARN> npm run deploy:pipeline:prod
```

After `deploy:pipeline:prod`, pushing to the `prod` branch starts the production deployment pipeline.

The production pipeline is named:

```text
prod-sake-prod-deploy
```

Equivalent direct CDK commands:

```bash
cd infra
npm run build
npx cdk deploy --all --context stage=prod
```

If you need to deploy a specific stack:

```bash
cd infra
npx cdk deploy prod-SakeAppDatabase --context stage=prod
```

## Production Outputs

After deploying `stage=prod`, check these CloudFormation outputs:

- `prod-SakeAppFrontend.FrontendUrl`
- `prod-SakeAppFrontend.CloudFrontDistributionId`
- `prod-SakeAppFrontend.CloudFrontDistributionDomainName`
- `prod-SakeAppApi.ApiUrl`
- `prod-SakeAppApi.HttpApiEndpoint`
- `prod-SakeAppApi.CognitoUserPoolId`
- `prod-SakeAppApi.CognitoClientId`
- `prod-SakeAppAuth.UserPoolId`
- `prod-SakeAppAuth.UserPoolClientId`

You can check outputs with:

```bash
aws cloudformation describe-stacks \
  --stack-name prod-SakeAppApi \
  --region ap-northeast-1 \
  --query "Stacks[0].Outputs" \
  --output table
```

## Frontend Environment Variables

The frontend build embeds Vite environment variables.

For the first production deployment, deploy once to create the prod API and Cognito outputs. The first frontend deployment may still contain old or placeholder values if `apps/frontend/dist` was built before prod outputs existed.

After the prod outputs exist, set these values from the prod stack outputs:

```text
VITE_API_BASE_URL=<prod-SakeAppApi.ApiUrl>
VITE_COGNITO_USER_POOL_ID=<prod-SakeAppAuth.UserPoolId>
VITE_COGNITO_CLIENT_ID=<prod-SakeAppAuth.UserPoolClientId>
VITE_COGNITO_REGION=ap-northeast-1
```

Then rebuild and redeploy the frontend stack:

```bash
npm run deploy:frontend:prod
```

When the prod pipeline runs after the prod API and Cognito stacks already exist, it reads these outputs automatically and builds the frontend with the prod values.

If the login page says Cognito configuration is missing, run:

```bash
npm run deploy:frontend:prod
```

This command writes `apps/frontend/.env.production.local` from prod CloudFormation outputs, rebuilds the frontend, and redeploys `prod-SakeAppFrontend`.

## Cognito First User

Self sign-up is enabled. For the first production user:

1. Open `prod-SakeAppFrontend.FrontendUrl`.
2. Go to the sign-up screen.
3. Register with an email address and password.
4. Confirm the email verification code sent by Cognito.
5. Log in from the app.

You can also create or manage users from the AWS Console:

```text
Cognito > User pools > prod-sake-user-pool
```

## Production Data Retention

For `stage=prod`, important data resources are retained on stack deletion:

- DynamoDB tables
- drink image S3 bucket
- Cognito User Pool

For `stage=dev`, these resources use `RemovalPolicy.DESTROY` and may be deleted with the stack.

## Production Batch Schedule

For `stage=prod`, the `syncFlavorCharts` EventBridge rule is enabled weekly.

For `stage=dev`, the schedule is disabled by default.
