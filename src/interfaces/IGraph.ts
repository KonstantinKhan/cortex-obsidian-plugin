import { IEdge } from "./IEdge";
import { ITask } from "./ITask";

export interface IGraph {
	tasks: Map<string, ITask>
	edges: Map<string, IEdge>
}