import {
  CfnOutput,
  Duration,
  RemovalPolicy,
  Stack,
  type StackProps,
} from "aws-cdk-lib";
import {
  CachePolicy,
  Distribution,
  PriceClass,
  ViewerProtocolPolicy,
} from "aws-cdk-lib/aws-cloudfront";
import { S3BucketOrigin } from "aws-cdk-lib/aws-cloudfront-origins";
import {
  BlockPublicAccess,
  Bucket,
  BucketEncryption,
} from "aws-cdk-lib/aws-s3";
import {
  BucketDeployment,
  CacheControl,
  Source,
} from "aws-cdk-lib/aws-s3-deployment";
import type { Construct } from "constructs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

interface FrontendStackProps extends StackProps {
  stage: string;
}

export class FrontendStack extends Stack {
  readonly distributionDomainName: string;

  constructor(scope: Construct, id: string, props: FrontendStackProps) {
    super(scope, id, props);

    const isProd = props.stage === "prod";
    const currentDirectory = dirname(fileURLToPath(import.meta.url));
    const frontendDistPath = join(
      currentDirectory,
      "../../../apps/frontend/dist",
    );

    const frontendBucket = new Bucket(this, "FrontendBucket", {
      bucketName: `${props.stage}-sake-frontend-${this.account}-${this.region}`,
      blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
      encryption: BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      removalPolicy: isProd ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      autoDeleteObjects: !isProd,
    });

    const distribution = new Distribution(this, "FrontendDistribution", {
      comment: `${props.stage} sake frontend distribution`,
      defaultRootObject: "index.html",
      defaultBehavior: {
        origin: S3BucketOrigin.withOriginAccessControl(frontendBucket),
        viewerProtocolPolicy: ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        cachePolicy: CachePolicy.CACHING_OPTIMIZED,
      },
      errorResponses: [
        {
          httpStatus: 403,
          responseHttpStatus: 200,
          responsePagePath: "/index.html",
          ttl: Duration.minutes(0),
        },
        {
          httpStatus: 404,
          responseHttpStatus: 200,
          responsePagePath: "/index.html",
          ttl: Duration.minutes(0),
        },
      ],
      priceClass: PriceClass.PRICE_CLASS_100,
    });
    this.distributionDomainName = distribution.distributionDomainName;

    const deployAllFiles = new BucketDeployment(this, "DeployFrontendFiles", {
      sources: [Source.asset(frontendDistPath)],
      destinationBucket: frontendBucket,
      distribution,
      distributionPaths: ["/assets/*"],
      cacheControl: [
        CacheControl.setPublic(),
        CacheControl.maxAge(Duration.days(365)),
        CacheControl.immutable(),
      ],
      retainOnDelete: false,
    });

    const deployIndex = new BucketDeployment(this, "DeployFrontendIndex", {
      sources: [Source.asset(frontendDistPath)],
      destinationBucket: frontendBucket,
      distribution,
      distributionPaths: ["/*"],
      exclude: ["*"],
      include: ["index.html"],
      prune: false,
      cacheControl: [
        CacheControl.noCache(),
        CacheControl.mustRevalidate(),
        CacheControl.maxAge(Duration.seconds(0)),
      ],
      retainOnDelete: false,
    });
    deployIndex.node.addDependency(deployAllFiles);

    new CfnOutput(this, "FrontendBucketName", {
      value: frontendBucket.bucketName,
      description: "S3 bucket for the Vue frontend assets",
    });

    new CfnOutput(this, "CloudFrontDistributionId", {
      value: distribution.distributionId,
      description: "CloudFront distribution ID for the frontend",
    });

    new CfnOutput(this, "FrontendUrl", {
      value: `https://${distribution.distributionDomainName}`,
      description: "Frontend URL served by CloudFront",
    });

    new CfnOutput(this, "CloudFrontDistributionDomainName", {
      value: distribution.distributionDomainName,
      description: "CloudFront distribution domain name for the frontend",
    });
  }
}
