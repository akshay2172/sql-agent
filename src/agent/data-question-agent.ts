import { runQuestion } from './query-cycle';
import dataSource from '../datasource';
import { type DataSource } from '../datasource/datasource';
import type DataSourceContextIndex from '../indexes/types';
import openAI from '../openai/openai';
import getLogger from '../utils/logger';
import { type Answer } from './types';
import dataSourceContextIndex from '../indexes';
import ResultBuilder from '../utils/result-builder';

const logger = getLogger('DataQuestionAgent');

export class DataQuestionAgent {
  private readonly lastMessageIds = new Map<string, string>();

  public constructor(
    private readonly dataSource: DataSource,
    private readonly dataSourceContextIndex: DataSourceContextIndex,
    private readonly includeExplanation: boolean
  ) { }

  public async explain(lastMessageId: string, queryResult: string): Promise<string> {
    const explainPrompt = `Here is the result of the query\n${queryResult}\nGive me the answer in plain with some insights.\nFocus on the result.\nNo explanation on the query.`;
    const result = await openAI.sendMessage(explainPrompt, lastMessageId);

    return result.text;
  }

  public async answer(question: string, conversationId: string, providedAssumptions: string | null = null): Promise<Answer> {
    await this.dataSource.getInitializationPromise();

    const relatedTableIds = await this.dataSourceContextIndex.search(question);

    if (!this.lastMessageIds.has(conversationId)) {
      const contextPrompt = this.dataSource.getContextPrompt(relatedTableIds, providedAssumptions);
      logger.debug(`Context prompt:\n${contextPrompt}`);
      const contextResponse = await openAI.sendMessage(contextPrompt);
      logger.debug(`Context prompt response:\n${contextResponse.text}`);

      this.lastMessageIds.set(conversationId, contextResponse.id);
    }

    const questionPrompt = this.dataSource.getQuestionPrompt(question);
    logger.debug(`Question prompt:\n${questionPrompt}`);
    let query = '';
    let responseId = this.lastMessageIds.get(conversationId)!;
    try {
      const { result, assumptions } = await runQuestion(
        async previous => {
          const prompt = previous
            ? `Correct this failed query using only the supplied schema. Return Assumptions: followed by Query: and SQL.\n${previous.query}`
            : questionPrompt;
          const response = await openAI.sendMessage(prompt, responseId);
          responseId = response.id;
          this.lastMessageIds.set(conversationId, responseId);
          return response.text;
        },
        async sql => {
          query = sql;
          try {
            return await this.dataSource.runQuery(sql);
          } catch (err) {
            const fixed = await this.dataSource.tryFixAndRun(sql);
            if (!fixed.hasResult) throw err;
            return fixed;
          }
        }
      );
      const answer = this.includeExplanation
        ? await this.explain(responseId, ResultBuilder.buildFromRows(result.rows ?? []).fullCsvContent)
        : undefined;
      return { ...result, answer, assumptions };
    } catch (err) {
      return { query, hasResult: false, err: err instanceof Error ? err.message : 'Query failed' };
    }
  }
}

const dataQuestionAgent = new DataQuestionAgent(dataSource, dataSourceContextIndex, Boolean(process.env.INCLUDE_EXPLANATION));

export default dataQuestionAgent;
