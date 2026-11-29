import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MessagingModule } from '../messaging/messaging.module';
import { WorkOrder } from '../work-orders/work-order.entity';
import { AnthropicTriageClassifier } from './anthropic-triage.classifier';
import { OllamaTriageClassifier } from './ollama-triage.classifier';
import { TriageClassifier } from './triage-classifier';
import { TriageService } from './triage.service';
import { WorkOrderTriageConsumer } from './work-order-triage.consumer';

@Module({
  imports: [TypeOrmModule.forFeature([WorkOrder]), MessagingModule],
  providers: [
    {
      provide: TriageClassifier,
      // A factory runs when the app starts, after the environment is loaded,
      // so LLM_PROVIDER is read at the right time. Default stays Anthropic.
      useFactory: (): TriageClassifier =>
        process.env.LLM_PROVIDER === 'ollama'
          ? new OllamaTriageClassifier()
          : new AnthropicTriageClassifier(),
    },
    TriageService,
    WorkOrderTriageConsumer,
  ],
})
export class TriageModule {}
