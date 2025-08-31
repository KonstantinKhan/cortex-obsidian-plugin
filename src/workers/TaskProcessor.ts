import { ITask } from "src/interfaces/ITask";
import { ObsidianFileProvider } from "src/providers/ObsidianFileProvider";
import { ObsidianContentService } from "src/services/ObsidianContentService";

export class TaskProcessor {
	constructor(
		private obsidianFileProvider: ObsidianFileProvider,
		private obsidianContentService: ObsidianContentService
	) {}
	async tasks(): Promise<ITask[]> {
		const files = this.obsidianFileProvider.markdownFiles();
		const tasksList: ITask[] = [];
		for (const file of files) {
			const contentLines = await this.obsidianContentService.contentLines(
				file
			);
			const obsidianTasks =
				this.obsidianContentService.obsidianTasks(file);
			obsidianTasks.forEach((obdisianTask) => {
				const task: ITask = {
					title: this.obsidianContentService.obsidianTaskContent(
						obdisianTask,
						contentLines
					),
					check: obdisianTask.task !== " ",
				};
				tasksList.push(task);
			});
		}
		return tasksList;
	}
}
