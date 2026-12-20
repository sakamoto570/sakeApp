import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";

const DEFAULT_MODEL_ID = "openai.gpt-oss-20b-1:0";

interface OpenAIResponse {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
}

export interface BedrockTextClient {
  generateText(prompt: string): Promise<string>;
}

function parseOpenAIResponse(value: unknown): string {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("Bedrock response body is invalid");
  }

  const response = value as OpenAIResponse;
  const text = response.choices?.[0]?.message?.content;

  if (!text) {
    throw new Error("Bedrock response text is missing");
  }

  return text;
}

export class BedrockOpenAIClient implements BedrockTextClient {
  constructor(
    private readonly client = new BedrockRuntimeClient({}),
    private readonly modelId =
      process.env.BEDROCK_MODEL_ID ?? DEFAULT_MODEL_ID,
  ) {}

  async generateText(prompt: string): Promise<string> {
    const body = {
      messages: [
        {
          role: "user",
          content: prompt,
        },
      ],
      max_completion_tokens: 1200,
      temperature: 0.4,
      stream: false,
    };

    const result = await this.client.send(
      new InvokeModelCommand({
        modelId: this.modelId,
        contentType: "application/json",
        accept: "application/json",
        body: JSON.stringify(body),
      }),
    );

    const responseBody = new TextDecoder().decode(result.body);
    const parsedBody: unknown = JSON.parse(responseBody);

    return parseOpenAIResponse(parsedBody);
  }
}
