// src/queue/nodes/ai/ai-node.worker.ts
import { Job } from 'bullmq';
import { BaseWorker } from '@/queue';
import { db } from '@/db';
import { nodes } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { AINodeData, AINodeOutput, NodeExecutionResult } from '../types';
import { generateAINodeData } from '@/lib/ai';
import { callAI } from '@/services/ai';

export class AINodeWorker extends BaseWorker<
	AINodeData,
	NodeExecutionResult<AINodeOutput>
> {
	constructor() {
		super(
			'ai-node',
			async (
				job: Job<AINodeData>
			): Promise<NodeExecutionResult<AINodeOutput>> => {
				const { nodeId, input } = job.data;

				if (!input) {
					throw new Error(`AI node ${nodeId} missing input`);
				}

				const response = await callAI({
					prompt: input.prompt,
					system: input.system,
					model: input.model,
				});

				const output = {
					text: response.choices[0].message.content,
					tokenCount: response.usage,
				};

				return {
					success: true,
					output,
				} as NodeExecutionResult<AINodeOutput>;
			}
		);
	}
}

export const aiNodeWorker = new AINodeWorker();
