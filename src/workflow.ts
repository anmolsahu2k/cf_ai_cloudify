import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from 'cloudflare:workers';
import type { Env, SessionState } from './types';
import { runAnalyzer } from './agents/analyzer';
import { runPlanner } from './agents/planner';
import { runGenerator } from './agents/generator';

export type MigrationParams = {
  sessionId: string;
  repoUrl: string;
};

export class MigrationWorkflow extends WorkflowEntrypoint<Env, MigrationParams> {
  async run(event: WorkflowEvent<MigrationParams>, step: WorkflowStep): Promise<void> {
    const { sessionId, repoUrl } = event.payload;
    const stub = this.getDoStub(sessionId);

    try {
      const analysis = await step.do('analyze', async () => {
        await this.update(stub, {
          status: 'analyzing',
          messages: [{ role: 'agent', content: 'AnalyzerAgent: fetching repo and identifying stack...', ts: Date.now() }],
        });
        const result = await runAnalyzer(repoUrl, this.env);
        await this.update(stub, {
          analysis: result,
          messages: [
            {
              role: 'agent',
              content: `AnalyzerAgent: detected stack=${result.stack}, ${result.routes.length} routes, data layer=${result.dataLayer.kind}.`,
              ts: Date.now(),
            },
          ],
        });
        return result;
      });

      const plan = await step.do('plan', async () => {
        await this.update(stub, {
          status: 'planning',
          messages: [{ role: 'agent', content: 'PlannerAgent: producing migration plan...', ts: Date.now() }],
        });
        const result = await runPlanner(analysis, this.env);
        await this.update(stub, {
          plan: result,
          messages: [
            {
              role: 'agent',
              content: `PlannerAgent: ${result.steps.length} steps, data → ${result.dataMigration.to.toUpperCase()}${result.caveats.length > 0 ? `, ${result.caveats.length} caveats` : ''}.`,
              ts: Date.now(),
            },
          ],
        });
        return result;
      });

      await step.do('generate', async () => {
        await this.update(stub, {
          status: 'generating',
          messages: [{ role: 'agent', content: 'GeneratorAgent: emitting wrangler.toml + worker.ts + deploy README...', ts: Date.now() }],
        });
        const artifacts = await runGenerator(plan, this.env);
        await this.update(stub, {
          artifacts,
          messages: [{ role: 'agent', content: 'GeneratorAgent: artifacts ready.', ts: Date.now() }],
        });
      });

      await step.do('finalize', async () => {
        await this.update(stub, {
          status: 'complete',
          messages: [{ role: 'system', content: 'Migration plan complete. Download artifacts to deploy.', ts: Date.now() }],
        });
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await this.update(stub, {
        status: 'failed',
        error: message,
        messages: [{ role: 'system', content: `Migration failed: ${message}`, ts: Date.now() }],
      });
      throw err;
    }
  }

  private getDoStub(sessionId: string) {
    const id = this.env.SESSION_DO.idFromName(sessionId);
    return this.env.SESSION_DO.get(id);
  }

  private async update(stub: DurableObjectStub, partial: Partial<SessionState>): Promise<void> {
    await stub.fetch('https://do/update', {
      method: 'POST',
      body: JSON.stringify(partial),
    });
  }
}
