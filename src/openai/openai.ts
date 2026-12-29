
import { randomUUID } from 'crypto';

type Message = {
  role: 'user' | 'assistant';
  content: string;
};

class OpenAI {
  private history = new Map<string, Message[]>();

  async sendMessage(
    message: string,
    parentMessageId?: string
  ) {
    const previous = parentMessageId
      ? this.history.get(parentMessageId) ?? []
      : [];

    const messages: Message[] = [
      ...previous,
      { role: 'user', content: message }
    ];

    const response = await fetch(
      `${process.env.LLM_BASE_URL}/chat/completions`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.LLM_API_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: process.env.LLM_MODEL,
          messages,
          temperature: 0.1,
          max_tokens: 4096,
          stream: false
        })
      }
    );

    if (!response.ok) {
      throw new Error(
        `LLM error ${response.status}: ${await response.text()}`
      );
    }

    const data = await response.json();
    const text = data.choices?.[0]?.message?.content;

    if (!text) {
      throw new Error('Empty response from model');
    }

    const id = randomUUID();

    this.history.set(id, [
      ...messages,
      { role: 'assistant', content: text }
    ]);

    return { id, text };
  }
}

export default new OpenAI();
