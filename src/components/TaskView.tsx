import { ITaskComponentProps } from "src/interfaces/TaskComponentProps";

export const TaskView: React.FC<ITaskComponentProps> = ({ task, onToggle }) => {
	console.log("task", task);

	return (
		<>
			<div onClick={() => onToggle(task)}>
				<div>{task.check ? "✓" : " "}</div>
				<div>{task.title}</div>
			</div>
		</>
	);
};
