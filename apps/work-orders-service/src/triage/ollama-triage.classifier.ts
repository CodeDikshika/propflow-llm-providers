import { Injectable, Logger } from '@nestjs/common';
import {
  TRIAGE_CATEGORIES,
  TRIAGE_URGENCIES,
  WorkOrderTriage,
} from '@app/contracts';
import { SYSTEM_PROMPT, TRIAGE_SCHEMA } from './anthropic-triage.classifier';
import { TriageClassifier, TriageInput } from './triage-classifier';

/**
 * Local, free alternative to the Anthropic classifier. Talks to an Ollama
 * server over HTTP and asks for JSON that matches the same schema.
 * Small local models can drift from the schema, so the output is validated
 * before use. Like the Anthropic version, any failure degrades to null.
 */
@Injectable()
export class OllamaTriageClassifier extends TriageClassifier {
  private readonly logger = new Logger(OllamaTriageClassifier.name);
  private readonly baseUrl =
    process.env.OLLAMA_BASE_URL ?? 'http://localhost:11434';
  private readonly model = process.env.OLLAMA_MODEL ?? 'llama3.2:1b';
  private readonly timeoutMs = Number(process.env.OLLAMA_TIMEOUT_MS ?? 60000);

  async classify(input: TriageInput): Promise<WorkOrderTriage | null> {
    try {
      const response = await fetch(this.baseUrl + '/api/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        signal: AbortSignal.timeout(this.timeoutMs),
        body: JSON.stringify({
          model: this.model,
          stream: false,
          format: TRIAGE_SCHEMA,
          options: { temperature: 0 },
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            {
              role: 'user',
              content: [
                'Title: ' + input.title,
                'Description: ' + input.description,
                'Tenant-reported priority: ' + input.priority,
              ].join('\n'),
            },
          ],
        }),
      });

      if (!response.ok) {
        this.logger.error('Ollama responded with HTTP ' + response.status);
        return null;
      }

      const data = (await response.json()) as {
        message?: { content?: string };
      };
      const content = data.message?.content;
      if (!content) return null;

      const parsed = JSON.parse(content) as Partial<WorkOrderTriage>;
      const categories: readonly string[] = TRIAGE_CATEGORIES;
      const urgencies: readonly string[] = TRIAGE_URGENCIES;
      if (
        !parsed.category ||
        !parsed.urgency ||
        !categories.includes(parsed.category) ||
        !urgencies.includes(parsed.urgency)
      ) {
        this.logger.warn('Ollama returned an out-of-vocabulary classification');
        return null;
      }
      return parsed as WorkOrderTriage;
    } catch (error) {
      this.logger.error(
        'Ollama triage failed',
        error instanceof Error ? error.stack : String(error),
      );
      return null;
    }
  }
}
