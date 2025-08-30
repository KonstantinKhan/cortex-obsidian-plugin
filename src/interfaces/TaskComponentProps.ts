import { ITask } from "./ITask";

export interface ITaskComponentProps {
	task: ITask;
	onToggle: (task: ITask) => void;
}
