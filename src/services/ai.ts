import OpenAI from 'openai';
const openai = new OpenAI();

type CreateCompletionProps = {
	prompt: string;
	system: string;
	model: 'gpt-4o' | 'gpt-3.5-turbo';
	type?: 'OPENAI' | 'ANTHROPIC';
};

export const callAI = async ({
	prompt,
	system,
	type = 'OPENAI',
}: CreateCompletionProps) => {
	if (type == 'OPENAI') {
		const completion = await openai.chat.completions.create({
			model: 'gpt-4o',
			store: true,
			messages: [
				{ role: 'assistant', content: system },
				{ role: 'user', content: prompt },
			],
		});
		return completion;
	} else {
		throw new Error('Model not supported yet');
	}
};
