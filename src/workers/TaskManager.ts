import { ObsidianFileProvider } from "src/providers/ObsidianFileProvider";
import { TaskProcessor } from "./TaskProcessor";

export class TaskManager {
	constructor(
		private obsidianFileProvider: ObsidianFileProvider,
		private taskProcessor: TaskProcessor
	) {}

	async ensurePersisted(): Promise<void> {
		const tasks = await this.taskProcessor.tasks();
		await this.obsidianFileProvider.provide(tasks);
	}
}
