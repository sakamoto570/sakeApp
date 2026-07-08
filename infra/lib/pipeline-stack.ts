import {
  CfnOutput,
  Stack,
  type StackProps,
} from "aws-cdk-lib";
import {
  BuildSpec,
  ComputeType,
  LinuxBuildImage,
  PipelineProject,
} from "aws-cdk-lib/aws-codebuild";
import {
  Artifact,
  Pipeline,
  PipelineType,
} from "aws-cdk-lib/aws-codepipeline";
import {
  CodeBuildAction,
  CodeStarConnectionsSourceAction,
} from "aws-cdk-lib/aws-codepipeline-actions";
import {
  Effect,
  Policy,
  PolicyStatement,
  Role,
} from "aws-cdk-lib/aws-iam";
import type { Construct } from "constructs";

export interface PipelineStackProps extends StackProps {
  stage: string;
  githubOwner: string;
  githubRepo: string;
  githubBranch: string;
  githubConnectionArn: string;
  bootstrapQualifier?: string;
}

export class PipelineStack extends Stack {
  constructor(scope: Construct, id: string, props: PipelineStackProps) {
    super(scope, id, props);

    const sourceOutput = new Artifact("SourceOutput");
    const bootstrapQualifier = props.bootstrapQualifier ?? "hnb659fds";
    const sanitizedBranch = props.githubBranch.replace(/[^A-Za-z0-9-]/g, "-");
    const branchNameForResource =
      props.githubBranch === "main" ? "main" : sanitizedBranch;
    const deployProjectName =
      props.githubBranch === "main"
        ? `${props.stage}-sake-cdk-deploy`
        : `${props.stage}-sake-${branchNameForResource}-cdk-deploy`;
    const pipelineName = `${props.stage}-sake-${branchNameForResource}-deploy`;
    const cloudFormationExecutionRole = Role.fromRoleName(
      this,
      "CloudFormationExecutionRole",
      `cdk-${bootstrapQualifier}-cfn-exec-role-${this.account}-${this.region}`,
      {
        mutable: true,
      },
    );
    const passConnectionPolicy = new Policy(this, "PassConnectionPolicy", {
      policyName: `${props.stage}-sake-${branchNameForResource}-pass-connection`,
      statements: [
        new PolicyStatement({
          effect: Effect.ALLOW,
          actions: [
            "codeconnections:PassConnection",
            "codestar-connections:PassConnection",
          ],
          resources: [props.githubConnectionArn],
        }),
      ],
    });

    cloudFormationExecutionRole.attachInlinePolicy(passConnectionPolicy);

    const sourceAction = new CodeStarConnectionsSourceAction({
      actionName: "GitHub_Source",
      owner: props.githubOwner,
      repo: props.githubRepo,
      branch: props.githubBranch,
      connectionArn: props.githubConnectionArn,
      output: sourceOutput,
      triggerOnPush: true,
    });

    const deployProject = new PipelineProject(this, "DeployProject", {
      projectName: deployProjectName,
      buildSpec: BuildSpec.fromObject({
        version: "0.2",
        phases: {
          install: {
            "runtime-versions": {
              nodejs: 22,
            },
            commands: ["npm ci"],
          },
          build: {
            commands: [
              [
                "export VITE_API_BASE_URL=$(aws cloudformation describe-stacks",
                `--stack-name ${props.stage}-SakeAppApi`,
                "--region $AWS_DEFAULT_REGION",
                "--query \"Stacks[0].Outputs[?OutputKey=='HttpApiEndpoint'].OutputValue | [0]\"",
                "--output text)",
              ].join(" "),
              [
                "export VITE_COGNITO_USER_POOL_ID=$(aws cloudformation describe-stacks",
                `--stack-name ${props.stage}-SakeAppAuth`,
                "--region $AWS_DEFAULT_REGION",
                "--query \"Stacks[0].Outputs[?OutputKey=='UserPoolId'].OutputValue | [0]\"",
                "--output text)",
              ].join(" "),
              [
                "export VITE_COGNITO_CLIENT_ID=$(aws cloudformation describe-stacks",
                `--stack-name ${props.stage}-SakeAppAuth`,
                "--region $AWS_DEFAULT_REGION",
                "--query \"Stacks[0].Outputs[?OutputKey=='UserPoolClientId'].OutputValue | [0]\"",
                "--output text)",
              ].join(" "),
              "export VITE_COGNITO_REGION=$AWS_DEFAULT_REGION",
              "npm run typecheck -w @sake-app/frontend",
              "npm run build -w @sake-app/frontend",
              "npm run build -w @sake-app/infra",
              [
                'npx cdk deploy --app "node infra/dist/bin/app.js" --all',
                "--require-approval never",
                `-c stage=${props.stage}`,
                "-c enablePipeline=true",
                `-c githubOwner=${props.githubOwner}`,
                `-c githubRepo=${props.githubRepo}`,
                `-c githubBranch=${props.githubBranch}`,
                "-c githubConnectionArn=$GITHUB_CONNECTION_ARN",
              ].join(" "),
            ],
          },
        },
      }),
      environment: {
        buildImage: LinuxBuildImage.STANDARD_7_0,
        computeType: ComputeType.SMALL,
        environmentVariables: {
          GITHUB_CONNECTION_ARN: {
            value: props.githubConnectionArn,
          },
        },
      },
    });

    deployProject.addToRolePolicy(
      new PolicyStatement({
        effect: Effect.ALLOW,
        actions: ["*"],
        resources: ["*"],
      }),
    );

    const deployAction = new CodeBuildAction({
      actionName: "CDK_Deploy",
      project: deployProject,
      input: sourceOutput,
    });

    const pipeline = new Pipeline(this, "Pipeline", {
      pipelineName,
      pipelineType: PipelineType.V2,
      stages: [
        {
          stageName: "Source",
          actions: [sourceAction],
        },
        {
          stageName: "Deploy",
          actions: [deployAction],
        },
      ],
    });
    pipeline.node.addDependency(passConnectionPolicy);

    new CfnOutput(this, "PipelineName", {
      value: pipeline.pipelineName,
      description: `CodePipeline that deploys the CDK app from ${props.githubBranch}`,
    });
  }
}
