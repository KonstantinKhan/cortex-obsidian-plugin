import { createRoot } from "react-dom/client";
import { ITask } from "./interfaces/ITask";
import { TaskView } from "./components/TaskView";

export class TaskManagerView {
	constructor(private tasks: ITask[]) {}
	private isHidden = false;

	// hideAllTasks(element: Element) {
	// 	if (this.isHidden) return;
	// 	const allTasks = element.querySelectorAll(
	// 		'li:has(> input[type="checkbox"])'
	// 	);

	// 	allTasks.forEach((task, index) => {
	// 		const taskContainer = task.createDiv("taskContainer");
	// 		const reactContainer = createRoot(taskContainer);
	// 		reactContainer.render(
	// 			<TaskView
	// 				task={this.tasks[index]}
	// 				onToggle={() => console.log("click-click!")}
	// 			/>
	// 		);
	// 		task.replaceWith(taskContainer);
	// 		task.classList.add("task-cards-hidden");
	// 	});
	// }
}
