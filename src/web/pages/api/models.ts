import { OpenAIModelID, OpenAIModels } from '@/types/openai';

export const config = {
  runtime: 'edge'
};

const handler = async (): Promise<Response> => {
  return new Response(
    JSON.stringify([
      OpenAIModels[OpenAIModelID.NEMOTRON]
    ]),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json'
      }
    }
  );
};

export default handler;
